import { describe, it, expect } from "vitest";
import { hashPassword, verifyPassword, signToken, verifyToken } from "../auth.js";

describe("password hashing (async scrypt)", () => {
  it("verifies the correct password", async () => {
    const stored = await hashPassword("correct horse battery staple");
    expect(stored).toContain(":");
    expect(await verifyPassword("correct horse battery staple", stored)).toBe(true);
  });

  it("rejects a wrong password", async () => {
    const stored = await hashPassword("correct horse battery staple");
    expect(await verifyPassword("wrong password", stored)).toBe(false);
  });

  it("rejects malformed stored hashes", async () => {
    expect(await verifyPassword("anything", "not-a-real-hash")).toBe(false);
    expect(await verifyPassword("anything", "salt:zzzz")).toBe(false);
  });
});

describe("JWT signing", () => {
  it("round-trips a signed token with token_version", () => {
    const token = signToken({ id: "u1", email: "a@example.com", name: "A", token_version: 3 });
    const payload = verifyToken(token);
    expect(payload?.sub).toBe("u1");
    expect(payload?.email).toBe("a@example.com");
    expect(payload?.name).toBe("A");
    expect(payload?.tv).toBe(3);
  });

  it("rejects garbage tokens", () => {
    expect(verifyToken("not.a.jwt")).toBeNull();
    expect(verifyToken("")).toBeNull();
  });
});
