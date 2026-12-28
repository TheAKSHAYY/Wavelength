/** Pure, per-request summary. No raw history or account identifiers leave this function. */
export function titleShape(title: string) {
  if (/\b(vs\.?|versus|ya)\b|बनाम| या /iu.test(title)) return "comparison";
  if (/\?|^(what|why|when|which|can|is|kya|kyun|kaise|how)\b|क्या|कैसे|क्यों/iu.test(title)) return "question";
  if (/^\p{N}+\s/u.test(title)) return "list";
  return "statement";
}

type Shape = ReturnType<typeof titleShape>;
export interface CreatorSignals {
  saved: number;
  preferred?: Shape;
  typicalLength: number;
  experiment?: { shape: Shape; samples: number; otherSamples: number };
}

function median(numbers: number[]) {
  const sorted = [...numbers].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return (sorted[mid] + sorted[sorted.length - 1 - mid]) / 2;
}

export function learnFromProjects(state: Record<string, unknown>, language?: string): CreatorSignals | undefined {
  if (state.creatorLearning === false || !Array.isArray(state.projects)) return;
  const seen = new Set<string>();
  const measured = new Set<string>();
  const lengths: number[] = [];
  const counts = new Map<Shape, number>();
  const results: { shape: Shape; ctr: number }[] = [];
  for (const project of state.projects) {
    if (language && project?.language !== language) continue;
    const title = project?.packaging?.selectedTitle;
    if (typeof title !== "string" || title.length > 100 || !title.trim()) continue;
    const key = title
      .normalize("NFC")
      .toLowerCase()
      .replace(/[^\p{L}\p{M}\p{N}]/gu, "");
    if (!key || measured.has(key)) continue;
    const shape = titleShape(title.trim());
    if (!seen.has(key)) {
      seen.add(key);
      lengths.push(title.trim().length);
      counts.set(shape, (counts.get(shape) ?? 0) + 1);
    }
    const result = project.firstWeek;
    if (
      result?.title === title &&
      result.language === project.language &&
      Number.isSafeInteger(result.impressions) &&
      result.impressions >= 500 &&
      Number.isFinite(result.ctr) &&
      result.ctr >= 0 &&
      result.ctr <= 100
    ) {
      measured.add(key);
      results.push({ shape, ctr: result.ctr });
    }
  }
  const saved = lengths.length;
  if (saved < 3) return;
  const preferred = [...counts].find(([, n]) => n > saved / 2)?.[0];
  const signals: CreatorSignals = { saved, preferred, typicalLength: Math.round(median(lengths)) };
  // Compare typical videos, so one upload with a huge audience cannot dominate.
  let bestGap = 0.5;
  for (const shape of counts.keys()) {
    const group = results.filter((r) => r.shape === shape).map((r) => r.ctr);
    const rest = results.filter((r) => r.shape !== shape).map((r) => r.ctr);
    if (group.length < 3 || rest.length < 3) continue;
    const gap = median(group) - median(rest);
    if (gap > bestGap) {
      signals.experiment = { shape, samples: group.length, otherSamples: rest.length };
      bestGap = gap;
    }
  }
  return signals;
}

const words = (text: string) =>
  text
    .toLowerCase()
    .normalize("NFC")
    .match(/[\p{L}\p{M}\p{N}]+/gu) || [];
const numbers = (text: string) =>
  text
    .normalize("NFKC")
    .match(
      /[₹$€]?\s*\p{N}+(?:[.,]\p{N}+)*(?:\s*(?:%|[x×]|k\b|m\b|crore|lakh|days?|hours?|minutes?|din\b|दिन|मिनट|घंटे))?/giu
    )
    ?.map((n) => n.replace(/\s/g, "").toLowerCase()) ?? [];

export function credibleTitle(title: string, topic: string) {
  if (/guarantee[d]?|pakka viral|गारंटी|click here|you won['’]?t believe|gone wrong|shocking truth|!!/iu.test(title))
    return false;
  const facts = new Set(numbers(topic));
  if (numbers(title).some((n) => !facts.has(n))) return false;
  const personal = /\b(?:i|we|my|maine|mera|meri|humne)\b|मैंने|मेरी|मेरा/iu;
  if (personal.test(title) && !personal.test(topic)) return false;
  return true;
}

export function titleFit(title: string, topic: string, signals?: CreatorSignals) {
  const tokens = new Set(words(topic).filter((w) => w.length > 2 && !/^(the|for|how|with|and|kya|hai|kaise)$/.test(w)));
  const match = words(title).findIndex((w) => tokens.has(w));
  let fit = 60 + (match < 0 ? 0 : match < 5 ? 16 : 8);
  if (title.length >= 18 && title.length <= 70) fit += 10;
  if (signals) {
    if (Math.abs(title.length - signals.typicalLength) <= 12) fit += 3;
    const shape = titleShape(title);
    if (shape === signals.preferred) fit += 3;
    if (shape === signals.experiment?.shape) fit += 6;
  }
  return fit;
}
