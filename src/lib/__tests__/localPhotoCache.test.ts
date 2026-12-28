import { describe, expect, it } from "vitest";
import { loadLocalCoverPhoto, photoCacheKey, saveLocalCoverPhoto } from "../localPhotoCache.js";

describe("localPhotoCache — account isolation & graceful fallback", () => {
  it("scopes cache keys strictly by userId and projectId", () => {
    expect(photoCacheKey("user_a", "proj_1")).toBe("user_a:proj_1");
    expect(photoCacheKey("user_b", "proj_1")).not.toBe(photoCacheKey("user_a", "proj_1"));
  });

  it("rejects non-image payloads, missing IDs, and oversized strings without throwing", async () => {
    expect(await saveLocalCoverPhoto("", "proj_1", "data:image/png;base64,AA")).toBe(false);
    expect(await saveLocalCoverPhoto("user_a", "proj_1", "https://example.com/x.png")).toBe(false);
    expect(await saveLocalCoverPhoto("user_a", "proj_1", "data:image/png;base64," + "A".repeat(8 * 1024 * 1024))).toBe(false);
    // In Node without indexedDB, loading gracefully returns null (never crashes).
    expect(await loadLocalCoverPhoto("user_a", "proj_1")).toBeNull();
  });
});
