import type { Project, ProjectType } from "../types";

export const CANONICAL_LABELS = {
  research: "Concept & Angles",
  packaging: "Title & Thumbnail",
  shorts: "Shorts Studio",
  script: "Script Studio",
  projects: "Projects",
} as const;

const PLACEHOLDER_TOPICS = new Set([
  "",
  "new video",
  "new short",
  "new short video",
  "new vertical short",
  "new full video",
  "new thumbnail",
  "new thumbnail concept",
  "new project",
  "untitled",
  "untitled video",
  "untitled short",
  "untitled project",
  "draft",
  "test",
  "topic",
  "your topic",
]);

/** Returns true when a project/input topic is empty or a generic placeholder string. */
export function isPlaceholderTopic(text: string | undefined | null): boolean {
  const norm = (text || "")
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, "")
    .replace(/\s+/g, " ");
  return norm.length < 3 || !/[\p{L}\p{N}]/u.test(norm) || PLACEHOLDER_TOPICS.has(norm);
}

export interface ProgressStep {
  id: "topic" | "packaging" | "script" | "ready";
  label: string;
  done: boolean;
}

export interface ProjectProgress {
  percent: number;
  completed: number;
  total: number;
  steps: ProgressStep[];
  summary: string;
}

/**
 * Deterministic 4-step progress calculation (25% per real milestone).
 * Eliminates arbitrary hardcoded percentages across pages.
 */
export function calculateProjectProgress(project: Project): ProjectProgress {
  const hasRealTopic = !isPlaceholderTopic(project.topic);
  const hasPackaging = Boolean(
    project.packaging?.selectedTitle ||
      project.packaging?.recommendedTitle ||
      project.packaging?.visualBlueprint
  );
  const hasScriptOrShort = Boolean(
    (project.shorts && project.shorts.length > 0) || project.longFormScript
  );
  const isReady = project.status === "Ready to Record" || project.status === "Published";

  const steps: ProgressStep[] = [
    { id: "topic", label: "Real Topic", done: hasRealTopic },
    { id: "packaging", label: CANONICAL_LABELS.packaging, done: hasPackaging },
    {
      id: "script",
      label: project.contentType === "Short" ? "Short Blueprint" : "Long-Form Script",
      done: hasScriptOrShort,
    },
    { id: "ready", label: "Ready / Published", done: isReady },
  ];

  const completed = steps.filter((s) => s.done).length;
  const total = steps.length;
  const percent = Math.round((completed / total) * 100);
  const missing = steps.filter((s) => !s.done).map((s) => s.label);
  const summary =
    completed === total
      ? "All 4 milestones complete"
      : `${completed}/${total} milestones done · Missing: ${missing.join(", ")}`;

  return { percent, completed, total, steps, summary };
}

export type StartStep = "research" | "packaging" | "script" | "shorts";

export function defaultStartStepForType(contentType: ProjectType): StartStep {
  if (contentType === "Short") return "shorts";
  if (contentType === "Thumbnail") return "packaging";
  return "packaging";
}

export function pathForStartStep(step: StartStep): string {
  switch (step) {
    case "research":
      return "/research";
    case "packaging":
      return "/packaging";
    case "shorts":
      return "/shorts";
    case "script":
      return "/script";
  }
}

export function nextRouteForProject(project: Project): string {
  if (project.contentType === "Short") return "/shorts";
  if (project.contentType === "Thumbnail") return "/packaging";
  if (project.packaging?.selectedTitle || project.packaging?.recommendedTitle || project.packaging?.visualBlueprint) {
    return "/script";
  }
  return "/packaging";
}
