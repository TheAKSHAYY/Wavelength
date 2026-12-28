import { describe, expect, it, vi, afterEach } from "vitest";
import sharp from "sharp";
import {
  classifyHttpFailure,
  classifyNetworkFailure,
  sanitizeErrorSnippet,
  callOpenAIStyleEndpoint,
} from "../services/aiProvider.js";
import { buildThumbnailOverlaySvg, wrapHeadline } from "../routes/export.js";
import { calculateProjectProgress, isPlaceholderTopic } from "../../src/lib/project.js";
import type { Project } from "../../src/types.js";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("AI Error Classification & Secret Redaction", () => {
  it("classifies 401/403 as AUTH_INVALID without leaking env key names to creators", () => {
    const f = classifyHttpFailure("Gemini", 401, "Invalid API key");
    expect(f.code).toBe("AUTH_INVALID");
    expect(f.retryable).toBe(false);
    expect(f.recovery).not.toContain("GEMINI_API_KEY");
  });

  it("distinguishes QUOTA_EXHAUSTED from transient RATE_LIMITED on 429", () => {
    const quota = classifyHttpFailure("OpenAI", 429, '{"error":{"code":"insufficient_quota"}}');
    expect(quota.code).toBe("QUOTA_EXHAUSTED");
    expect(quota.retryable).toBe(false);

    const rate = classifyHttpFailure("Groq", 429, "Too many requests per minute");
    expect(rate.code).toBe("RATE_LIMITED");
    expect(rate.retryable).toBe(true);
  });

  it("classifies ECONNREFUSED on FreeLLMAPI without leaking env names to creators", () => {
    const err = Object.assign(new Error("fetch failed"), { cause: { code: "ECONNREFUSED" } });
    const f = classifyNetworkFailure("FreeLLMAPI", err, "http://localhost:3001/v1");
    expect(f.code).toBe("CONNECTION_REFUSED");
    expect(f.recovery).not.toContain("FREELLMAPI_BASE_URL");
    expect(f.retryable).toBe(true);
  });

  it("classifies AbortError as TIMEOUT", () => {
    const err = Object.assign(new Error("aborted"), { name: "AbortError" });
    const f = classifyNetworkFailure("FreeLLMAPI", err);
    expect(f.code).toBe("TIMEOUT");
    expect(f.retryable).toBe(true);
  });

  it("redacts secret key prefixes from error snippets", () => {
    const snippet = sanitizeErrorSnippet(
      "Bad key AIzaSyFakeKey123456 sk-secret9999999999 freellmapi-mykey123 Bearer tok_abc"
    );
    expect(snippet).not.toContain("AIzaSyFakeKey");
    expect(snippet).not.toContain("sk-secret");
    expect(snippet).not.toContain("freellmapi-mykey");
    expect(snippet).not.toContain("tok_abc");
    expect(snippet).toContain("[redacted-key]");
  });
});

describe("FreeLLMAPI OpenAI-Compatible Client", () => {
  it("sends Bearer auth + model=auto and retries without response_format on 400", async () => {
    const calls: Array<{ url: string; auth?: string; body: Record<string, unknown> }> = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const headers = (init?.headers || {}) as Record<string, string>;
      const body = JSON.parse(String(init?.body || "{}")) as Record<string, unknown>;
      calls.push({ url: String(input), auth: headers.Authorization, body });

      if (calls.length === 1) {
        return new Response('{"error":"response_format is not supported by this model"}', {
          status: 400,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response(
        JSON.stringify({
          model: "llama-3.3-70b",
          choices: [{ message: { content: '{"ok":true}' } }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    });

    const res = await callOpenAIStyleEndpoint(
      "http://localhost:3001/v1/chat/completions",
      { Authorization: "Bearer test-placeholder-only" },
      "auto",
      { prompt: "Return JSON", jsonMode: true },
      Date.now() + 10_000,
      "FreeLLMAPI"
    );

    expect("text" in res && res.text).toBe('{"ok":true}');
    expect("modelUsed" in res && res.modelUsed).toBe("llama-3.3-70b");
    expect(calls).toHaveLength(2);
    expect(calls[0].url).toBe("http://localhost:3001/v1/chat/completions");
    expect(calls[0].auth).toBe("Bearer test-placeholder-only");
    expect(calls[0].body.response_format).toEqual({ type: "json_object" });
    expect(calls[1].body.response_format).toBeUndefined();
  });
});

describe("Thumbnail Compositor (1280x720 Sharp Export)", () => {
  it("wraps headlines cleanly into max 3 lines", () => {
    const lines = wrapHeadline("how india runs billions of free upi payments", 12);
    expect(lines.length).toBeGreaterThanOrEqual(2);
    expect(lines.length).toBeLessThanOrEqual(3);
    expect(lines[0]).toBe("HOW INDIA");
  });

  it("escapes XML and composites a valid 1280x720 JPEG for all 4 templates", async () => {
    const templates = ["split-left", "impact-corner", "top-banner", "pill-pop"] as const;
    const base = await sharp({
      create: { width: 1280, height: 720, channels: 3, background: { r: 20, g: 24, b: 34 } },
    })
      .jpeg()
      .toBuffer();

    for (const template of templates) {
      const svg = buildThumbnailOverlaySvg({
        text: "STOP <DOING> THIS & SAVE",
        badgeText: "2026",
        fontFamily: "Anton",
        template,
        theme: "coral-dark",
      });
      expect(svg).toContain("&lt;DOING&gt;");
      expect(svg).toContain("&amp;");
      const out = await sharp(base)
        .composite([{ input: Buffer.from(svg), top: 0, left: 0 }])
        .jpeg({ quality: 92 })
        .toBuffer();
      const meta = await sharp(out).metadata();
      expect(meta.width).toBe(1280);
      expect(meta.height).toBe(720);
      expect(meta.format).toBe("jpeg");
    }

    // Light editorial theme uses dark ink on bright background (no dark scrim covering it)
    const lightSvg = buildThumbnailOverlaySvg({
      text: "3X BETTER CTR",
      badgeText: "CASE STUDY",
      fontFamily: "Anton",
      template: "split-left",
      theme: "ink-light",
      scrimOpacity: 0.25,
    });
    expect(lightSvg).toContain("#0B0B0F");
    expect(lightSvg).toContain("#FFFFFF");
  }, 20_000);
});

describe("Placeholder Topic Guard & Deterministic Progress", () => {
  it("detects empty and placeholder titles while allowing real topics", () => {
    expect(isPlaceholderTopic("")).toBe(true);
    expect(isPlaceholderTopic("New Short Video")).toBe(true);
    expect(isPlaceholderTopic("New Vertical Short")).toBe(true);
    expect(isPlaceholderTopic("Untitled Project")).toBe(true);
    expect(isPlaceholderTopic("Draft")).toBe(true);
    expect(isPlaceholderTopic("How UPI makes money at zero fee")).toBe(false);
    expect(isPlaceholderTopic("BCA internships roadmap 2026")).toBe(false);
  });

  it("computes deterministic 25%-per-milestone progress", () => {
    const base: Project = {
      id: "p1",
      title: "New Short Video",
      topic: "New Short Video",
      contentType: "Short",
      status: "Draft",
      createdAt: "",
      updatedAt: "",
      progressPercent: 0,
    };
    expect(calculateProjectProgress(base).percent).toBe(0);

    const withTopic = { ...base, title: "How UPI works", topic: "How UPI works" };
    expect(calculateProjectProgress(withTopic).percent).toBe(25);

    const withPack = { ...withTopic, packaging: { selectedTitle: "Why UPI Is Free" } };
    expect(calculateProjectProgress(withPack).percent).toBe(50);

    const ready = {
      ...withPack,
      longFormScript: {
        title: "Why UPI Is Free",
        hook: "h",
        intro: "i",
        sections: [],
        cta: "c",
        estimatedMinutes: 8,
      },
      status: "Ready to Record" as const,
    };
    const done = calculateProjectProgress(ready);
    expect(done.percent).toBe(100);
    expect(done.completed).toBe(4);
  });
});
