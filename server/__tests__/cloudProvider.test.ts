import { expect, it } from "vitest";
import { freeLLMEndpoint } from "../config.js";

it("keeps the local router available only in local development", () => {
  expect(freeLLMEndpoint(undefined, false)).toBe("http://localhost:3001/v1");
  for (const endpoint of [undefined, "http://localhost:3001/v1", "https://127.0.0.1/v1", "https://[::1]/v1", "invalid"]) {
    expect(freeLLMEndpoint(endpoint, true)).toBe("");
  }
  expect(freeLLMEndpoint("https://router.example.org/v1", true)).toBe("https://router.example.org/v1");
});
