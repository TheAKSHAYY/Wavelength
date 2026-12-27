import type { ShortsDuration, ShortsScene } from "./shortsIntelligence.js";
import { sanitizeWordCount } from "./jsonUtils.js";
import { validateTimeline } from "./shortsValidation.js";

export interface QualityIssue {
  type:
    | "TOPIC_DRIFT"
    | "REPETITION"
    | "CLICHE"
    | "TIMELINE_ERROR"
    | "PACING_ERROR"
    | "EMPTY_CONTENT"
    | "LANGUAGE_MISMATCH";
  severity: "HIGH" | "MEDIUM" | "LOW";
  message: string;
}

export interface ShortsQualityScorecard {
  topicRelevance: number; // /10
  hookRelevance: number; // /10
  productionQuality: number; // /10
  visualRelevance: number; // /10
  languageQuality: number; // /10
  timelineAccuracy: number; // /10
  overallScore: number; // /100
}

export interface DetailedShortsQualityAssessment {
  humanTestPassed: boolean;
  specificityScore: number;
  durationAccuracy: boolean;
  realismVerdict: string;
  detectedCliches?: string[];
  speechPaceWps: number;
  issues: QualityIssue[];
  scorecard: ShortsQualityScorecard;
}

export const BANNED_CLICHES: Array<{ pattern: RegExp; phrase: string }> = [
  { pattern: /\bin today's (fast-paced )?world\b/i, phrase: "in today's world" },
  { pattern: /\bunlock(ing)? (your|the) potential\b/i, phrase: "unlock your potential" },
  { pattern: /\bgame[- ]changer\b/i, phrase: "game changer" },
  { pattern: /\bdelve(s|d)? into\b/i, phrase: "delve into" },
  { pattern: /\ba testament to\b/i, phrase: "a testament to" },
  { pattern: /\bvital role\b/i, phrase: "vital role" },
  { pattern: /\bever[- ]evolving\b/i, phrase: "ever-evolving" },
  { pattern: /\blevel up your\b/i, phrase: "level up your" },
  { pattern: /\bwithout further ado\b/i, phrase: "without further ado" },
  { pattern: /\brevolutionize\b/i, phrase: "revolutionize" },
  { pattern: /\bharness the power of\b/i, phrase: "harness the power of" },
];

export function extractTopicKeywords(topic: string): string[] {
  const stopWords = new Set([
    "how", "to", "the", "a", "an", "in", "on", "of", "for", "and", "is", "are",
    "why", "what", "with", "from", "at", "by", "this", "that", "it", "do", "does",
    "video", "short", "shorts", "guide", "tips", "tricks", "2025", "2026",
  ]);
  return topic
    .toLowerCase()
    .replace(/[^\w\s\u0900-\u097F]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2 && !stopWords.has(w));
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function containsWholeToken(text: string, token: string): boolean {
  // Use Unicode-safe check for Devanagari words where \b does not match.
  if (/[\u0900-\u097F]/.test(token)) {
    return text.includes(token);
  }
  return new RegExp(`\\b${escapeRegex(token)}`, "i").test(text);
}

export function evaluateShortsQuality(
  voiceover: string,
  _targetWords: number,
  targetSeconds: number,
  options?: {
    topic?: string;
    keyPoints?: string[];
    scenes?: ShortsScene[];
    language?: "English" | "Hindi" | "Hinglish";
    duration?: ShortsDuration;
  }
): DetailedShortsQualityAssessment {
  const text = (voiceover || "").trim();
  const wordCount = sanitizeWordCount(text);
  const wps = Number((wordCount / (targetSeconds || 45)).toFixed(2));
  const issues: QualityIssue[] = [];

  let topicRelevanceScore = 10;
  let hookRelevanceScore = 10;
  let productionQualityScore = 10;
  let visualRelevanceScore = 10;
  let languageQualityScore = 10;
  let timelineAccuracyScore = 10;

  // 1. Cliché check
  const detectedCliches: string[] = [];
  for (const { pattern, phrase } of BANNED_CLICHES) {
    if (pattern.test(text)) {
      detectedCliches.push(phrase);
      issues.push({
        type: "CLICHE",
        severity: "MEDIUM",
        message: `Detected generic AI cliché: "${phrase}".`,
      });
      languageQualityScore -= 1.5;
    }
  }

  // 2. Empty/short script check
  if (!text || wordCount < 5) {
    issues.push({
      type: "EMPTY_CONTENT",
      severity: "HIGH",
      message: "Voiceover script is empty or too short.",
    });
    productionQualityScore = 1;
    hookRelevanceScore = 1;
    topicRelevanceScore = 1;
  }

  // 3. Speech pace calibration
  const durationAccuracy = wordCount >= 5 && wps >= 2.0 && wps <= 3.2;
  if (!durationAccuracy && wordCount >= 5) {
    const severe = wps < 1.6 || wps > 3.5;
    issues.push({
      type: "PACING_ERROR",
      severity: severe ? "HIGH" : "LOW",
      message: `Speech pace is ${wps > 3.2 ? "too fast" : "too slow"} (${wps} words/sec). Target ~2.5-2.8 WPS.`,
    });
    timelineAccuracyScore -= severe ? 2.5 : 1;
  }

  // 4. Topic relevance + Hook relevance (actually scored!)
  const topicKeywords = options?.topic ? extractTopicKeywords(options.topic) : [];
  if (topicKeywords.length > 0 && wordCount >= 5) {
    const matched = topicKeywords.filter((kw) => containsWholeToken(text, kw));
    const matchRatio = matched.length / topicKeywords.length;
    if (matchRatio < 0.3 && topicKeywords.length >= 2) {
      issues.push({
        type: "TOPIC_DRIFT",
        severity: "HIGH",
        message: `Script lacks core topic keywords (${topicKeywords.slice(0, 3).join(", ")}).`,
      });
      topicRelevanceScore = Math.max(2, Number((matchRatio * 10).toFixed(1)));
    } else {
      topicRelevanceScore = Math.min(10, Math.max(6.5, Number((matchRatio * 10 + 2).toFixed(1))));
    }

    const hookText =
      options?.scenes?.[0]?.voiceover?.trim() ||
      text.split(/[.!?।]\s*/)[0] ||
      "";
    const hookWords = sanitizeWordCount(hookText);
    const hookMatches = topicKeywords.filter((kw) => containsWholeToken(hookText, kw));
    if (hookWords < 4) {
      hookRelevanceScore = 4;
    } else if (hookMatches.length === 0) {
      hookRelevanceScore = 4;
    } else {
      const hookRatio = hookMatches.length / topicKeywords.length;
      // Anchor bonus avoids forcing keyword stuffing into a short 3s hook.
      hookRelevanceScore = Math.min(
        10,
        Number((7 + hookRatio * 3).toFixed(1))
      );
      if (hookWords > 24) hookRelevanceScore = Math.max(3, hookRelevanceScore - 1.5);
    }
  }

  // 5. Repetition check
  if (options?.scenes && options.scenes.length > 1) {
    const seen = new Set<string>();
    for (let i = 0; i < options.scenes.length; i++) {
      const sceneVoice = (options.scenes[i].voiceover || "").trim().toLowerCase();
      if (sceneVoice.length > 20) {
        if (seen.has(sceneVoice)) {
          issues.push({
            type: "REPETITION",
            severity: "MEDIUM",
            message: `Scene ${i + 1} repeats identical voiceover text from an earlier scene.`,
          });
          productionQualityScore -= 1.5;
        }
        seen.add(sceneVoice);
      }
    }
  }

  // 6. Visual completeness check
  if (options?.scenes && options.scenes.length > 0) {
    let missingVisuals = 0;
    for (const s of options.scenes) {
      if (!s.visual || !s.visual.trim()) missingVisuals++;
      if (!s.productionMethod) productionQualityScore -= 0.5;
    }
    if (missingVisuals > 0) {
      visualRelevanceScore = Math.max(2, visualRelevanceScore - missingVisuals * 2);
    }
  }

  // 7. Timeline integrity
  if (options?.scenes && options.duration) {
    const timelineRes = validateTimeline(options.scenes, options.duration);
    if (!timelineRes.valid) {
      for (const iss of timelineRes.issues) {
        issues.push({ type: "TIMELINE_ERROR", severity: "MEDIUM", message: iss });
      }
      timelineAccuracyScore = Math.max(3, timelineAccuracyScore - timelineRes.issues.length * 1.5);
    }
  }

  // 8. Language script consistency
  if (options?.language === "Hindi" && wordCount > 10 && !/[\u0900-\u097F]/.test(text)) {
    issues.push({
      type: "LANGUAGE_MISMATCH",
      severity: "HIGH",
      message: "Requested Hindi output, but no Devanagari script was found.",
    });
    languageQualityScore -= 5;
  }

  const clamp = (n: number) => Math.max(1, Math.min(10, Number(n.toFixed(1))));
  const scorecard: ShortsQualityScorecard = {
    topicRelevance: clamp(topicRelevanceScore),
    hookRelevance: clamp(hookRelevanceScore),
    productionQuality: clamp(productionQualityScore),
    visualRelevance: clamp(visualRelevanceScore),
    languageQuality: clamp(languageQualityScore),
    timelineAccuracy: clamp(timelineAccuracyScore),
    overallScore: 0,
  };
  scorecard.overallScore = Math.round(
    ((scorecard.topicRelevance +
      scorecard.hookRelevance +
      scorecard.productionQuality +
      scorecard.visualRelevance +
      scorecard.languageQuality +
      scorecard.timelineAccuracy) /
      60) *
      100
  );

  const hasHighSeverity = issues.some((i) => i.severity === "HIGH");
  const humanTestPassed = detectedCliches.length === 0 && !hasHighSeverity;

  let realismVerdict = "Passes deterministic pacing, cliché, and topic checks.";
  if (hasHighSeverity) {
    realismVerdict = issues.find((i) => i.severity === "HIGH")!.message;
  } else if (detectedCliches.length > 0) {
    realismVerdict = `Flagged ${detectedCliches.length} AI cliché(s): "${detectedCliches.join(", ")}".`;
  } else if (!durationAccuracy && wordCount >= 5) {
    realismVerdict = `Pacing is ${wps > 3.2 ? "too fast" : "slow"} (${wps} words/sec). Target ~2.5-2.8 WPS.`;
  }

  return {
    humanTestPassed,
    specificityScore: scorecard.overallScore,
    durationAccuracy,
    realismVerdict,
    detectedCliches: detectedCliches.length > 0 ? detectedCliches : undefined,
    speechPaceWps: wps,
    issues,
    scorecard,
  };
}
