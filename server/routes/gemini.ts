import { Router, type Response } from "express";
import { GoogleGenAI, Modality } from "@google/genai";
import sharp from "sharp";
import { z } from "zod";
import { config } from "../config.js";
import { asyncHandler, imageLimiter, requireAuthOrToken } from "../middleware.js";
import type { AIErrorCode } from "../services/aiProvider.js";
import { AIBudgetExceededError, getAIUserKey, recordAITokens, withInFlightDedup } from "../services/aiGuard.js";
import { logAIStage } from "../services/aiDiagnostics.js";

const router = Router();
router.use(imageLimiter, requireAuthOrToken);

const generateImageSchema = z.object({
  prompt: z.string().trim().min(3, "Prompt must be at least 3 characters.").max(1500),
  style: z.string().trim().max(200).optional(),
  negativePrompt: z.string().trim().max(800).optional(),
});

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const FALLBACK = "Try again, upload your own photo, or choose a free background.";

function fail(res: Response, status: number, code: AIErrorCode, reason: string, recovery: string, retryable = false) {
  const detail = { provider: "Image Studio", code, reason, recovery, retryable };
  return res.status(status).json({ ...detail, error: reason, details: [detail] });
}

function providerError(res: Response, err: unknown, durationMs = 0) {
  // SDK errors can contain the prompt or a credential. Only return creator-safe messages.
  const status = err && typeof err === "object" && "status" in err ? err.status : undefined;
  const msg = err instanceof Error ? err.message : "";
  if (status === 401 || status === 403 || (status === 400 && /api[_ ]?key/i.test(msg))) {
    console.warn("[gemini-image] AUTH_INVALID — check GEMINI_API_KEY and image model permissions");
    logAIStage({ task: "image-generate", stage: "failed", durationMs, category: "AUTH_INVALID", httpStatus: typeof status === "number" ? status : undefined });
    return fail(
      res,
      502,
      "AUTH_INVALID",
      "AI image creation couldn’t connect right now.",
      "Your titles, uploaded photos, and manual editing still work."
    );
  }
  if (status === 429) {
    if (/quota|credit|billing/i.test(msg)) {
      logAIStage({ task: "image-generate", stage: "failed", durationMs, category: "QUOTA_EXHAUSTED", httpStatus: 429 });
      return fail(
        res,
        429,
        "QUOTA_EXHAUSTED",
        "AI image allowance has run out for now.",
        "Upload your own photo or pick a free background — nothing else is affected."
      );
    }
    logAIStage({ task: "image-generate", stage: "failed", durationMs, category: "RATE_LIMITED", httpStatus: 429 });
    return fail(res, 429, "RATE_LIMITED", "Too many image requests right now.", "Wait a moment and retry, or upload your own photo.", true);
  }
  if (status === 404) {
    console.warn("[gemini-image] MODEL_NOT_FOUND — check GEMINI_IMAGE_MODEL");
    logAIStage({ task: "image-generate", stage: "failed", durationMs, category: "MODEL_NOT_FOUND", httpStatus: 404 });
    return fail(
      res,
      502,
      "MODEL_NOT_FOUND",
      "AI image creation isn’t available right now.",
      "Upload your own photo or choose a free background."
    );
  }
  if (status === 400) {
    logAIStage({ task: "image-generate", stage: "failed", durationMs, category: "BAD_REQUEST", httpStatus: 400 });
    return fail(
      res,
      502,
      "BAD_REQUEST",
      "Couldn’t create an image from that description.",
      "Try a shorter visual description, or upload your own photo."
    );
  }
  if (status === 408 || status === 504 || /timeout|timed out|aborted/i.test(msg)) {
    logAIStage({ task: "image-generate", stage: "failed", durationMs, category: "TIMEOUT" });
    return fail(res, 504, "TIMEOUT", "Image creation took too long to finish.", FALLBACK, true);
  }
  logAIStage({ task: "image-generate", stage: "failed", durationMs, category: "PROVIDER_ERROR" });
  return fail(res, 502, "PROVIDER_ERROR", "Couldn’t generate the background right now.", FALLBACK, true);
}

async function thumbnailJpeg(data: string) {
  if (data.length > 4 * Math.ceil(MAX_IMAGE_BYTES / 3)) return null;
  const bytes = Buffer.from(data, "base64");
  if (!bytes.length || bytes.length > MAX_IMAGE_BYTES) return null;
  // Normalize model-specific image dimensions to the editor canvas and keep the
  // exported background below both the JSON request and image upload limits.
  const image = sharp(bytes, { limitInputPixels: 20_000_000 });
  const { format } = await image.metadata();
  if (!["jpeg", "png", "webp"].includes(format)) return null;
  return image.rotate().resize(1280, 720, { fit: "cover" }).jpeg({ quality: 95 }).toBuffer();
}

router.post(
  "/generate-image",
  asyncHandler(async (req, res) => {
    const parsed = generateImageSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid image request." });
    }
    const apiKey = config.geminiApiKey.trim();
    if (!apiKey || !config.geminiImageModel) {
      logAIStage({ task: "image-generate", stage: "failed", durationMs: 0, category: "NO_PROVIDER_CONFIGURED" });
      return fail(
        res,
        503,
        "NO_PROVIDER_CONFIGURED",
        "AI image creation isn’t available right now.",
        "Upload your own photo or pick a free background instead."
      );
    }

    const { prompt, style, negativePrompt } = parsed.data;
    const contents = [
      "Create one 16:9 YouTube thumbnail background. Follow the composition and focal position in the brief.",
      prompt,
      style && "Visual style: " + style,
      negativePrompt && "Avoid: " + negativePrompt,
      "Keep strong subject separation and room for a headline. Leave all text, labels and logos to the editor.",
    ]
      .filter(Boolean)
      .join("\n");

    const reqStart = Date.now();
    try {
      const userKey = getAIUserKey(req.user?.id, req.ip);
      const { result: outcome, deduped } = await withInFlightDedup(
        userKey,
        "gemini-generate-image",
        { prompt, style, negativePrompt },
        async () => {
          const ai = new GoogleGenAI({ apiKey, httpOptions: { timeout: 34_000, retryOptions: { attempts: 1 } } });
          const result = await ai.models.generateContent({
            model: config.geminiImageModel,
            contents,
            config: { responseModalities: [Modality.IMAGE], imageConfig: { aspectRatio: "16:9" } },
          });
          const totalTokens = (result as { usageMetadata?: { totalTokenCount?: number } }).usageMetadata?.totalTokenCount;
          if (typeof totalTokens === "number") recordAITokens(totalTokens, userKey);

          const candidate = result.candidates?.[0];
          if (
            result.promptFeedback?.blockReason ||
            /SAFETY|BLOCKLIST|PROHIBITED|RECITATION|SPII/.test(candidate?.finishReason ?? "")
          ) {
            return {
              error: {
                status: 422,
                code: "BAD_REQUEST" as AIErrorCode,
                reason: "Gemini declined this image request.",
                recovery: "Use a different visual description or upload your own photo.",
              },
            };
          }

          const file = candidate?.content?.parts?.find((part) => !part.thought && part.inlineData?.data)?.inlineData;
          if (!file?.data || !/^image\/(jpeg|png|webp)$/i.test(file.mimeType ?? "")) {
            return {
              error: {
                status: 502,
                code: "EMPTY_RESPONSE" as AIErrorCode,
                reason: "Gemini returned no usable image.",
                recovery: FALLBACK,
                retryable: true,
              },
            };
          }
          const jpeg = await thumbnailJpeg(file.data).catch(() => null);
          if (!jpeg) {
            return {
              error: {
                status: 502,
                code: "PROVIDER_ERROR" as AIErrorCode,
                reason: "Gemini returned an invalid or oversized image.",
                recovery: FALLBACK,
                retryable: true,
              },
            };
          }
          return {
            image: "data:image/jpeg;base64," + jpeg.toString("base64"),
            provider: "nano-banana" as const,
            text: "Generated a 1280×720 thumbnail background.",
          };
        },
        "image"
      );
      if (deduped) res.setHeader("X-Wavelength-Deduped", "1");
      if ("error" in outcome && outcome.error) {
        logAIStage({ task: "image-generate", stage: "failed", durationMs: Date.now() - reqStart, category: outcome.error.code });
        return fail(res, outcome.error.status, outcome.error.code, outcome.error.reason, outcome.error.recovery, outcome.error.retryable);
      }
      logAIStage({ task: "image-generate", stage: "complete", durationMs: Date.now() - reqStart, category: "OK" });
      return res.json(outcome);
    } catch (err) {
      if (err instanceof AIBudgetExceededError) {
        return res.status(429).json(err.toJSON());
      }
      return providerError(res, err, Date.now() - reqStart);
    }
  })
);

export default router;
