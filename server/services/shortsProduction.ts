import { generateAICompletion } from "./aiProvider.js";
import { languageDirection, tailorPrompt } from "./creatorPreferences.js";
import { parseLLMJson, sanitizeWordCount } from "./jsonUtils.js";
import type {
  ShortsBlueprintOutput,
  ShortsCreatorMode,
  ShortsDuration,
  ShortsEditingBlueprint,
  ShortsInput,
  ShortsProductionChecklist,
  ShortsScene,
} from "./shortsIntelligence.js";
import { buildMasterAiEditorPrompt } from "./shortsIntelligence.js";
import type { Stage1StrategyOutput } from "./shortsStrategy.js";

export async function generateShortsProduction(
  input: ShortsInput,
  strategy: Stage1StrategyOutput,
  opts?: { signal?: AbortSignal; deadline?: number }
): Promise<Omit<ShortsBlueprintOutput, "qualityAssessment">> {
  const duration: ShortsDuration = input.duration || "45s";
  const creatorMode: ShortsCreatorMode = input.creatorMode || "Educator";
  const platform = input.platform || "YouTube Shorts";
  const targetWords = strategy.wordBudget;
  const seconds = strategy.targetDurationSeconds;

  const keyPointsList = strategy.keyPoints.map((p, i) => `${i + 1}. ${p}`).join("\n");
  const factsList = strategy.factsToCommunicate.map((f) => `- ${f}`).join("\n");

  const systemPrompt = `You are Wavelength's Senior Shorts Production Director and Video Editor.
Turn the Stage 1 Strategy into a scene-by-scene 9:16 blueprint for ${platform} lasting ${seconds}s (~${targetWords} spoken words).

RULES:
1. Begin scene 1 voiceover with the selected hook.
2. No AI clichés ("In today's world", "Unlock your potential", "Game changer").
3. ${languageDirection(strategy.language)} Apply this to captions and spoken lines. Keep production method codes unchanged.
4. Align visual direction & productionMethod directly with the topic (do not show coding desks for non-coding topics).
5. Allocate ${seconds > 60 ? "5-8" : "3-6"} sequential scenes covering 0s to ${seconds}s.
6. Output ONLY valid JSON matching:
{
  "fullVoiceover": "string",
  "timeline": [
    {
      "sceneNumber": 1,
      "timeRange": "0-3s",
      "voiceover": "string",
      "visual": "string",
      "shotType": "string",
      "productionMethod": "SHOOT YOURSELF" | "SCREEN RECORD" | "B-ROLL" | "AI IMAGE" | "AI VIDEO" | "MOTION GRAPHIC" | "STOCK FOOTAGE",
      "onScreenText": { "text": "string", "style": "Hook Headline", "emphasisWords": ["string"] },
      "editingNote": "string",
      "sfx": "string",
      "musicCue": "string"
    }
  ],
  "editing": {
    "pacing": "string",
    "cutFrequency": "string",
    "transitions": ["string"],
    "captionStrategy": {
      "style": "Word-by-word active bounce",
      "colorScheme": { "active": "#FF6B4A", "default": "#FFFFFF" },
      "highlightKeywords": ["string"]
    },
    "audioDirection": {
      "voiceStyle": "string",
      "musicGenre": "string",
      "musicMood": "string",
      "targetBpm": 120,
      "intensityCurve": "string",
      "sfxList": [{ "time": "0.1s", "sfx": "string", "purpose": "string" }]
    }
  },
  "production": {
    "beforeRecording": ["string"],
    "duringRecording": ["string"],
    "afterRecording": ["string"]
  }
}`;

  const userPrompt = `<strategy>
Topic: ${strategy.topic}
Core Concept: ${strategy.coreConcept}
Angle: ${strategy.contentAngle}
Selected Hook: ${strategy.selectedHookText}
Language: ${strategy.language}
Target Duration: ${seconds}s (~${targetWords} words)
Key Points:
${keyPointsList}
${factsList ? `Key Facts:\n${factsList}` : ""}
</strategy>
Construct the Stage 2 production blueprint JSON.`;

  const aiResult = await generateAICompletion({
    system: systemPrompt,
    prompt: tailorPrompt(userPrompt, {
      signals: input.signals, niche: input.niche, brief: input.brief, tone: strategy.tone, audience: strategy.targetAudience,
    }, "shorts"),
    temperature: 0.6,
    maxTokens: 3500,
    jsonMode: true,
    signal: opts?.signal,
    deadline: opts?.deadline,
    task: "shorts-production",
  });

  const parsed = parseLLMJson<Record<string, any>>(aiResult.text, "Shorts Stage 2 Production");
  const rawTimeline = Array.isArray(parsed.timeline)
    ? parsed.timeline
    : Array.isArray(parsed.scenes)
      ? parsed.scenes
      : [];

  if (rawTimeline.length === 0) {
    throw new Error("AI did not return a valid Shorts scene timeline.");
  }

  const timeline: ShortsScene[] = rawTimeline.map((s: any, idx: number) => ({
    sceneNumber: typeof s?.sceneNumber === "number" ? s.sceneNumber : idx + 1,
    timeRange: String(s?.timeRange || s?.timing || `${idx * 5}-${(idx + 1) * 5}s`),
    voiceover: String(s?.voiceover || s?.narration || s?.spokenWords || s?.dialogue || "").trim(),
    visual: String(s?.visual || s?.visualDescription || s?.shotDescription || "").trim(),
    shotType: String(s?.shotType || "Medium close-up").trim(),
    productionMethod: s?.productionMethod || "SHOOT YOURSELF",
    onScreenText: s?.onScreenText,
    bRollOrAsset: s?.bRollOrAsset,
    editingNote: String(s?.editingNote || "").trim(),
    sfx: String(s?.sfx || "").trim(),
    musicCue: String(s?.musicCue || "").trim(),
    aiImagePrompt: s?.aiImagePrompt,
    aiVideoPrompt: s?.aiVideoPrompt,
  }));

  const combinedVoiceover =
    timeline.map((s) => s.voiceover).filter(Boolean).join(" ") ||
    String(parsed.fullVoiceover || "").trim();

  const actualWordCount = sanitizeWordCount(combinedVoiceover);

  const editing: ShortsEditingBlueprint = {
    pacing: String(parsed.editing?.pacing || "Fast & rhythmic, cut every 1.5 - 2.5s"),
    cutFrequency: String(parsed.editing?.cutFrequency || "Every 1.5 - 2.5 seconds"),
    transitions: Array.isArray(parsed.editing?.transitions)
      ? parsed.editing.transitions.map(String)
      : ["Hard cut on speech cadence"],
    captionStrategy: {
      style: parsed.editing?.captionStrategy?.style || "Word-by-word active bounce",
      colorScheme: parsed.editing?.captionStrategy?.colorScheme || {
        active: "#FF6B4A",
        default: "#FFFFFF",
      },
      highlightKeywords: Array.isArray(parsed.editing?.captionStrategy?.highlightKeywords)
        ? parsed.editing.captionStrategy.highlightKeywords.map(String)
        : [],
    },
    audioDirection: {
      voiceStyle: String(
        parsed.editing?.audioDirection?.voiceStyle || `${strategy.tone}, direct and conversational`
      ),
      musicGenre: String(parsed.editing?.audioDirection?.musicGenre || "Minimalist instrumental"),
      musicMood: String(parsed.editing?.audioDirection?.musicMood || "Focus & momentum"),
      targetBpm:
        typeof parsed.editing?.audioDirection?.targetBpm === "number"
          ? parsed.editing.audioDirection.targetBpm
          : 120,
      intensityCurve: String(parsed.editing?.audioDirection?.intensityCurve || "Subtle intro → beat drop → clean finish"),
      sfxList: Array.isArray(parsed.editing?.audioDirection?.sfxList)
        ? parsed.editing.audioDirection.sfxList
        : [],
    },
  };

  const production: ShortsProductionChecklist = {
    beforeRecording: Array.isArray(parsed.production?.beforeRecording)
      ? parsed.production.beforeRecording.map(String)
      : [],
    duringRecording: Array.isArray(parsed.production?.duringRecording)
      ? parsed.production.duringRecording.map(String)
      : [],
    afterRecording: Array.isArray(parsed.production?.afterRecording)
      ? parsed.production.afterRecording.map(String)
      : [],
  };

  const partialBlueprint = {
    topic: strategy.topic,
    platform,
    strategy: {
      contentAngle: strategy.contentAngle,
      whyThisAngleWorks: strategy.whyThisAngleWorks,
      targetAudience: strategy.targetAudience,
      goal: strategy.primaryGoal,
      tone: strategy.tone,
      creatorMode,
      estimatedWords: actualWordCount || targetWords,
      pacing: `Fast & punchy (~${seconds}s)`,
    },
    research: strategy.research,
    hooks: {
      options: strategy.hooks,
      selectedHookId: strategy.selectedHookId,
      selectedHookText: strategy.selectedHookText,
      selectionRationale: strategy.selectionRationale,
    },
    script: {
      fullVoiceover: combinedVoiceover,
      wordCount: actualWordCount,
      estimatedSeconds: Math.max(1, Math.round(actualWordCount / 2.7)) || seconds,
      durationFormatted: duration,
    },
    timeline,
    editing,
    production,
  };

  return {
    ...partialBlueprint,
    finalAiEditorPrompt: buildMasterAiEditorPrompt(partialBlueprint),
  };
}
