import { describe, it, expect } from "vitest";
import type { Project } from "../../types";
import { planRequest, parseChoices, resumeStage, planError, scriptText, formatScriptMarkdown } from "../videoPlan";
import { ApiError } from "../client";
import { deriveShotsFromScript } from "../creativeTools";
import { calculateProjectProgress, hasScriptContent } from "../project";
const project: Project = {
  id: "one",
  createdAt: "",
  updatedAt: "",
  title: "First language",
  topic: "Choosing a language",
  language: "Hinglish",
  status: "Draft",
  contentType: "Full Video",
  progressPercent: 0,
};
describe("guided video plan", () => {
  it("resumes each project independently and handles legacy data", () => {
    expect(resumeStage(project)).toBe("discover");
    expect(resumeStage({ ...project, workflow: { stage: "package", descriptionDraft: "old" } })).toBe("package");
    expect(resumeStage({ ...project, packaging: { selectedTitle: "Test" } })).toBe("write");
  });
  it("passes intended context only to the next prompt", () => {
    const p = {
      ...project,
      research: { topic: project.topic, angle: "demo" },
      workflow: { takeaway: "learn", descriptionLinks: "private" },
      packaging: { selectedTitle: "Python ya Java?" },
    };
    const req = planRequest(p, "write");
    expect(JSON.parse(req.prompt)).toMatchObject({ title: "Python ya Java?", takeaway: "learn", angle: "demo" });
    expect(req.language).toBe("Hinglish");
    expect(req.prompt).not.toContain("private");
  });
  it("keeps rejected directions bounded and local to this request", () => {
    const rejected = ["old", "one", "two", "three", "four"];
    expect(JSON.parse(planRequest(project, "discover", rejected).prompt).avoidRepeating).toEqual(rejected.slice(1));
    expect(planRequest(project, "discover").prompt).not.toContain("avoidRepeating");
  });
  it("converts verified lines into shots and description context", () => {
    const raw = JSON.stringify({
      hook: "Hey",
      sections: [{ heading: "Example", line: "Show it", visual: "Phone" }],
      cta: "Try it",
    });
    const [choice] = parseChoices("write", raw, "Demo");
    const p = { ...project, longFormScript: choice.script };
    expect(deriveShotsFromScript(p.longFormScript)[1].bRoll).toBe("Phone");
    expect(scriptText(p)).toContain("Try it");
    expect(planRequest(p, "publish").prompt).toContain("Show it");
  });
  it("rejects a partial script, removes duplicate options and hides provider details", () => {
    expect(() => parseChoices("write", '{"hook":"no sections"}', "")).toThrow();
    expect(
      parseChoices("package", JSON.stringify({ options: Array(3).fill({ text: "Test", detail: "cover" }) }), "")
    ).toHaveLength(1);
    expect(planError(new ApiError("secret", 408))).not.toContain("secret");
  });

  it("does not let an empty long-form draft mask a valid Short or inflate progress", () => {
    const withEmptyDraftAndShort: Project = {
      ...project,
      topic: "Phone se Bareilly ko cinematic kaise dikhaun?",
      longFormScript: { title: "Empty", hook: "", intro: "", sections: [], cta: "", estimatedMinutes: 1 },
      shorts: [
        {
          topic: "Phone se Bareilly ko cinematic kaise dikhaun?",
          platform: "YouTube Shorts",
          strategy: {
            contentAngle: "Street lamp lighting",
            whyThisAngleWorks: "Uses everyday phone camera",
            targetAudience: "Complete beginners",
            goal: "Teach framing",
            tone: "Casual",
            creatorMode: "Tutorial",
            estimatedWords: 13,
            pacing: "Natural",
          },
          script: {
            fullVoiceover: "Raat ke Bareilly mein street lights ke neeche slow pan shot try karo.",
            wordCount: 13,
            estimatedSeconds: 30,
            durationFormatted: "0:30",
          },
          hooks: { options: [], selectedHookId: "", selectedHookText: "", selectionRationale: "" },
          timeline: [
            {
              sceneNumber: 1,
              timeRange: "0-5s",
              voiceover: "Night street light pan",
              visual: "Wide road",
              shotType: "Wide",
              productionMethod: "SHOOT YOURSELF",
              editingNote: "",
              sfx: "",
              musicCue: "",
            },
          ],
          finalAiEditorPrompt: "",
          qualityCheck: {
            humanTestPassed: true,
            estimatedSpokenSeconds: 30,
            warnings: [],
          },
        } as unknown as NonNullable<Project["shorts"]>[number],
      ],
    };
    expect(scriptText(withEmptyDraftAndShort)).toContain("Bareilly");
    expect(formatScriptMarkdown(withEmptyDraftAndShort)).toContain("### Short script");
    expect(hasScriptContent(withEmptyDraftAndShort)).toBe(true);
    const emptyOnly: Project = {
      ...project,
      topic: "Phone se Bareilly ko cinematic kaise dikhaun?",
      longFormScript: { title: "Empty", hook: "", intro: "", sections: [], cta: "", estimatedMinutes: 1 },
    };
    expect(hasScriptContent(emptyOnly)).toBe(false);
    expect(calculateProjectProgress(emptyOnly).percent).toBe(25);
  });

  it("exports labeled Hook, Intro, Scene headings, and Closing line in Markdown", () => {
    const md = formatScriptMarkdown({
      ...project,
      longFormScript: {
        title: "Bareilly cinematic guide",
        hook: "Phone se Bareilly alag kaise dikhe?",
        intro: "Teen simple lighting tips dekhte hain.",
        sections: [{ id: "s1", heading: "Street light framing", goal: "", spokenVoiceover: "Lamp ko side mein rakho.", visualCue: "Side angle pan" }],
        cta: "Aapka favourite spot comment mein likho.",
        estimatedMinutes: 3,
      },
    });
    expect(md).toContain("### Hook\nPhone se Bareilly alag kaise dikhe?");
    expect(md).toContain("### Intro\nTeen simple lighting tips dekhte hain.");
    expect(md).toContain("### Street light framing\nLamp ko side mein rakho.");
    expect(md).toContain("_Visual cue:_ Side angle pan");
    expect(md).toContain("### Closing line\nAapka favourite spot comment mein likho.");
  });

  it("forwards targetMinutes and targetWords in write-stage planRequest", () => {
    const req = planRequest(
      { ...project, workflow: { targetMinutes: 15 } },
      "write"
    );
    const parsed = JSON.parse(req.prompt);
    expect(parsed.targetMinutes).toBe(15);
    expect(parsed.targetWords).toBe(2100);
  });
});
