import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AIBudgetExceededError,
  _resetAIGuardForTests,
  consumeAIBudget,
  getAILimits,
  getUsageSnapshot,
  recordAITokens,
  withInFlightDedup,
} from "../services/aiGuard.js";
import { callOpenAIStyleEndpoint, generateAICompletion, AIUnavailableError } from "../services/aiProvider.js";
import { config } from "../config.js";
import {
  computeReadinessSummary,
  isLoopbackAddress,
  renderLaunchReadinessMarkdown,
  type ReadinessDocument,
} from "../routes/devLaunchReadiness.js";

afterEach(() => {
  _resetAIGuardForTests();
  vi.restoreAllMocks();
  delete process.env.AI_DAILY_USER_LIMIT;
  delete process.env.AI_DAILY_IMAGE_LIMIT;
  delete process.env.AI_DAILY_TOKEN_LIMIT;
});

describe("aiGuard — duplicate request coalescing & daily budgets", () => {
  it("coalesces identical concurrent in-flight requests and charges budget once", async () => {
    let calls = 0;
    const runWork = () =>
      withInFlightDedup(
        "user:u1",
        "title-intelligence",
        { topic: "UPI" },
        async () => {
          calls += 1;
          await new Promise((r) => setTimeout(r, 40));
          recordAITokens(1200);
          return { titles: ["A", "B"] };
        }
      );

    const [r1, r2] = await Promise.all([runWork(), runWork()]);
    expect(calls).toBe(1);
    expect([r1.deduped, r2.deduped].sort()).toEqual([false, true]);
    expect(r1.result).toEqual(r2.result);

    const snap = getUsageSnapshot("user:u1");
    expect(snap.textRequests).toBe(1);
    expect(snap.dedupedRequests).toBe(1);
    expect(snap.tokensUsed).toBe(1200);
  });

  it("uses Balanced SaaS default daily quotas (30 text, 5 images, 150k tokens)", () => {
    expect(getAILimits()).toEqual({ textLimit: 30, imageLimit: 5, tokenLimit: 150_000 });
  });

  it("enforces configurable daily text, image, and token limits", () => {
    process.env.AI_DAILY_USER_LIMIT = "2";
    process.env.AI_DAILY_IMAGE_LIMIT = "1";
    process.env.AI_DAILY_TOKEN_LIMIT = "500";

    consumeAIBudget("user:u2", "text");
    consumeAIBudget("user:u2", "text");
    expect(() => consumeAIBudget("user:u2", "text")).toThrow(AIBudgetExceededError);

    consumeAIBudget("user:u2", "image");
    expect(() => consumeAIBudget("user:u2", "image")).toThrow(AIBudgetExceededError);

    recordAITokens(500, "user:u3");
    expect(() => consumeAIBudget("user:u3", "text")).toThrow(AIBudgetExceededError);
  });
});

describe("aiProvider — transient retry & token extraction", () => {
  it("retries once on transient 429 RATE_LIMITED and returns token usage", async () => {
    let attempt = 0;
    vi.spyOn(globalThis, "fetch").mockImplementation(async () => {
      attempt += 1;
      if (attempt === 1) {
        return new Response("Too many requests", { status: 429 });
      }
      return new Response(
        JSON.stringify({
          model: "test-model",
          choices: [{ message: { content: "ok" } }],
          usage: { prompt_tokens: 12, completion_tokens: 8, total_tokens: 20 },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    });

    const res = await callOpenAIStyleEndpoint(
      "https://example.invalid/v1/chat/completions",
      {},
      "test-model",
      { prompt: "hi" },
      Date.now() + 10_000,
      "OpenAI"
    );

    expect(attempt).toBe(2);
    expect("text" in res && res.text).toBe("ok");
    expect("usage" in res && res.usage?.totalTokens).toBe(20);
  });

  it("does not retry non-retryable QUOTA_EXHAUSTED 429 errors", async () => {
    let attempt = 0;
    vi.spyOn(globalThis, "fetch").mockImplementation(async () => {
      attempt += 1;
      return new Response('{"error":{"code":"insufficient_quota"}}', { status: 429 });
    });

    const res = await callOpenAIStyleEndpoint(
      "https://example.invalid/v1/chat/completions",
      {},
      "test-model",
      { prompt: "hi" },
      Date.now() + 10_000,
      "OpenAI"
    );

    expect(attempt).toBe(1);
    expect("failure" in res && res.failure.code).toBe("QUOTA_EXHAUSTED");
  });

  it("fails over across configured providers and throws AIUnavailableError when all fail", async () => {
    const saved = {
      preferredProvider: config.preferredProvider,
      geminiApiKey: config.geminiApiKey,
      freellmapiApiKey: config.freellmapiApiKey,
      groqApiKey: config.groqApiKey,
      openrouterApiKey: config.openrouterApiKey,
      openaiApiKey: config.openaiApiKey,
    };

    try {
      config.preferredProvider = "gemini";
      config.geminiApiKey = "test-gemini-key";
      config.freellmapiApiKey = "";
      config.groqApiKey = "test-groq-key";
      config.openrouterApiKey = "";
      config.openaiApiKey = "";

      const calledUrls: string[] = [];
      vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
        const url = String(input);
        calledUrls.push(url);
        if (url.includes("generativelanguage.googleapis.com")) {
          return new Response('{"error":{"status":"RESOURCE_EXHAUSTED","message":"quota"}}', { status: 429 });
        }
        if (url.includes("api.groq.com")) {
          return new Response(
            JSON.stringify({
              model: "llama-3.3-70b-versatile",
              choices: [{ message: { content: "groq-fallback-ok" } }],
              usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        }
        return new Response("unexpected", { status: 500 });
      });

      const okRes = await generateAICompletion({ prompt: "hello", task: "failover-test" });
      expect(okRes.provider).toBe("groq");
      expect(okRes.text).toBe("groq-fallback-ok");
      expect(okRes.usage?.totalTokens).toBe(15);
      expect(calledUrls.some((u) => u.includes("generativelanguage.googleapis.com"))).toBe(true);
      expect(calledUrls.some((u) => u.includes("api.groq.com"))).toBe(true);

      // Now make both fail — must throw explicit AIUnavailableError with zero mock fallback
      vi.spyOn(globalThis, "fetch").mockImplementation(async () =>
        new Response('{"error":{"message":"invalid api key"}}', { status: 401 })
      );

      await expect(generateAICompletion({ prompt: "hello", task: "all-fail-test" })).rejects.toBeInstanceOf(AIUnavailableError);
    } finally {
      Object.assign(config, saved);
    }
  });
});

describe("devLaunchReadiness — gate logic, loopback check, and markdown rendering", () => {
  const sample: ReadinessDocument = {
    project: "Test App",
    updatedAt: "2026-12-28T08:00:00.000Z",
    auditScope: "Unit test",
    categories: ["Security", "Performance"],
    items: [
      {
        id: "s1",
        category: "Security",
        title: "Auth",
        status: "PASS",
        evidence: "auth.test.ts passed",
        notes: "",
        owner: "Audit",
        updatedAt: "2026-12-28T08:00:00.000Z",
      },
      {
        id: "p1",
        category: "Performance",
        title: "Assets",
        status: "FAIL",
        evidence: "video > 2 MB",
        notes: "compress",
        owner: "UI",
        updatedAt: "2026-12-28T08:00:00.000Z",
      },
    ],
  };

  it("returns NO-GO when any item is non-PASS and GO only when all items PASS", () => {
    const failSummary = computeReadinessSummary(sample);
    expect(failSummary.verdict).toBe("NO-GO");
    expect(failSummary.overallPercent).toBe(50);
    expect(failSummary.failed).toBe(1);

    const allPassDoc: ReadinessDocument = {
      ...sample,
      items: sample.items.map((i) => ({ ...i, status: "PASS" as const })),
    };
    const passSummary = computeReadinessSummary(allPassDoc);
    expect(passSummary.verdict).toBe("GO");
    expect(passSummary.overallPercent).toBe(100);
  });

  it("renders valid Markdown containing verdict, categories, and evidence", () => {
    const md = renderLaunchReadinessMarkdown(sample);
    expect(md).toContain("**NO-GO**");
    expect(md).toContain("### Security");
    expect(md).toContain("auth.test.ts passed");
    expect(md).toContain("video > 2 MB");
  });

  it("restricts dev dashboard access to loopback addresses only", () => {
    expect(isLoopbackAddress("127.0.0.1")).toBe(true);
    expect(isLoopbackAddress("::1")).toBe(true);
    expect(isLoopbackAddress("::ffff:127.0.0.1")).toBe(true);
    expect(isLoopbackAddress("192.168.1.50")).toBe(false);
    expect(isLoopbackAddress("8.8.8.8")).toBe(false);
    expect(isLoopbackAddress(undefined)).toBe(false);
  });
});
