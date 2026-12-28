import type { CreatorDna, ProjectLongForm, WorkflowShotItem } from "../types";

export type QuickActionKind = "rewrite" | "shorten" | "catchy" | "tone";

const FILLER_PHRASES: RegExp[] = [
  /\bin today['’]s video,?\s+(?:we are going to|we['’]ll|i will|i['’]m going to)\s*/gi,
  /\bwithout further ado,?\s*/gi,
  /\blet['’]s jump right in(?:to it)?[.!]?\s*/gi,
  /\blet['’]s dive deep into\s+/gi,
  /\bat the end of the day,?\s*/gi,
  /\bneedless to say,?\s*/gi,
  /\bin order to\b/gi,
  /\bthe fact of the matter is that\s+/gi,
  /\bgame[- ]changer\b/gi,
  /\bbasically,?\s*/gi,
  /\bactually,?\s*/gi,
  /\bliterally,?\s*/gi,
  /\bvery very\b/gi,
  /\bतो चलिए बिना किसी देरी के\s*/gu,
  /\bआज के इस वीडियो में हम\s*/gu,
];

function cleanSpaces(text: string): string {
  return text
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\s+([,.;:?!।])/g, "$1")
    .trim();
}

function splitLongSentence(sentence: string): string {
  const words = sentence.trim().split(/\s+/).filter(Boolean);
  if (words.length <= 28) return sentence.trim();
  const mid = Math.floor(words.length / 2);
  let splitIdx = -1;
  for (let offset = 0; offset <= 6; offset++) {
    for (const candidate of [mid + offset, mid - offset]) {
      const token = words[candidate]?.toLowerCase().replace(/[,.;]/g, "");
      if (candidate > 6 && candidate < words.length - 6 && ["and", "but", "because", "so", "which", "aur", "lekin", "kyunki", "और", "लेकिन", "क्योंकि"].includes(token)) {
        splitIdx = candidate;
        break;
      }
    }
    if (splitIdx > 0) break;
  }
  if (splitIdx < 0) return sentence.trim();
  const first = words.slice(0, splitIdx).join(" ").replace(/[,;]+$/, "");
  const rest = words.slice(splitIdx + 1).join(" ");
  if (!first || !rest) return sentence.trim();
  const capRest = /^[a-z]/.test(rest) ? rest[0].toUpperCase() + rest.slice(1) : rest;
  return `${first}. ${capRest}`;
}

export interface HumanizeResult {
  revised: string;
  removals: string[];
  unchanged: boolean;
}

/**
 * Improves spoken rhythm locally without inventing facts, stories, or claims.
 * Preserves numbers, names, Hindi Devanagari, and Hinglish wording verbatim.
 */
export function humanizeSpokenText(text: string, dna?: CreatorDna): HumanizeResult {
  let out = text;
  const removals: string[] = [];

  for (const rx of FILLER_PHRASES) {
    const matches = out.match(rx);
    if (matches?.length) {
      removals.push(...matches.map((m) => m.trim()).filter(Boolean));
      out = out.replace(rx, (match) => (/in order to/i.test(match) ? "to" : " "));
    }
  }

  // Strip user-specified phrases to avoid (from Creator DNA) without touching surrounding facts.
  const avoidList = (dna?.avoidPhrases || "")
    .split(",")
    .map((p) => p.trim())
    .filter((p) => p.length >= 2);
  for (const phrase of avoidList) {
    const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const rx = new RegExp(escaped, "giu");
    if (rx.test(out)) {
      removals.push(phrase);
      out = out.replace(rx, " ");
    }
  }

  // Break overly long run-on sentences into breathable spoken beats and restore leading capitalization.
  const sentences = out
    .split(/(?<=[.!?।])\s+/)
    .map((s) => splitLongSentence(cleanSpaces(s)))
    .filter(Boolean);
  let revised = cleanSpaces(sentences.join(" "));
  if (removals.length > 0 && /^[a-z]/.test(revised)) {
    revised = revised[0].toUpperCase() + revised.slice(1);
  }
  const uniqueRemovals = Array.from(new Set(removals));
  return {
    revised: revised || text.trim(),
    removals: uniqueRemovals,
    unchanged: revised.trim() === text.trim(),
  };
}

export interface QuickActionResult {
  proposed: string;
  note: string;
}

/**
 * Local deterministic text edit helper (zero AI call, never invents personal stories or facts).
 */
export function applyQuickTextAction(
  selectedText: string,
  action: QuickActionKind,
  dna?: CreatorDna
): QuickActionResult {
  const original = selectedText.trim();
  if (!original) return { proposed: original, note: "Select a line or phrase first." };

  if (action === "shorten") {
    const { revised } = humanizeSpokenText(original, dna);
    const words = revised.split(/\s+/).filter(Boolean);
    const tightened = words
      .filter((w, i) => !(i > 0 && /^(really|just|very|quite|simply|literally)$/i.test(w)))
      .join(" ");
    return {
      proposed: cleanSpaces(tightened),
      note: "Local edit preview (no AI call): trimmed filler words while keeping facts intact.",
    };
  }

  if (action === "catchy") {
    const clean = cleanSpaces(original).replace(/[.]+$/, "");
    const firstSentence = clean.split(/(?<=[.!?।])\s+/)[0] || clean;
    const isQuestion = /[?]$/.test(firstSentence);
    const proposed = isQuestion ? firstSentence : `${firstSentence} — here’s why it matters.`;
    return {
      proposed: proposed.length <= 220 ? proposed : clean,
      note: "Local edit preview (no AI call): sharpened rhythm without adding fake claims or numbers.",
    };
  }

  if (action === "tone") {
    const keepCase = (match: string, lower: string) =>
      match[0] === match[0].toUpperCase() ? lower[0].toUpperCase() + lower.slice(1) : lower;
    const casual = cleanSpaces(
      original
        .replace(/\bdo not\b/gi, (m) => keepCase(m, "don’t"))
        .replace(/\bcannot\b/gi, (m) => keepCase(m, "can’t"))
        .replace(/\bit is\b/gi, (m) => keepCase(m, "it’s"))
        .replace(/\byou will\b/gi, (m) => keepCase(m, "you’ll"))
        .replace(/\bthat is\b/gi, (m) => keepCase(m, "that’s"))
        .replace(/\bwe are\b/gi, (m) => keepCase(m, "we’re"))
    );
    return {
      proposed: casual,
      note: "Local edit preview (no AI call): shifted phrasing to natural spoken contractions.",
    };
  }

  const humanized = humanizeSpokenText(original, dna);
  return {
    proposed: humanized.revised,
    note: "Local edit preview (no AI call): smoothed phrasing while keeping your meaning and language.",
  };
}

export interface ThumbnailFeedbackItem {
  kind: "Measured" | "Suggestion";
  title: string;
  fix: string;
}

export interface ThumbnailFeedbackResult {
  items: ThumbnailFeedbackItem[];
  summary: string;
  privacyNote: string;
}

/**
 * Pure local thumbnail diagnostics (never uploads the creator's photo externally).
 */
export function analyzeThumbnailFeedback(input: {
  title: string;
  headline: string;
  badge: string;
  showHeadline: boolean;
  showBadge: boolean;
  template: "split-left" | "impact-corner" | "top-banner" | "pill-pop";
  theme: "yellow-dark" | "coral-dark" | "teal-dark" | "crimson-white" | "ink-light";
  scrimOpacity: number;
  textSize: number;
  hasDurationBadge: boolean;
}): ThumbnailFeedbackResult {
  const issues: ThumbnailFeedbackItem[] = [];
  const headline = input.showHeadline ? input.headline.trim() : "";
  const badge = input.showBadge ? input.badge.trim() : "";
  const words = headline ? headline.split(/\s+/).filter(Boolean) : [];

  if (headline && (words.length > 4 || headline.length > 32)) {
    issues.push({
      kind: "Measured",
      title: `Cover text is crowded (${words.length} words, ${headline.length} chars)`,
      fix: "Trim headline to 2–4 punchy words so it reads cleanly at 168px phone size.",
    });
  }

  if (headline && input.textSize < 88) {
    issues.push({
      kind: "Measured",
      title: `Small headline size (${input.textSize}px on 1280×720 canvas)`,
      fix: "Raise Text Size to 96px or higher so letters stay legible in suggested feeds.",
    });
  }

  if (headline && input.theme !== "ink-light" && input.scrimOpacity < 0.35) {
    issues.push({
      kind: "Measured",
      title: `Low background darkening (${Math.round(input.scrimOpacity * 100)}% scrim)`,
      fix: "Increase Background Darkening to 45%–70% so light text keeps strong contrast over photos.",
    });
  }

  if (badge && badge.length > 16) {
    issues.push({
      kind: "Measured",
      title: `Badge text is long (${badge.length} chars)`,
      fix: "Keep the eyebrow badge under 12 characters or turn Show Badge off to avoid overlap.",
    });
  }

  if (input.hasDurationBadge && input.template === "impact-corner") {
    issues.push({
      kind: "Suggestion",
      title: "Check bottom-right safe zone",
      fix: "Turn on Safe Zone or try Split Left so the duration badge never crowds your subject.",
    });
  }

  const norm = (s: string) =>
    new Set(
      s
        .toLowerCase()
        .normalize("NFC")
        .replace(/[^\p{L}\p{M}\p{N}\s]/gu, "")
        .split(/\s+/)
        .filter((w) => w.length > 2)
    );
  const hWords = norm(headline);
  const tWords = norm(input.title);
  if (hWords.size >= 3 && tWords.size >= 3) {
    let overlap = 0;
    for (const w of hWords) if (tWords.has(w)) overlap += 1;
    if (overlap / hWords.size >= 0.85) {
      issues.push({
        kind: "Suggestion",
        title: "Cover headline repeats the full title",
        fix: "Use 2–3 words on the cover that tease the visual contrast instead of repeating the title verbatim.",
      });
    }
  }

  const top = issues.slice(0, 3);
  return {
    items: top,
    summary:
      top.length === 0
        ? "Looks balanced across local readability, contrast, crowding, and title pairing checks."
        : `${top.length} concrete fix${top.length === 1 ? "" : "es"} found from local checks.`,
    privacyNote: "Local checks only — your photo is never uploaded to any external image analysis service.",
  };
}

export function deriveShotsFromScript(script: ProjectLongForm | undefined): WorkflowShotItem[] {
  if (!script) return [];
  const shots: WorkflowShotItem[] = [];
  if (script.hook?.trim()) {
    shots.push({
      id: "shot_hook",
      sectionHeading: "Hook",
      framing: "Medium close-up, direct to camera",
      bRoll: "Quick cut showing the problem or result",
      estimatedSeconds: 15,
    });
  }
  script.sections.forEach((sec, i) => {
    const words = sec.spokenVoiceover.trim().split(/\s+/).filter(Boolean).length;
    shots.push({
      id: `shot_${i + 1}`,
      sectionHeading: sec.heading || `Section ${i + 1}`,
      framing: i % 2 === 0 ? "Talking head / tight framing" : "Over-the-shoulder or screen demo",
      bRoll: sec.visualCue || "Supporting B-roll or on-screen example",
      estimatedSeconds: words > 0 ? Math.max(15, Math.round((words / 140) * 60)) : undefined,
    });
  });
  return shots;
}

/**
 * Formats YouTube description chapters ONLY when real positive durations exist.
 */
export function formatChaptersFromKnownTimings(shots: WorkflowShotItem[]): string {
  if (!shots.length || shots.some((s) => typeof s.estimatedSeconds !== "number" || s.estimatedSeconds <= 0)) {
    return "";
  }
  let elapsed = 0;
  return shots
    .map((s) => {
      const m = Math.floor(elapsed / 60);
      const sec = Math.floor(elapsed % 60);
      const stamp = `${m}:${String(sec).padStart(2, "0")}`;
      elapsed += s.estimatedSeconds || 0;
      return `${stamp} ${s.sectionHeading}`;
    })
    .join("\n");
}

export function detectAffectedWorkflowSteps(params: {
  currentTitle: string;
  currentTopic: string;
  lastTitleForDownstream?: string;
  lastTopicForDownstream?: string;
  hasScript: boolean;
  hasDescription: boolean;
  hasShots: boolean;
}): string[] {
  const affected: string[] = [];
  const titleChanged =
    Boolean(params.lastTitleForDownstream) && params.lastTitleForDownstream !== params.currentTitle.trim();
  const topicChanged =
    Boolean(params.lastTopicForDownstream) && params.lastTopicForDownstream !== params.currentTopic.trim();
  if (titleChanged || topicChanged) {
    if (params.hasScript) affected.push("Script");
    if (params.hasShots) affected.push("Shot list");
    if (params.hasDescription) affected.push("Description");
  }
  return affected;
}
