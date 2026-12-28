import { describe, expect, it } from "vitest";
import {
  MAX_PROJECT_SNAPSHOTS,
  appendSnapshot,
  compareTitleEditorial,
  createProjectSnapshot,
  knownDurationLabel,
  restoreSnapshotIntoProject,
} from "../project.js";
import { learnFromProjects } from "../../../server/services/creatorBrain.js";
import type { Project } from "../../types.js";

function sampleProject(overrides: Partial<Project> = {}): Project {
  return {
    id: "p1",
    title: "Python vs Java for college beginners",
    topic: "Python vs Java for college beginners",
    contentType: "Full Video",
    status: "Writing",
    language: "Hinglish",
    createdAt: "2026-12-20T00:00:00.000Z",
    updatedAt: "2026-12-28T00:00:00.000Z",
    progressPercent: 50,
    packaging: {
      selectedTitle: "Python vs Java for college beginners",
      overlayText: "PYTHON VS JAVA",
      renderedImageUrl: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==",
      variants: ["data:image/png;base64,AAAA", "/covers/food.webp"],
    },
    longFormScript: {
      title: "Python vs Java",
      hook: "Original hook",
      intro: "Intro",
      sections: [{ id: "s1", heading: "Part 1", goal: "", spokenVoiceover: "Voice", visualCue: "" }],
      cta: "Subscribe",
      estimatedMinutes: 8,
    },
    ...overrides,
  };
}

describe("P1: Bounded reversible version history", () => {
  it("strips inline data URLs and caps snapshots at MAX_PROJECT_SNAPSHOTS", () => {
    let proj = sampleProject();
    for (let i = 0; i < MAX_PROJECT_SNAPSHOTS + 4; i++) {
      const snap = createProjectSnapshot(proj, "manual", `Snap ${i}`);
      expect(snap.packaging?.renderedImageUrl).toBeUndefined();
      expect(snap.packaging?.variants).toEqual(["/covers/food.webp"]);
      proj = { ...proj, snapshots: appendSnapshot(proj, snap) };
    }
    expect(proj.snapshots?.length).toBe(MAX_PROJECT_SNAPSHOTS);
    expect(proj.snapshots?.[0].label).toBe(`Snap ${MAX_PROJECT_SNAPSHOTS + 3}`);
  });

  it("saves a Before restore snapshot so restoration is reversible", () => {
    const original = sampleProject();
    const snap = createProjectSnapshot(original, "before-regenerate", "Before rewrite");
    const edited = sampleProject({
      title: "Edited newer title",
      packaging: { ...original.packaging, selectedTitle: "Edited newer title", overlayText: "NEW HEADLINE" },
    });
    const restoredPatch = restoreSnapshotIntoProject(edited, snap);
    expect(restoredPatch.title).toBe(original.title);
    expect(restoredPatch.packaging?.overlayText).toBe("PYTHON VS JAVA");
    expect(restoredPatch.snapshots?.[0].reason).toBe("before-restore");
    expect(restoredPatch.snapshots?.[0].packaging?.overlayText).toBe("NEW HEADLINE");
  });
});

describe("P1: YouTube preview duration (no invented timestamps)", () => {
  it("returns null when duration is unknown and formats real duration when known", () => {
    expect(knownDurationLabel(sampleProject({ longFormScript: undefined }))).toBeNull();
    expect(knownDurationLabel(sampleProject())).toBe("8:00");
    expect(
      knownDurationLabel(
        sampleProject({
          contentType: "Short",
          shorts: [
            {
              topic: "Test",
              platform: "YouTube Shorts",
              strategy: { contentAngle: "", whyThisAngleWorks: "", targetAudience: "", goal: "", tone: "", creatorMode: "Educator", estimatedWords: 100, pacing: "Fast" },
              hooks: { options: [], selectedHookId: "", selectedHookText: "", selectionRationale: "" },
              script: { fullVoiceover: "", wordCount: 100, estimatedSeconds: 45, durationFormatted: "0:45" },
              timeline: [],
              editing: { pacing: "", cutFrequency: "", transitions: [], captionStrategy: { style: "Two-line clean sans", colorScheme: { active: "", default: "" }, highlightKeywords: [] }, audioDirection: { voiceStyle: "", musicGenre: "", musicMood: "", targetBpm: 90, intensityCurve: "", sfxList: [] } },
              production: { beforeRecording: [], duringRecording: [], afterRecording: [] },
              finalAiEditorPrompt: "",
              qualityAssessment: { humanTestPassed: true, specificityScore: 8, durationAccuracy: true, realismVerdict: "" },
            },
          ],
        })
      )
    ).toBe("0:45");
  });
});

describe("P1: Editorial Title Comparison & Creator DNA clear", () => {
  it("compares two titles transparently and flags hype claims without inventing CTR", () => {
    const res = compareTitleEditorial(
      "Python vs Java for college beginners",
      "100% guaranteed placement with Python miracle",
      { topic: "Python vs Java for college beginners", audience: "College beginners" }
    );
    expect(res.criteria.find((c) => c.label === "Promise delivery")?.a).toBe("Strong");
    expect(res.criteria.find((c) => c.label === "Promise delivery")?.b).toBe("Needs work");
    expect(res.whenABetter.length).toBeGreaterThan(10);
    expect(res.whenBBetter.length).toBeGreaterThan(10);
    expect(JSON.stringify(res)).not.toMatch(/% CTR|observed CTR/i);
  });

  it("ignores history older than creatorDna.clearedAt without deleting projects", () => {
    const state = {
      creatorLearning: true,
      creatorDna: { clearedAt: "2026-12-28T12:00:00.000Z" },
      projects: [
        { language: "Hindi", updatedAt: "2026-12-27T00:00:00.000Z", packaging: { selectedTitle: "तवे पर डोसा चिपकता क्यों है?" } },
        { language: "Hindi", updatedAt: "2026-12-27T00:00:00.000Z", packaging: { selectedTitle: "बैटर कितना गाढ़ा रखें?" } },
        { language: "Hindi", updatedAt: "2026-12-27T00:00:00.000Z", packaging: { selectedTitle: "लोहे बनाम नॉन-स्टिक तवा" } },
      ],
    };
    expect(learnFromProjects(state, "Hindi")).toBeUndefined();
    expect(state.projects.length).toBe(3);
  });
});
