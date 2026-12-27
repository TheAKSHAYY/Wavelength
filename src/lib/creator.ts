import type { Project, User } from "../types";

export const TONE_OPTIONS = [
  { id: "deep-analytical", label: "Deep & Analytical", desc: "Explain the details and the reasoning behind them" },
  { id: "energetic-fast", label: "High-Energy & Engaging", desc: "Fast-paced, hook-driven, visual storytelling" },
  { id: "step-by-step", label: "Step-by-Step Practical", desc: "Hands-on tutorial with zero fluff" },
  { id: "story-driven", label: "Narrative & Case Study", desc: "Problem-first story that unfolds into a solution" },
  { id: "casual-friendly", label: "Casual & Conversational", desc: "Talk to viewers as you would to a friend" },
];

export function toneLabel(tone?: string) {
  const value = tone?.trim();
  return TONE_OPTIONS.find((option) => option.id === value)?.label || value || undefined;
}

type Profile = Pick<User, "target_audience" | "tone"> | null | undefined;
type Settings = Pick<Project, "targetAudience" | "tone" | "preferenceMode">;

// Older projects stored placeholder values even when the creator had no preferences.
export function projectPreferences(user: Profile, project?: Settings | null) {
  const audience = project?.targetAudience?.trim();
  const tone = toneLabel(project?.tone);
  const legacy = !project?.preferenceMode;
  return {
    audience:
      (legacy && /^youtube viewers$/i.test(audience || "") ? undefined : audience) ||
      user?.target_audience?.trim() ||
      undefined,
    tone: (legacy && tone === "Direct & Punchy" ? undefined : tone) || toneLabel(user?.tone),
  };
}

// Only save deliberate differences. Inherited settings then follow future profile edits.
export function projectOverrides(user: Profile, settings: Settings) {
  const result: Settings = { preferenceMode: "overrides" };
  if ("targetAudience" in settings) {
    const audience = settings.targetAudience?.trim();
    result.targetAudience = audience === user?.target_audience?.trim() ? undefined : audience || undefined;
  }
  if ("tone" in settings) {
    const tone = toneLabel(settings.tone);
    result.tone = tone === (toneLabel(user?.tone) || "Direct & Punchy") ? undefined : tone;
  }
  return result;
}

export function migratePreferences(user: Profile, project: Project): Project {
  if (project.preferenceMode) return project;
  const { audience, tone } = projectPreferences(user, project);
  return { ...project, ...projectOverrides(user, { targetAudience: audience, tone }) };
}
