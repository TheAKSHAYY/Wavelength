import { afterEach, describe, expect, it, vi } from "vitest";
import { credibleTitle, isNearDuplicateTitle, learnFromProjects } from "../services/creatorBrain.js";
import { classifyParseFailure } from "../services/aiDiagnostics.js";
import {
  _resetAIGuardForTests,
  withInFlightDedup,
} from "../services/aiGuard.js";
import {
  callOpenAIStyleEndpoint,
  classifyHttpFailure,
  classifyNetworkFailure,
  parseRetryAfterMs,
  providerDeadline,
} from "../services/aiProvider.js";
import { parseTitleResponse } from "../services/titleIntelligence.js";
import { parseScriptDurationBudget } from "../services/scriptIntelligence.js";

afterEach(() => {
  _resetAIGuardForTests();
  vi.restoreAllMocks();
});

describe("Title quality guardrails — brief evaluation cases", () => {
  it("accepts useful directions and rejects invented claims across Hindi, Hinglish, and English", () => {
    // 1. Python vs Java for college beginners
    expect(
      credibleTitle(
        "College mein pehli language Python rakhu ya Java?",
        "Python vs Java for college beginners"
      )
    ).toBe(true);
    expect(
      credibleTitle(
        "Python seekho — 100% guaranteed placement aur 12 LPA package",
        "Python vs Java for college beginners"
      )
    ).toBe(false);
    expect(
      credibleTitle(
        "Java se pehli salary pakki kaise karein",
        "Python vs Java for college beginners"
      )
    ).toBe(false);

    // 2. घर पर कुरकुरा डोसा
    expect(
      credibleTitle("तवे पर डोसा चिपकता क्यों है?", "घर पर कुरकुरा डोसा")
    ).toBe(true);
    expect(
      credibleTitle("सिर्फ 2 मिनट में जादुई कुरकुरा डोसा", "घर पर कुरकुरा डोसा")
    ).toBe(false);
    expect(
      credibleTitle("5 मिनट में होटल जैसा डोसा — 100% गारंटी", "घर पर कुरकुरा डोसा")
    ).toBe(false);

    // 3. Bareilly at night filmed on a phone
    expect(
      credibleTitle(
        "Bareilly after dark through a phone camera",
        "Bareilly at night filmed on a phone"
      )
    ).toBe(true);
    expect(
      credibleTitle(
        "Shot Bareilly at night on iPhone 16 Pro for ₹500",
        "Bareilly at night filmed on a phone"
      )
    ).toBe(false);
    expect(
      credibleTitle(
        "I filmed Bareilly at night and my results surprised me",
        "Bareilly at night filmed on a phone"
      )
    ).toBe(false);
  });

  it("detects near-duplicate titles and parses fenced truncated JSON arrays", () => {
    expect(
      isNearDuplicateTitle(
        "Python vs Java for college beginners",
        "Java vs Python for college beginners"
      )
    ).toBe(true);
    expect(
      isNearDuplicateTitle(
        "Bareilly after dark through a phone camera",
        "How street lamps shape night video in Bareilly"
      )
    ).toBe(false);

    const fencedTruncated =
      '```json\n{"titles":[{"title":"Bareilly after dark through a phone camera","whyItWorks":"Specific place and gear"},{"title":"Night lights';
    expect(parseTitleResponse(fencedTruncated)).toEqual({
      titles: [
        {
          title: "Bareilly after dark through a phone camera",
          whyItWorks: "Specific place and gear",
        },
      ],
    });
  });
});

describe("AI interruption hardening — Retry-After, cancellation, and error hygiene", () => {
  it("honors full Retry-After: 10s wait with fake timers when budget allows, and skips retry when too short", async () => {
    expect(parseRetryAfterMs("2")).toBe(2000);
    expect(parseRetryAfterMs("10")).toBe(10_000);
    expect(parseRetryAfterMs("invalid")).toBeUndefined();

    vi.useFakeTimers();
    try {
      const start = Date.now();
      let insufficientAttempts = 0;
      vi.spyOn(globalThis, "fetch").mockImplementation(async () => {
        insufficientAttempts += 1;
        return new Response("Too many requests", {
          status: 429,
          headers: { "Retry-After": "10" },
        });
      });

      const shortRes = await callOpenAIStyleEndpoint(
        "https://example.invalid/v1/chat/completions",
        {},
        "test-model",
        { prompt: "test" },
        start + 11_000, // 11s left < 10s wait + 2.5s safety reserve
        "OpenAI"
      );
      expect(insufficientAttempts).toBe(1);
      expect("failure" in shortRes && shortRes.failure.code).toBe("RATE_LIMITED");
      expect(Date.now() - start).toBe(0);

      // Now with sufficient deadline (25s): must NOT retry before the full 10,000ms elapse!
      let sufficientAttempts = 0;
      const attemptTimes: number[] = [];
      vi.spyOn(globalThis, "fetch").mockImplementation(async () => {
        sufficientAttempts += 1;
        attemptTimes.push(Date.now() - start);
        if (sufficientAttempts === 1) {
          return new Response("Too many requests", {
            status: 429,
            headers: { "Retry-After": "10" },
          });
        }
        return new Response(
          JSON.stringify({
            model: "test-model",
            choices: [{ message: { content: '{"ok":true}' } }],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      });

      const pending = callOpenAIStyleEndpoint(
        "https://example.invalid/v1/chat/completions",
        {},
        "test-model",
        { prompt: "test" },
        start + 25_000,
        "OpenAI"
      );

      await vi.advanceTimersByTimeAsync(9_999);
      expect(sufficientAttempts).toBe(1);

      await vi.advanceTimersByTimeAsync(1);
      const okRes = await pending;
      expect(sufficientAttempts).toBe(2);
      expect(attemptTimes[1] - attemptTimes[0]).toBe(10_000);
      expect("text" in okRes && okRes.text).toBe('{"ok":true}');
    } finally {
      vi.useRealTimers();
    }
  });

  it("stops immediately with ABORTED when caller cancels and never retries", async () => {
    const controller = new AbortController();
    controller.abort();
    const spy = vi.spyOn(globalThis, "fetch");

    const res = await callOpenAIStyleEndpoint(
      "https://example.invalid/v1/chat/completions",
      {},
      "test-model",
      { prompt: "test", signal: controller.signal },
      Date.now() + 10_000,
      "OpenAI"
    );

    expect(spy).not.toHaveBeenCalled();
    expect("failure" in res && res.failure.code).toBe("ABORTED");
  });

  it("keeps infrastructure instructions out of creator-facing error messages", () => {
    const samples = [
      classifyHttpFailure("Gemini", 401, "API_KEY_INVALID"),
      classifyHttpFailure("OpenAI", 429, "insufficient_quota"),
      classifyHttpFailure("FreeLLMAPI", 404, "model not found", "http://localhost:3001/v1"),
      classifyHttpFailure("Groq", 500, "internal"),
      classifyNetworkFailure("FreeLLMAPI", new TypeError("fetch failed"), "http://localhost:3001/v1"),
    ];

    for (const s of samples) {
      const combined = `${s.reason} ${s.recovery}`;
      expect(combined).not.toMatch(/GEMINI_API_KEY|FREELLMAPI|OPENAI_API_KEY|AI_PROVIDER|\.env/i);
    }
  });

  it("distinguishes malformed output from incomplete responses", () => {
    expect(classifyParseFailure(new Error("Failed to parse Title Intelligence AI response as valid JSON."))).toBe(
      "MALFORMED_OUTPUT"
    );
    expect(classifyParseFailure(new Error("AI returned an incomplete script."))).toBe(
      "INCOMPLETE_RESPONSE"
    );
  });

  it("reserves deadline budget for a backup provider so primary retries cannot starve fallback", () => {
    const now = 1_000;
    const totalEnd = now + 28_000;
    const primaryEnd = providerDeadline(totalEnd, true, now);
    const soloEnd = providerDeadline(totalEnd, false, now);
    expect(soloEnd).toBe(totalEnd);
    expect(totalEnd - primaryEnd).toBeGreaterThanOrEqual(4_000);
    expect(primaryEnd - now).toBeGreaterThan(15_000);
  });

  it("scales script word, section, and token budgets to any requested duration (1-60 min)", () => {
    const short = parseScriptDurationBudget("2 minutes", "full");
    expect(short.targetWords).toBe(280);
    expect(short.maxSections).toBeLessThanOrEqual(3);

    const range = parseScriptDurationBudget("5-8 minutes", "full");
    expect(range.minWords).toBe(700);
    expect(range.maxWords).toBe(1120);

    const long = parseScriptDurationBudget("30 minutes", "full");
    expect(long.targetWords).toBe(4200);
    expect(long.maxTokens).toBe(8192);
    expect(long.minSections).toBeGreaterThanOrEqual(8);

    const clamped = parseScriptDurationBudget("999 minutes", "full");
    expect(clamped.targetMinutes).toBe(60);
  });
});

describe("Two-account isolation, opt-out, and insufficient data", () => {
  it("isolates in-flight coalescing per account and honors history opt-out", async () => {
    let calls = 0;
    const makeCall = (userKey: string) =>
      withInFlightDedup(userKey, "title-intelligence", { topic: "Dosa" }, async () => {
        calls += 1;
        await new Promise((r) => setTimeout(r, 25));
        return { owner: userKey };
      });

    const [a, b] = await Promise.all([makeCall("user:alice"), makeCall("user:bob")]);
    expect(calls).toBe(2);
    expect(a.result).toEqual({ owner: "user:alice" });
    expect(b.result).toEqual({ owner: "user:bob" });
    expect(a.deduped).toBe(false);
    expect(b.deduped).toBe(false);

    const twoTitles = {
      projects: [
        { language: "Hindi", packaging: { selectedTitle: "तवे पर डोसा चिपकता क्यों है?" } },
        { language: "Hindi", packaging: { selectedTitle: "बैटर कितना गाढ़ा रखें?" } },
      ],
    };
    expect(learnFromProjects(twoTitles, "Hindi")).toBeUndefined();

    const optedOut = {
      creatorLearning: false,
      projects: [
        ...twoTitles.projects,
        { language: "Hindi", packaging: { selectedTitle: "लोहे बनाम नॉन-स्टिक तवा" } },
      ],
    };
    expect(learnFromProjects(optedOut, "Hindi")).toBeUndefined();
  });
});
