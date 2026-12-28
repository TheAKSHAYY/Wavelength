import { describe, it, expect, vi } from "vitest";
import {
  escapeXml,
  fetchSafeRemoteImage,
  isHexColor,
  isLocalhostOrigin,
  isSafeHttpUrl,
  sanitizeCssColor,
} from "../security.js";
import { parseLLMJson } from "../services/jsonUtils.js";
import { detectVideoFormat } from "../services/scriptIntelligence.js";
import { evaluateShortsQuality } from "../services/shortsQuality.js";
import { parseTimeRange } from "../services/shortsValidation.js";

describe("Security hardening helpers", () => {
  it("stops oversized streamed image downloads without relying on Content-Length", async () => {
    const cancel = vi.fn();
    const chunk = new Uint8Array(1024 * 1024);
    let remaining = 12;
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        if (remaining-- > 0) controller.enqueue(chunk);
        else controller.close();
      },
      cancel,
    });
    vi.stubGlobal("fetch", async () => new Response(body, { headers: { "Content-Type": "image/jpeg" } }));
    try {
      await expect(fetchSafeRemoteImage("https://1.1.1.1/image.jpg")).rejects.toThrow("8 MB");
      expect(cancel).toHaveBeenCalledOnce();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("blocks SSRF private/loopback/metadata/non-HTTPS URLs", async () => {
    await expect(fetchSafeRemoteImage("http://example.com/a.jpg")).rejects.toThrow(/HTTPS/i);
    await expect(fetchSafeRemoteImage("https://localhost/secret")).rejects.toThrow(/Private/i);
    await expect(fetchSafeRemoteImage("https://127.0.0.1/admin")).rejects.toThrow(/Private|restricted/i);
    await expect(fetchSafeRemoteImage("https://169.254.169.254/latest/meta-data/")).rejects.toThrow(/Private|restricted/i);
    await expect(fetchSafeRemoteImage("https://10.0.0.5/internal.png")).rejects.toThrow(/Private|restricted/i);
    await expect(fetchSafeRemoteImage("https://[::1]/a.png")).rejects.toThrow(/Private|restricted/i);
  });

  it("validates localhost origins by hostname, not substring", () => {
    expect(isLocalhostOrigin("http://localhost:11434/v1")).toBe(true);
    expect(isLocalhostOrigin("http://127.0.0.1:8080/v1")).toBe(true);
    expect(isLocalhostOrigin("https://evil.example/?ref=localhost")).toBe(false);
    expect(isLocalhostOrigin("https://localhost.evil.example")).toBe(false);
  });

  it("sanitizes colors, URLs, and XML entities", () => {
    expect(isHexColor("#FF6B4A")).toBe(true);
    expect(isHexColor("red; background:url(x)")).toBe(false);
    expect(sanitizeCssColor("#00F0FF", "#FFE600")).toBe("#00F0FF");
    expect(sanitizeCssColor("rgba(0,0,0,0.85)", "#000")).toBe("rgba(0,0,0,0.85)");
    expect(sanitizeCssColor("red</style><script>", "#FFE600")).toBe("#FFE600");
    expect(isSafeHttpUrl("https://youtube.com/@me")).toBe(true);
    expect(isSafeHttpUrl("javascript:alert(1)")).toBe(false);
    expect(escapeXml(`<tag attr="1">'&`)).toBe("&lt;tag attr=&quot;1&quot;&gt;&apos;&amp;");
  });
});

describe("Shared LLM JSON parser", () => {
  it("extracts fenced JSON and preserves colons inside strings", () => {
    const raw = 'Sure!\n```json\n{"note":"Ratio: 16:9 for YouTube", "items":[1,2,]}\n```';
    const parsed = parseLLMJson<{ note: string; items: number[] }>(raw, "test");
    expect(parsed.note).toBe("Ratio: 16:9 for YouTube");
    expect(parsed.items).toEqual([1, 2]);
  });

  it("throws explicit error on invalid non-JSON text", () => {
    expect(() => parseLLMJson("Sorry, I cannot help with that.", "test")).toThrow(/Failed to parse/);
  });
});

describe("Backend logic bug fixes", () => {
  it("does not misclassify words containing 'or' as Head-to-Head Comparison", () => {
    const res = detectVideoFormat("Morning Routine for Creators", "Healthy habits");
    expect(res.format).not.toBe("Head-to-Head Comparison");
    expect(detectVideoFormat("iPhone vs Samsung", "phone review").format).toBe("Head-to-Head Comparison");
  });

  it("fails humanTestPassed on empty script instead of passing vacuously", () => {
    const qa = evaluateShortsQuality("", 75, 30, { topic: "Black holes" });
    expect(qa.humanTestPassed).toBe(false);
    expect(qa.durationAccuracy).toBe(false);
    expect(qa.scorecard.hookRelevance).toBeLessThan(5);
  });

  it("returns duration 0 when end <= start in parseTimeRange", () => {
    expect(parseTimeRange("10-5s")).toEqual({ start: 10, end: 5, duration: 0 });
    expect(parseTimeRange("bad-range")).toEqual({ start: 0, end: 0, duration: 0 });
  });
});
