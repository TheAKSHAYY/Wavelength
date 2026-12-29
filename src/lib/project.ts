import type { Project, ProjectPackaging, ProjectSnapshot, ProjectType } from "../types";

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

export function hasScriptContent(project: Project): boolean {
  if (project.shorts && project.shorts.length > 0) {
    const s = project.shorts[0];
    if (s.script?.fullVoiceover?.trim() || (s.timeline && s.timeline.length > 0)) return true;
  }
  const lf = project.longFormScript;
  if (!lf) return false;
  return Boolean(
    lf.hook?.trim() ||
      lf.intro?.trim() ||
      lf.cta?.trim() ||
      lf.sections.some((sec) => sec.spokenVoiceover?.trim() || sec.visualCue?.trim())
  );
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
  const hasScriptOrShort = hasScriptContent(project);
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

// ── P1: Bounded reversible version history (never duplicates inline data: images) ─────────
export const MAX_PROJECT_SNAPSHOTS = 8;

function stripInlineMediaFromPackaging(pkg?: ProjectPackaging): ProjectPackaging | undefined {
  if (!pkg) return undefined;
  const renderedImageUrl =
    pkg.renderedImageUrl && pkg.renderedImageUrl.startsWith("data:") ? undefined : pkg.renderedImageUrl;
  const variants = Array.isArray(pkg.variants)
    ? pkg.variants.filter((v) => !v.startsWith("data:"))
    : undefined;
  return {
    ...pkg,
    renderedImageUrl,
    variants: variants && variants.length > 0 ? variants : undefined,
    titles: pkg.titles ? pkg.titles.map((t) => ({ ...t })) : undefined,
    design: pkg.design ? { ...pkg.design } : undefined,
  };
}

export function createProjectSnapshot(
  project: Project,
  reason: ProjectSnapshot["reason"],
  label?: string
): ProjectSnapshot {
  const now = new Date().toISOString();
  const defaultLabel =
    reason === "before-regenerate"
      ? "Before regenerate"
      : reason === "before-restore"
        ? "Before restore"
        : "Saved snapshot";
  return {
    id: `snap_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    label: (label || defaultLabel).trim().slice(0, 60) || defaultLabel,
    createdAt: now,
    reason,
    title: project.title,
    topic: project.topic,
    packaging: stripInlineMediaFromPackaging(project.packaging),
    longFormScript: project.longFormScript
      ? {
          ...project.longFormScript,
          sections: project.longFormScript.sections.map((s) => ({ ...s })),
        }
      : undefined,
    shorts: project.shorts ? structuredClone(project.shorts) : undefined,
  };
}

export function appendSnapshot(
  project: Project,
  snapshot: ProjectSnapshot
): ProjectSnapshot[] {
  return [snapshot, ...(project.snapshots || [])].slice(0, MAX_PROJECT_SNAPSHOTS);
}

/**
 * Restores a snapshot while saving the current version first so restore is reversible.
 */
export function restoreSnapshotIntoProject(
  project: Project,
  snapshot: ProjectSnapshot
): Partial<Project> {
  const backup = createProjectSnapshot(project, "before-restore", "Before restoring " + snapshot.label);
  const snapshots = appendSnapshot(project, backup);
  return {
    title: snapshot.title,
    topic: snapshot.topic,
    packaging: snapshot.packaging ? stripInlineMediaFromPackaging(snapshot.packaging) : project.packaging,
    longFormScript: snapshot.longFormScript
      ? {
          ...snapshot.longFormScript,
          sections: snapshot.longFormScript.sections.map((s) => ({ ...s })),
        }
      : project.longFormScript,
    shorts: snapshot.shorts ? structuredClone(snapshot.shorts) : project.shorts,
    snapshots,
  };
}

// ── P1: Real known duration only (never invent placeholder durations like 12:45) ─────────
export function knownDurationLabel(project: Project | null | undefined): string | null {
  if (!project) return null;
  if (project.contentType === "Short") {
    const raw = project.shorts?.[0]?.script?.durationFormatted?.trim();
    if (raw) return raw;
    const secs = project.shorts?.[0]?.script?.estimatedSeconds;
    if (typeof secs === "number" && secs > 0) {
      const m = Math.floor(secs / 60);
      const s = Math.round(secs % 60);
      return `${m}:${String(s).padStart(2, "0")}`;
    }
    return null;
  }
  const mins = project.longFormScript?.estimatedMinutes;
  if (typeof mins === "number" && Number.isFinite(mins) && mins > 0) {
    const whole = Math.floor(mins);
    const rem = Math.round((mins - whole) * 60);
    return `${whole}:${String(rem === 60 ? 0 : rem).padStart(2, "0")}`;
  }
  return null;
}

// ── P1: Transparent editorial title comparison (NOT CTR or A/B test data) ────────────────
export interface TitleCriterion {
  label: string;
  a: "Strong" | "Fair" | "Needs work";
  b: "Strong" | "Fair" | "Needs work";
  note: string;
}

export interface TitleComparisonResult {
  criteria: TitleCriterion[];
  whenABetter: string;
  whenBBetter: string;
}

function tokenizeWords(text: string): string[] {
  return text
    .toLowerCase()
    .normalize("NFC")
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 2);
}

const HYPE_PATTERN = /(100%\s*guarante|guaranteed|miracle|overnight|जादुई|100%\s*गारंटी|crore\s+in\s+\d)/i;
const CURIOSITY_PATTERN = /(\?|क्यों|कैसे|kaise|kyu|kyon|vs|बनाम|mistake|गलत|truth|सच|before|after)/i;

export function compareTitleEditorial(
  titleA: string,
  titleB: string,
  context: { topic?: string; audience?: string }
): TitleComparisonResult {
  const a = titleA.trim();
  const b = titleB.trim();
  const topicWords = new Set(tokenizeWords(context.topic || ""));
  const audWords = new Set(tokenizeWords(context.audience || ""));

  const overlapRatio = (text: string, ref: Set<string>) => {
    if (ref.size === 0) return null;
    const words = tokenizeWords(text);
    const hits = words.filter((w) => ref.has(w)).length;
    return hits / Math.min(ref.size, 4);
  };

  const clarityTier = (text: string): "Strong" | "Fair" | "Needs work" => {
    const len = text.length;
    if (len >= 18 && len <= 68) return "Strong";
    if (len >= 10 && len <= 88) return "Fair";
    return "Needs work";
  };

  const curiosityTier = (text: string): "Strong" | "Fair" | "Needs work" => {
    if (!text) return "Needs work";
    if (CURIOSITY_PATTERN.test(text)) return "Strong";
    return text.split(/\s+/).length >= 4 ? "Fair" : "Needs work";
  };

  const promiseTier = (text: string): "Strong" | "Fair" | "Needs work" => {
    if (!text) return "Needs work";
    if (HYPE_PATTERN.test(text)) return "Needs work";
    return "Strong";
  };

  const searchTier = (text: string): "Strong" | "Fair" | "Needs work" => {
    const r = overlapRatio(text, topicWords);
    if (r === null) return clarityTier(text);
    if (r >= 0.5) return "Strong";
    if (r > 0) return "Fair";
    return "Needs work";
  };

  const audienceTier = (text: string): "Strong" | "Fair" | "Needs work" => {
    const r = overlapRatio(text, audWords);
    if (r !== null && r > 0) return "Strong";
    if (/beginner|student|college|home|घर|शुरुआत|first|pehli/i.test(text)) return "Strong";
    return text.length >= 16 ? "Fair" : "Needs work";
  };

  const criteria: TitleCriterion[] = [
    {
      label: "Audience fit",
      a: audienceTier(a),
      b: audienceTier(b),
      note: "Checks whether the wording speaks directly to the viewer you described.",
    },
    {
      label: "Search intent",
      a: searchTier(a),
      b: searchTier(b),
      note: "Checks whether core topic words appear clearly for searchers.",
    },
    {
      label: "Clarity & length",
      a: clarityTier(a),
      b: clarityTier(b),
      note: `Length: A is ${a.length} chars · B is ${b.length} chars (18–68 chars reads best before truncation).`,
    },
    {
      label: "Curiosity hook",
      a: curiosityTier(a),
      b: curiosityTier(b),
      note: "Looks for a concrete question, contrast, or problem without clickbait.",
    },
    {
      label: "Promise delivery",
      a: promiseTier(a),
      b: promiseTier(b),
      note: "Flags exaggerated or guaranteed claims the video may not be able to prove.",
    },
  ];

  const aSearch = searchTier(a) === "Strong";
  const bCuriosity = curiosityTier(b) === "Strong";

  return {
    criteria,
    whenABetter: aSearch
      ? "Option A works better when viewers are actively searching your exact topic words."
      : "Option A works better if you want a direct, straightforward promise.",
    whenBBetter: bCuriosity
      ? "Option B works better on browse/suggested feeds where a question or contrast earns attention."
      : "Option B works better when you want a cleaner, shorter headline next to the cover.",
  };
}
