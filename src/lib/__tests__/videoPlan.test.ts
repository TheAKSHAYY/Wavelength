import { describe, it, expect } from "vitest";
import type { Project } from "../../types";
import { planRequest, parseChoices, resumeStage, planError, scriptText } from "../videoPlan";
import { ApiError } from "../client";
import { deriveShotsFromScript } from "../creativeTools";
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
});
