import { describe, it, expect } from "vitest";
import { missingQuestions, voices } from "../channelSetup";
import { TONE_OPTIONS } from "../creator";

describe("channel setup", () => {
  it("asks only for missing preferences", () => {
    expect(missingQuestions({})).toHaveLength(3);
    expect(missingQuestions({niche:"Gaming",tone:"casual-friendly",target_audience:"  "}).map(q=>q.field)).toEqual(["target_audience"]);
    expect(missingQuestions({niche:"Music",tone:"story-driven",target_audience:"Students"})).toEqual([]);
  });
  it("uses the same voice IDs as projects and profile settings", () => {
    expect(voices.map(([id])=>id).sort()).toEqual(TONE_OPTIONS.map(t=>t.id).sort());
  });
});
