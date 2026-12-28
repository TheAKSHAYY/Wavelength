import { Router, type Response } from "express";
import { GoogleGenAI, Modality } from "@google/genai";
import sharp from "sharp";
import { z } from "zod";
import { config } from "../config.js";
import { aiLimiter, asyncHandler, requireAuthOrToken } from "../middleware.js";
import type { AIErrorCode } from "../services/aiProvider.js";

const router = Router();
router.use(aiLimiter, requireAuthOrToken);

const generateImageSchema = z.object({
  prompt: z.string().trim().min(3, "Prompt must be at least 3 characters.").max(1500),
  style: z.string().trim().max(200).optional(),
  negativePrompt: z.string().trim().max(800).optional(),
});

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const FALLBACK = "Try again or use your own photo or a Studio Backdrop.";

function fail(res: Response, status: number, code: AIErrorCode, reason: string, recovery: string, retryable = false) {
  const detail = { provider: "Gemini Image", code, reason, recovery, retryable };
  return res.status(status).json({ ...detail, error: reason, details: [detail] });
}

function providerError(res: Response, err: unknown) {
  // SDK errors can contain the prompt or a credential. Only return application-owned messages.
  const status = err && typeof err === "object" && "status" in err ? err.status : undefined;
  const msg = err instanceof Error ? err.message : "";
  if (status === 401 || status === 403 || (status === 400 && /api[_ ]?key/i.test(msg))) {
    return fail(
      res,
      502,
      "AUTH_INVALID",
      "Gemini rejected the image request credentials.",
      "Verify GEMINI_API_KEY and image model access for this project, then restart the server."
    );
  }
  if (status === 429) {
    if (/quota|credit|billing/i.test(msg)) {
      return fail(
        res,
        429,
        "QUOTA_EXHAUSTED",
        "Gemini image quota is exhausted.",
        "Check the image model's quota and billing in Google AI Studio, or upload a photo."
      );
    }
    return fail(res, 429, "RATE_LIMITED", "Gemini is rate-limiting image requests.", "Wait a moment and retry.", true);
  }
  if (status === 404) {
    return fail(
      res,
      502,
      "MODEL_NOT_FOUND",
      "This Gemini image model is unavailable.",
      "Set GEMINI_IMAGE_MODEL to an enabled image model and restart the server."
    );
  }
  if (status === 400) {
    return fail(
      res,
      502,
      "BAD_REQUEST",
      "Gemini could not process the image request.",
      "Check that GEMINI_IMAGE_MODEL supports image generation and try a different description."
    );
  }
  if (status === 408 || status === 504 || /timeout|timed out|aborted/i.test(msg)) {
    return fail(res, 504, "TIMEOUT", "Gemini timed out creating the background.", FALLBACK, true);
  }
  return fail(res, 502, "PROVIDER_ERROR", "Gemini could not generate the background.", FALLBACK, true);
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
      return fail(
        res,
        503,
        "NO_PROVIDER_CONFIGURED",
        "Gemini image generation is not configured.",
        "Set GEMINI_API_KEY in the server .env and restart the server, or choose a photo or Studio Backdrop."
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

    try {
      const ai = new GoogleGenAI({ apiKey, httpOptions: { timeout: 34_000, retryOptions: { attempts: 1 } } });
      const result = await ai.models.generateContent({
        model: config.geminiImageModel,
        contents,
        config: { responseModalities: [Modality.IMAGE], imageConfig: { aspectRatio: "16:9" } },
      });
      const candidate = result.candidates?.[0];
      if (
        result.promptFeedback?.blockReason ||
        /SAFETY|BLOCKLIST|PROHIBITED|RECITATION|SPII/.test(candidate?.finishReason ?? "")
      ) {
        return fail(
          res,
          422,
          "BAD_REQUEST",
          "Gemini declined this image request.",
          "Use a different visual description or upload your own photo."
        );
      }

      const file = candidate?.content?.parts?.find((part) => !part.thought && part.inlineData?.data)?.inlineData;
      if (!file?.data || !/^image\/(jpeg|png|webp)$/i.test(file.mimeType ?? "")) {
        return fail(res, 502, "EMPTY_RESPONSE", "Gemini returned no usable image.", FALLBACK, true);
      }
      const jpeg = await thumbnailJpeg(file.data).catch(() => null);
      if (!jpeg) {
        return fail(res, 502, "PROVIDER_ERROR", "Gemini returned an invalid or oversized image.", FALLBACK, true);
      }
      return res.json({
        image: "data:image/jpeg;base64," + jpeg.toString("base64"),
        provider: "nano-banana",
        text: "Generated a 1280×720 thumbnail background.",
      });
    } catch (err) {
      return providerError(res, err);
    }
  })
);

export default router;
