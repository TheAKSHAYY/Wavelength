import type { CompetitorSample, Project, VideoStat } from "../types";

export interface ContentGapCandidate {
  id: string;
  topic: string;
  viewerQuestion: string;
  distinctAngle: string;
  evidence: string;
  confidence: "Hypothesis" | "Observed pattern";
  sampleCount: number;
  matchingLibraryCount: number;
  sources: Array<{ channel: string; url?: string; date: string }>;
}

function normTokens(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .normalize("NFC")
      .replace(/[^\p{L}\p{M}\p{N}\s]/gu, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !/^(the|and|for|with|from|how|why|what|your|you|mein|par|aur|kya|kaise)$/.test(w))
  );
}

function overlaps(a: string, b: string): boolean {
  const sa = normTokens(a);
  const sb = normTokens(b);
  if (sa.size === 0 || sb.size === 0) return false;
  let shared = 0;
  for (const t of sa) if (sb.has(t)) shared += 1;
  return shared >= 2 || (sa.size <= 2 && shared >= 1 && sb.size <= 4);
}

/**
 * Compares creator-supplied / authorized public samples against the creator's own library.
 * Never copies titles or artwork; labels small samples honestly as hypotheses.
 */
export function findContentGaps(
  samples: CompetitorSample[],
  projects: Project[]
): ContentGapCandidate[] {
  if (!samples.length) return [];

  const buckets: Array<{
    topic: string;
    items: CompetitorSample[];
  }> = [];

  for (const sample of samples) {
    const existing = buckets.find((b) => overlaps(b.topic, sample.topic));
    if (existing) existing.items.push(sample);
    else buckets.push({ topic: sample.topic.trim(), items: [sample] });
  }

  return buckets
    .map((bucket, idx) => {
      const matchingLibraryCount = projects.filter((p) =>
        overlaps(bucket.topic, `${p.topic} ${p.title}`)
      ).length;
      const question =
        bucket.items.find((i) => i.recurringQuestion.trim())?.recurringQuestion.trim() ||
        `What practical question about "${bucket.topic}" still isn’t answered clearly?`;
      const formats = Array.from(new Set(bucket.items.map((i) => i.format))).join(" / ");
      const confidence: ContentGapCandidate["confidence"] =
        bucket.items.length >= 3 ? "Observed pattern" : "Hypothesis";
      const missingFormat =
        formats === "Full Video" ? "Short (9:16)" : formats === "Short" ? "Full Video (16:9)" : "practical step-by-step walkthrough";

      return {
        id: `gap_${idx}_${bucket.topic.slice(0, 12).replace(/\s+/g, "_")}`,
        topic: bucket.topic,
        viewerQuestion: question,
        distinctAngle:
          matchingLibraryCount === 0
            ? `Cover this in your own voice as a ${missingFormat} answering: ${question}`
            : `Revisit as a ${missingFormat} focused on one angle not yet in your ${matchingLibraryCount} existing project(s).`,
        evidence: `Seen in ${bucket.items.length} of ${samples.length} sampled example(s) (${formats}) · ${matchingLibraryCount} matching project(s) in your library.`,
        confidence,
        sampleCount: bucket.items.length,
        matchingLibraryCount,
        sources: bucket.items.map((i) => ({
          channel: i.channel,
          url: i.url,
          date: i.observedDate,
        })),
      };
    })
    .sort((a, b) => a.matchingLibraryCount - b.matchingLibraryCount || b.sampleCount - a.sampleCount);
}

export interface FormatCtrSummary {
  format: "Full Video" | "Short" | "Thumbnail";
  sampleSize: number;
  medianCtr: number | null;
  medianImpressions: number | null;
}

export interface AnalyticsEvidenceSummary {
  publicUploadCount: number | null;
  publicTotalViews: number | null;
  publicAvgViews: number | null;
  ctrByFormat: FormatCtrSummary[];
  watchTimeMinutes: null;
  retentionPercent: null;
  sampleCaveats: string[];
  experiment: {
    hypothesis: string;
    metric: string;
    reviewDate: string;
    caveat: string;
  };
}

function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return Number(((sorted[mid] + sorted[sorted.length - 1 - mid]) / 2).toFixed(2));
}

/**
 * Separates public views, manually entered first-week CTR (grouped by format),
 * and unavailable OAuth-only metrics. Missing data is ALWAYS null (never 0).
 */
export function buildAnalyticsEvidence(
  projects: Project[],
  publicStats: VideoStat[] | null,
  today = new Date()
): AnalyticsEvidenceSummary {
  const hasPublic = Array.isArray(publicStats) && publicStats.length > 0;
  const totalViews = hasPublic ? publicStats.reduce((s, v) => s + v.views, 0) : null;
  const avgViews = hasPublic && totalViews !== null ? Math.round(totalViews / publicStats.length) : null;

  const formats: Array<"Full Video" | "Short" | "Thumbnail"> = ["Full Video", "Short", "Thumbnail"];
  const ctrByFormat: FormatCtrSummary[] = formats.map((fmt) => {
    const entries = projects
      .filter(
        (p) =>
          p.contentType === fmt &&
          p.firstWeek &&
          p.firstWeek.title === p.packaging?.selectedTitle &&
          Number.isFinite(p.firstWeek.ctr) &&
          Number.isFinite(p.firstWeek.impressions) &&
          p.firstWeek.impressions > 0
      )
      .map((p) => p.firstWeek!);
    return {
      format: fmt,
      sampleSize: entries.length,
      medianCtr: median(entries.map((e) => e.ctr)),
      medianImpressions: median(entries.map((e) => e.impressions)),
    };
  });

  const totalCtrSamples = ctrByFormat.reduce((s, f) => s + f.sampleSize, 0);
  const caveats: string[] = [];
  if (!hasPublic) caveats.push("Public YouTube view stats are unavailable (not connected or no uploads). Missing values are shown as “—”, never zero.");
  if (totalCtrSamples < 6) caveats.push(`Insufficient first-week CTR sample (n=${totalCtrSamples}). Treat comparisons as directional observations only until you have 3+ uploads per style with 500+ impressions.`);
  caveats.push("Watch time and average view duration/retention require authorized YouTube Analytics access and are not estimated from views.");
  caveats.push("Public lifetime views cannot be compared directly with 7-day CTR windows or mixed across Shorts vs Full Videos.");

  const review = new Date(today.getTime() + 14 * 86_400_000);
  const reviewDate = review.toISOString().slice(0, 10);
  const richestFormat = [...ctrByFormat].sort((a, b) => b.sampleSize - a.sampleSize)[0];

  return {
    publicUploadCount: hasPublic ? publicStats.length : null,
    publicTotalViews: totalViews,
    publicAvgViews: avgViews,
    ctrByFormat,
    watchTimeMinutes: null,
    retentionPercent: null,
    sampleCaveats: caveats,
    experiment:
      richestFormat && richestFormat.sampleSize >= 3
        ? {
            hypothesis: `On your next 2 ${richestFormat.format} uploads, test one clear question-based title vs a direct statement on the same topic type.`,
            metric: "First-7-day impressions CTR (%) from YouTube Studio (500+ impressions per upload)",
            reviewDate,
            caveat: "Correlation in past uploads does not prove causation — topic demand and publish timing also affect results.",
          }
        : {
            hypothesis: "Record first-7-day impressions and CTR for your next 3 comparable uploads in Creator DNA before changing title strategy.",
            metric: "First-7-day impressions CTR (%) within the same format (Full Video or Short)",
            reviewDate,
            caveat: "Too few samples to recommend a winning style yet. Correlation never proves causation.",
          },
  };
}
