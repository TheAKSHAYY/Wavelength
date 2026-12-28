import { once } from "node:events";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import sharp from "sharp";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { config } from "../config.js";
import geminiRouter from "../routes/gemini.js";
import { _resetAIGuardForTests } from "../services/aiGuard.js";

vi.mock("../config.js", () => ({
  config: {
    apiToken: "mock-app-token",
    geminiApiKey: "mock-provider-key",
    geminiImageModel: "gemini-3.1-flash-lite-image",
  },
}));

// Exercise the actual SDK request serialization. Only local HTTP uses the real fetch.
const localFetch = globalThis.fetch;
const google = vi.fn<typeof fetch>();
const brief = { prompt: "Private thumbnail brief", style: "Sunset", negativePrompt: "Phone screens" };
let server: Server;
let url: string;

beforeAll(async () => {
  vi.stubGlobal("fetch", google);
  const app = express().use(express.json()).use("/api/gemini", geminiRouter);
  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  url = "http://127.0.0.1:" + (server.address() as AddressInfo).port + "/api/gemini/generate-image";
});

beforeEach(() => {
  _resetAIGuardForTests();
  config.geminiApiKey = "mock-provider-key";
  google.mockReset();
});

afterAll(() => {
  vi.unstubAllGlobals();
  server.close();
});

async function post(body = brief, token = config.apiToken) {
  const response = await localFetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-api-key": token },
    body: JSON.stringify(body),
  });
  return { status: response.status, body: await response.json() };
}

describe("Gemini thumbnail generation", () => {
  it("uses authenticated, single-shot 16:9 generation and creates a JPEG for export", async () => {
    const png = await sharp({ create: { width: 64, height: 36, channels: 3, background: "#441122" } })
      .png()
      .toBuffer();
    google.mockResolvedValueOnce(
      Response.json({
        candidates: [
          {
            content: {
              parts: [
                { text: "A thumbnail" },
                { thought: true, inlineData: { mimeType: "image/png", data: "invalid" } },
                { inlineData: { mimeType: "image/png", data: png.toString("base64") } },
              ],
            },
          },
        ],
      })
    );
    const result = await post();
    expect(google).toHaveBeenCalledTimes(1);
    const [target, request] = google.mock.calls[0];
    expect(String(target)).toBe(
      "https://generativelanguage.googleapis.com/v1beta/models/" + config.geminiImageModel + ":generateContent"
    );
    expect(new Headers(request?.headers).get("x-goog-api-key")).toBe(config.geminiApiKey);
    const submitted = JSON.parse(String(request?.body));
    expect(submitted.generationConfig).toMatchObject({
      responseModalities: ["IMAGE"],
      imageConfig: { aspectRatio: "16:9" },
    });
    for (const value of Object.values(brief)) expect(submitted.contents[0].parts[0].text).toContain(value);
    expect(result.status).toBe(200);
    expect(result.body.provider).toBe("nano-banana");
    expect(result.body.image).toMatch(/^data:image\/jpeg;base64,/);
    const image = Buffer.from(result.body.image.split(",")[1], "base64");
    expect(await sharp(image).metadata()).toMatchObject({ width: 1280, height: 720, format: "jpeg" });
  });

  it("does not send paid image requests with text-only credentials", async () => {
    const original = config.geminiImageModel;
    try {
      config.geminiImageModel = "";
      expect(await post()).toMatchObject({ status: 503, body: { code: "NO_PROVIDER_CONFIGURED" } });
      expect(google).not.toHaveBeenCalled();
    } finally {
      config.geminiImageModel = original;
    }
  });

  it("rejects missing login, invalid requests and missing credentials without contacting a provider", async () => {
    expect((await post(brief, "")).status).toBe(401);
    expect((await post({ ...brief, prompt: "" })).status).toBe(400);
    config.geminiApiKey = "";
    const result = await post();
    expect(result).toMatchObject({ status: 503, body: { code: "NO_PROVIDER_CONFIGURED", retryable: false } });
    expect(result.body.recovery).not.toContain("GEMINI_API_KEY");
    expect(google).not.toHaveBeenCalled();
  });

  it.each([
    [400, "API_KEY_INVALID", "AUTH_INVALID"],
    [403, "Forbidden", "AUTH_INVALID"],
    [404, "Unknown model", "MODEL_NOT_FOUND"],
    [429, "Quota exhausted", "QUOTA_EXHAUSTED"],
    [429, "Rate limited", "RATE_LIMITED"],
    [504, "Timeout", "TIMEOUT"],
    [500, "Internal error", "PROVIDER_ERROR"],
  ] as const)(
    "reports %i %s without disclosing sensitive data or trying a second provider",
    async (status, message, code) => {
      const sensitive = message + " " + config.geminiApiKey + " " + brief.prompt;
      google.mockResolvedValueOnce(Response.json({ error: { code: status, message: sensitive } }, { status }));
      const result = await post();
      expect(result.body.code).toBe(code);
      expect(JSON.stringify(result.body)).not.toContain(config.geminiApiKey);
      expect(JSON.stringify(result.body)).not.toContain(brief.prompt);
      expect(google).toHaveBeenCalledTimes(1);
    }
  );

  it("handles blocked, text-only and malformed image responses without fabricating a result", async () => {
    google.mockResolvedValueOnce(Response.json({ promptFeedback: { blockReason: "SAFETY" } }));
    expect((await post()).status).toBe(422);
    google.mockResolvedValueOnce(Response.json({ candidates: [{ content: { parts: [{ text: "No image" }] } }] }));
    expect((await post()).body.code).toBe("EMPTY_RESPONSE");
    google.mockResolvedValueOnce(
      Response.json({
        candidates: [{ content: { parts: [{ inlineData: { mimeType: "image/png", data: "notanimage" } }] } }],
      })
    );
    expect((await post()).body.code).toBe("PROVIDER_ERROR");
    expect(google).toHaveBeenCalledTimes(3);
  });
});
