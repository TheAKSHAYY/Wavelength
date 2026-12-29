import { expect, it, vi } from "vitest";
import { generateAICompletion, providerDeadline } from "../services/aiProvider.js";

vi.mock("../config.js", () => ({
  config: { preferredProvider: "groq", groqApiKey: "test", openrouterApiKey: "test", openaiBaseUrl: "" },
}));

it("moves to a configured backup on an empty response and never fetches after cancellation", async () => {
  const send = vi.fn()
    .mockResolvedValueOnce(Response.json({ choices: [] }))
    .mockResolvedValueOnce(Response.json({ choices: [{ message: { content: "Recovered draft" } }] }));
  vi.stubGlobal("fetch", send);
  try {
    await expect(generateAICompletion({ prompt: "Sample" })).resolves.toMatchObject({
      text: "Recovered draft", provider: "openrouter",
    });
    await expect(generateAICompletion({ prompt: "Sample", signal: AbortSignal.abort() }))
      .rejects.toMatchObject({ code: "ABORTED" });
    expect(send).toHaveBeenCalledTimes(2);
  } finally {
    vi.unstubAllGlobals();
  }
});

it("reserves fallback time only when a second configured model can run", () => {
  expect(providerDeadline(28000, false, 0)).toBe(28000);
  expect(providerDeadline(28000, true, 0)).toBe(20000);
  expect(providerDeadline(3100, true, 100)).toBe(1600);
  expect(providerDeadline(3000, true, 100)).toBe(3000);
});
