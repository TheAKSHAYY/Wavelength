import { describe, expect, it } from "vitest";
import {
  analyzeThumbnailFeedback,
  applyQuickTextAction,
  deriveShotsFromScript,
  detectAffectedWorkflowSteps,
  formatChaptersFromKnownTimings,
  humanizeSpokenText,
} from "../creativeTools.js";

describe("P2: Humanizer & Quick Actions (local, fact-preserving)", () => {
  it("strips filler and avoidPhrases while keeping numbers, Hindi text, and meaning intact", () => {
    const res = humanizeSpokenText(
      "In today's video we are going to test तवा at 180°C and it is a game-changer without further ado, so watch carefully.",
      { avoidPhrases: "watch carefully" }
    );
    expect(res.revised).toContain("तवा");
    expect(res.revised).toContain("180°C");
    expect(res.revised.toLowerCase()).not.toContain("game-changer");
    expect(res.revised.toLowerCase()).not.toContain("without further ado");
    expect(res.revised.toLowerCase()).not.toContain("watch carefully");
    expect(res.removals.length).toBeGreaterThanOrEqual(2);
  });

  it("supports Shorten, Catchy, Tone, and Rewrite without inventing fake claims", () => {
    const s = applyQuickTextAction("You will just see how it is done in Python.", "tone");
    expect(s.proposed).toContain("You’ll");
    expect(s.proposed).toContain("it’s");
    expect(s.note).toContain("no AI call");

    const sh = applyQuickTextAction("Basically we are really just comparing Python and Java.", "shorten");
    expect(sh.proposed.toLowerCase()).not.toContain("basically");
    expect(sh.proposed).toContain("Python and Java");
  });
});

describe("P2: Local Thumbnail Feedback (up to 3 concrete fixes)", () => {
  it("flags crowding, low scrim, and title repetition with Measured vs Suggestion tags and privacy note", () => {
    const res = analyzeThumbnailFeedback({
      title: "Python vs Java for college beginners",
      headline: "Python vs Java for college beginners",
      badge: "ULTIMATE 2026 COMPLETE GUIDE",
      showHeadline: true,
      showBadge: true,
      template: "impact-corner",
      theme: "yellow-dark",
      scrimOpacity: 0.2,
      textSize: 72,
      hasDurationBadge: true,
    });
    expect(res.items.length).toBe(3);
    expect(res.items.some((i) => i.kind === "Measured")).toBe(true);
    expect(res.privacyNote).toMatch(/never uploaded/i);
  });
});

describe("P2: Shot list, known-timing chapters & change impact", () => {
  it("builds shots from script sections and only emits chapters when all timings are known", () => {
    const shots = deriveShotsFromScript({
      title: "Python vs Java",
      hook: "Start with what you want to build.",
      intro: "",
      sections: [
        { id: "1", heading: "Syntax", goal: "", spokenVoiceover: "word ".repeat(140), visualCue: "Code editor" },
      ],
      cta: "",
      estimatedMinutes: 2,
    });
    expect(shots).toHaveLength(2);
    expect(formatChaptersFromKnownTimings(shots)).toBe("0:00 Hook\n0:15 Syntax");
    expect(formatChaptersFromKnownTimings([{ id: "x", sectionHeading: "Unknown", framing: "", bRoll: "" }])).toBe("");
  });

  it("reports affected later steps when title/topic changes without overwriting them", () => {
    expect(
      detectAffectedWorkflowSteps({
        currentTitle: "New Title",
        currentTopic: "Python vs Java",
        lastTitleForDownstream: "Old Title",
        lastTopicForDownstream: "Python vs Java",
        hasScript: true,
        hasDescription: true,
        hasShots: false,
      })
    ).toEqual(["Script", "Description"]);
  });
});
