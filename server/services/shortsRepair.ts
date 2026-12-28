import { generateAICompletion } from "./aiProvider.js";
import { languageDirection, tailorPrompt, type CreatorPreferences } from "./creatorPreferences.js";
import { parseLLMJson, sanitizeWordCount } from "./jsonUtils.js";
import type { ShortsBlueprintOutput, ShortsDuration } from "./shortsIntelligence.js";
import { buildMasterAiEditorPrompt } from "./shortsIntelligence.js";
import type { QualityIssue } from "./shortsQuality.js";

export async function repairShortsBlueprint(
  blueprint: Omit<ShortsBlueprintOutput, "qualityAssessment">,
  issues: QualityIssue[],
  duration: ShortsDuration,
  prefs: CreatorPreferences = {},
  opts?: { signal?: AbortSignal; deadline?: number }
): Promise<Omit<ShortsBlueprintOutput, "qualityAssessment">> {
  const problemsList = issues
    .map((iss, i) => `${i + 1}. [${iss.type}] ${iss.message}`)
    .join("\n");

  const systemPrompt = `You are Wavelength's Shorts Blueprint Quality Repair Specialist.
Surgically fix ONLY the listed defects while keeping valid content intact.
${languageDirection(prefs.language)}
Output ONLY valid JSON containing "fullVoiceover" and "timeline" matching the scene schema.`;

  const userPrompt = `<issues>\n${problemsList}\n</issues>
<topic>${blueprint.topic}</topic>
<duration>${duration}</duration>
<original_voiceover>${blueprint.script.fullVoiceover}</original_voiceover>
<original_timeline>${JSON.stringify(blueprint.timeline)}</original_timeline>
Return repaired JSON with "fullVoiceover" and "timeline".`;

  const aiResult = await generateAICompletion({
    system: systemPrompt,
    prompt: tailorPrompt(userPrompt, {
      ...prefs, tone: blueprint.strategy.tone, audience: blueprint.strategy.targetAudience,
    }, "shorts"),
    temperature: 0.4,
    maxTokens: 2800,
    jsonMode: true,
    signal: opts?.signal,
    deadline: opts?.deadline,
    task: "shorts-repair",
  });

  const parsed = parseLLMJson<Record<string, any>>(aiResult.text, "Shorts Repair");
  if (!Array.isArray(parsed.timeline) || parsed.timeline.length === 0) {
    return blueprint;
  }

  const timeline = parsed.timeline.map((s: any, idx: number) => ({
    ...blueprint.timeline[idx],
    ...s,
    sceneNumber: typeof s?.sceneNumber === "number" ? s.sceneNumber : idx + 1,
    voiceover: String(s?.voiceover || blueprint.timeline[idx]?.voiceover || "").trim(),
    visual: String(s?.visual || blueprint.timeline[idx]?.visual || "").trim(),
  }));

  const combinedVoiceover =
    String(parsed.fullVoiceover || "").trim() ||
    timeline.map((s: { voiceover: string }) => s.voiceover).filter(Boolean).join(" ") ||
    blueprint.script.fullVoiceover;
  const wordCount = sanitizeWordCount(combinedVoiceover);
  const estSeconds = Math.max(1, Math.round(wordCount / 2.7));

  const repaired = {
    ...blueprint,
    script: {
      fullVoiceover: combinedVoiceover,
      wordCount,
      estimatedSeconds: estSeconds,
      durationFormatted: duration,
    },
    timeline,
  };

  return {
    ...repaired,
    finalAiEditorPrompt: buildMasterAiEditorPrompt(repaired),
  };
}
