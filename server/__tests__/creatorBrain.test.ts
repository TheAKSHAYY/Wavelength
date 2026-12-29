import { describe, it, expect, vi } from "vitest";
import { learnFromProjects, credibleTitle, titleShape, titleFit } from "../services/creatorBrain.js";
import { creatorDefaults, forProject, languageDirection, tailorPrompt, voiceRulesFromState } from "../services/creatorPreferences.js";
import { parseTitleResponse, runTitleIntelligencePipeline } from "../services/titleIntelligence.js";

const complete = vi.hoisted(() => vi.fn());
vi.mock("../services/aiProvider.js", () => ({ generateAICompletion: complete }));
vi.mock("../config.js", () => ({ config: { youtubeApiKey: "" } }));

function project(title: string, ctr: number, impressions = 1000, language = "Hinglish") {
  return { language, packaging: { selectedTitle: title }, firstWeek: { title, ctr, impressions, language } };
}
const projects = [
  project("Phone se shoot kaise karein?", 7),
  project("Raat mein focus kaise karein?", 6),
  project("Light kahan rakhein?", 8),
  project("Camera settings samjho", 4),
  project("Editing phone par", 3),
  project("Mobile video tips", 99),
];

describe("Creator Brain", () => {
  it("learns only from distinct, matching saved selections and respects opt-out", () => {
    expect(learnFromProjects({ projects, creatorLearning: false })).toBeUndefined();
    expect(learnFromProjects({ projects }, "Hindi")).toBeUndefined();
    expect(learnFromProjects({ projects: [null, {}, projects[0], projects[0], projects[1]] })).toBeUndefined();
    expect(learnFromProjects({ projects: projects.slice(0, 3) })).toMatchObject({ preferred: "question", saved: 3 });
    expect(learnFromProjects({ projects: [] })).toBeUndefined();
  });
  it("compares medians and excludes views, low samples, invalid and stale data", () => {
    expect(learnFromProjects({ projects })?.experiment).toEqual({ shape: "question", samples: 3, otherSamples: 3 });
    for (const bad of [
      project("Other title", 2, 499),
      project("Other title", 101),
      { ...projects[5], firstWeek: projects[0].firstWeek },
      { ...projects[5], views: 1e6, firstWeek: null },
    ]) {
      expect(learnFromProjects({ projects: [...projects.slice(0, 5), bad] })?.experiment).toBeUndefined();
    }
  });
  it("rejects invented facts and applies Hindi and Hinglish patterns", () => {
    for (const title of ["99% growth", "₹500 setup", "I tried this", "मैंने सीखा", "गारंटी", "10x reach"])
      expect(credibleTitle(title, "5% growth")).toBe(false);
    expect(credibleTitle("5% growth", "5% growth")).toBe(true);
    expect(titleShape("फोन या कैमरा?")).toBe("comparison");
    expect(titleShape("Python ya Java?")).toBe("comparison");
    expect(titleShape("वीडियो कैसे बनाएं")).toBe("question");
    expect(titleFit("Python kaise seekhein?", "Python", learnFromProjects({ projects }))).toBeGreaterThan(
      titleFit("Python kaise seekhein?", "Python")
    );
  });
  it("ranks a grounded experiment above model guesses without disclosing saved titles", async () => {
    complete.mockResolvedValueOnce({
      text: JSON.stringify({
        titles: [
          { title: "Python seekhne ka pehla step", score: 99 },
          { title: "Python 7 din mein seekho" },
          { title: "Python kaise shuru karein?", score: 0 },
          { title: "Python kaise shuru karein" },
          { title: "Python se guaranteed job" },
        ],
      }),
    });
    const response = await runTitleIntelligencePipeline("Python seekhna", {
      language: "Hinglish",
      signals: learnFromProjects({ projects }),
    });
    expect(response.titles.map((t) => t.title)).toEqual(["Python kaise shuru karein?", "Python seekhne ka pehla step"]);
    expect(response.titles[0]).not.toHaveProperty("ctrPotential");
    const prompt = complete.mock.calls[0][0].prompt;
    expect(prompt).toContain("savedTitlePatterns");
    expect(prompt).not.toContain("Camera settings");
  });
});

it("keeps complete titles if the model cuts off and ignores the broken draft", async () => {
  const first = { title: 'Camera settings for "sunset"', whyItWorks: "Keep {braces} inside text." };
  const partial = '{"titles":[' + JSON.stringify(first) + ',{"title":"Camera setup in 30';
  expect(parseTitleResponse(partial)).toEqual({ titles: [first] });
  expect(() => parseTitleResponse('{"titles":[{"title":"Incomplete')).toThrow();
  complete.mockResolvedValueOnce({ text: '{"titles":[{"title":"Camera 100% guaranteed"},{"title":"Camera settings for sunset"},{"title":"Cam' });
  const result = await runTitleIntelligencePipeline("Camera settings");
  expect(result.titles.map(t => t.title)).toEqual(["Camera settings for sunset"]);
});

it("keeps two creator profiles distinct on the same topic without leaking IDs, emails, or cleared history", () => {
  const topic = "Phone se Bareilly ko cinematic kaise dikhaun?";
  const profileA = {
    id: "user-secret-a",
    email: "alice@example.test",
    niche: "Mobile filmmaking",
    target_audience: "Complete beginners",
    tone: "casual-friendly",
    upload_goal: "Weekly",
    creator_brief: "Use everyday street spots.",
  };
  const profileB = {
    id: "user-secret-b",
    email: "bob@example.test",
    niche: "Travel vlogs",
    target_audience: "Weekend travellers",
    tone: "story-driven",
    upload_goal: "Monthly",
    creator_brief: "Focus on sunset silhouettes.",
  };
  const clearedState = {
    creatorLearning: true,
    creatorDna: { preferredVocab: "real talk", avoidPhrases: "guaranteed, viral hack", clearedAt: "2026-12-28T00:00:00.000Z" },
    projects: [
      { ...projects[0], updatedAt: "2026-12-20T00:00:00.000Z" },
      { ...projects[1], updatedAt: "2026-12-20T00:00:00.000Z" },
      { ...projects[2], updatedAt: "2026-12-20T00:00:00.000Z" },
    ],
  };
  expect(learnFromProjects(clearedState, "Hinglish")).toBeUndefined();
  expect(voiceRulesFromState({ ...clearedState, creatorLearning: false })).toBeUndefined();

  const prefsA = forProject(
    { ...creatorDefaults(profileA), voiceRules: voiceRulesFromState(clearedState) },
    { language: "Hinglish", audience: "College beginners" }
  );
  const prefsB = forProject(creatorDefaults(profileB), { language: "Hindi" });
  const promptA = tailorPrompt(topic, prefsA, "titles");
  const promptB = tailorPrompt(topic, prefsB, "titles");

  expect(promptA).toContain("College beginners");
  expect(promptA).toContain("real talk");
  expect(promptA).toContain("guaranteed, viral hack");
  expect(promptA).not.toContain("alice@example.test");
  expect(promptA).not.toContain("user-secret-a");
  expect(promptA).not.toContain("Phone se shoot");
  expect(promptB).toContain("Weekend travellers");
  expect(promptB).toContain("Narrative & Case Study");
  expect(promptB).not.toContain("real talk");
  expect(promptB).not.toContain("bob@example.test");
  expect(promptB).not.toContain("user-secret-b");

  expect(languageDirection("English")).toContain("English");
  expect(languageDirection("Hindi")).toContain("Devanagari");
  expect(languageDirection("Hinglish")).toContain("Roman letters");
});
