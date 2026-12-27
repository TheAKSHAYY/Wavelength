import { api } from "./client";

export interface ImageGeneratorOptions {
  width?: number;
  height?: number;
  model?: "flux" | "flux-realism" | "flux-anime" | "flux-3d" | "turbo";
  seed?: number;
  nologo?: boolean;
  negativePrompt?: string;
}

export const THUMBNAIL_PRESETS = [
  {
    name: "High-Contrast Vibrant",
    stylePrompt: "vivid subject separation, punchy saturated color contrast, sharp focal clarity",
    desc: "High-energy visual with stark contrast and vivid subject focus",
  },
  {
    name: "Dark Atmospheric & Bold Contrast",
    stylePrompt: "moody atmospheric lighting, deep contrast shadows, rich textured rim highlights",
    desc: "Moody, high-contrast visual with intense atmospheric depth",
  },
  {
    name: "Split Comparison Versus",
    stylePrompt: "side-by-side vertical split composition with contrasting lighting tones on each side",
    desc: "Head-to-head versus battles and direct visual comparisons",
  },
  {
    name: "Documentary Film Still",
    stylePrompt: "cinematic film still, volumetric natural light, realistic depth of field",
    desc: "Documentary and deep-dive cinematic storytelling aesthetic",
  },
  {
    name: "Clean Minimalist Studio",
    stylePrompt: "clean directional lighting, minimalist uncluttered backdrop, soft directional shadows",
    desc: "Clean, distraction-free focal presentation",
  },
];

export function generateImageUrl(
  prompt: string,
  options: ImageGeneratorOptions = {}
): string {
  const {
    width = 1280,
    height = 720,
    model = "flux",
    seed = Math.floor(Math.random() * 1_000_000),
    nologo = true,
    negativePrompt,
  } = options;

  const cleanPrompt = (prompt || "high contrast cinematic visual").trim();
  const encoded = encodeURIComponent(cleanPrompt);

  let url = `https://image.pollinations.ai/prompt/${encoded}?width=${width}&height=${height}&model=${model}&nologo=${nologo}&seed=${seed}`;
  if (negativePrompt && negativePrompt.trim()) {
    url += `&negative=${encodeURIComponent(negativePrompt.trim())}`;
  }
  return url;
}

export interface GenerateImageParams {
  prompt: string;
  style?: string;
  negativePrompt?: string;
}

export interface GenerateImageResult {
  imageUrl: string;
  provider: "nano-banana";
}

/**
 * Generates an image exclusively via the authenticated backend pipeline.
 * Propagates real auth/quota/network errors instead of silently bypassing auth.
 */
export async function fetchGeneratedImage(
  params: GenerateImageParams
): Promise<GenerateImageResult> {
  const data = await api.post<{
    image: string;
    provider: GenerateImageResult["provider"];
  }>("/api/gemini/generate-image", {
    prompt: params.prompt,
    style: params.style,
    negativePrompt: params.negativePrompt,
  });

  if (data.provider !== "nano-banana" || typeof data.image !== "string" ||
      !/^data:image\/(jpeg|png|webp);base64,/i.test(data.image)) {
    throw new Error("Gemini did not return a usable image. Try a more specific topic or upload a photo.");
  }
  // Keep the current preview in place until the new pixels have decoded.
  await preloadImage(data.image);

  return {
    imageUrl: data.image,
    provider: data.provider,
  };
}

/**
 * Preload an image URL into browser cache; rejects properly on load failure.
 */
export function preloadImage(url: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve();
    img.onerror = () => reject(new Error("Failed to load image."));
    img.src = url;
  });
}

export async function downloadImageUrl(url: string, filename: string): Promise<void> {
  try {
    const resp = await fetch(url);
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const blob = await resp.blob();
    const blobUrl = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = blobUrl;
    a.download = filename.endsWith(".jpg") ? filename : `${filename}.jpg`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(blobUrl);
  } catch {
    window.open(url, "_blank", "noopener,noreferrer");
  }
}
