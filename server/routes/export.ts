import { Router } from "express";
import sharp, { type OverlayOptions } from "sharp";
import { z } from "zod";
import { asyncHandler, exportLimiter, requireAuthOrToken } from "../middleware.js";
import { escapeXml, fetchSafeRemoteImage, sanitizeCssColor } from "../security.js";
import {
  BACKDROP_SVG_MAP,
  type BackdropPreset,
  type ThumbnailTemplate,
  type ThumbnailTheme,
} from "../services/thumbnailBackdrops.js";

export type { BackdropPreset, ThumbnailTemplate, ThumbnailTheme };

const router = Router();

const MAX_DATA_URL_BYTES = 5 * 1024 * 1024;

const THEME_MAP: Record<
  ThumbnailTheme,
  { headline: string; secondary: string; accent: string; badgeBg: string; badgeFg: string; pillBg: string; pillBorder: string; stroke: string; shadow: string; isLight?: boolean }
> = {
  "yellow-dark": {
    headline: "#FFE600",
    secondary: "#FFFFFF",
    accent: "#FFE600",
    badgeBg: "#FFE600",
    badgeFg: "#0B0B0F",
    pillBg: "rgba(11,11,15,0.92)",
    pillBorder: "#FFE600",
    stroke: "#000000",
    shadow: "rgba(0,0,0,0.82)",
  },
  "coral-dark": {
    headline: "#FFFFFF",
    secondary: "#FFE4DE",
    accent: "#FF6B4A",
    badgeBg: "#FF6B4A",
    badgeFg: "#0B0B0F",
    pillBg: "#0B0B0F",
    pillBorder: "#FF6B4A",
    stroke: "#000000",
    shadow: "rgba(0,0,0,0.82)",
  },
  "teal-dark": {
    headline: "#FFFFFF",
    secondary: "#5EEAD4",
    accent: "#2DD4BF",
    badgeBg: "#2DD4BF",
    badgeFg: "#0B0B0F",
    pillBg: "#0B0B0F",
    pillBorder: "#2DD4BF",
    stroke: "#000000",
    shadow: "rgba(0,0,0,0.82)",
  },
  "crimson-white": {
    headline: "#FFFFFF",
    secondary: "#FFE600",
    accent: "#FFE600",
    badgeBg: "#0B0B0F",
    badgeFg: "#FFE600",
    pillBg: "#DC2626",
    pillBorder: "#FFFFFF",
    stroke: "#0B0B0F",
    shadow: "rgba(0,0,0,0.8)",
  },
  "ink-light": {
    headline: "#0B0B0F",
    secondary: "#DC2626",
    accent: "#FF4D2A",
    badgeBg: "#0B0B0F",
    badgeFg: "#FFE600",
    pillBg: "#FFE600",
    pillBorder: "#0B0B0F",
    stroke: "#FFFFFF",
    shadow: "rgba(255,255,255,0.45)",
    isLight: true,
  },
};

const exportThumbnailSchema = z.object({
  imageUrl: z.string().max(7_000_000).optional(),
  backdropPreset: z
    .enum(["cobalt-chart", "coral-burst", "light-editorial", "teal-circuit", "red-green-vs"])
    .optional(),
  overlayText: z.string().max(64).optional(),
  badgeText: z.string().max(24).optional(),
  textColor: z.string().max(40).optional(),
  pillColor: z.string().max(60).optional(),
  textSize: z.number().int().min(48).max(132).optional(),
  scrimOpacity: z.number().min(0.1).max(0.96).optional(),
  objectPosition: z.enum(["left", "center", "right"]).optional(),
  fontFamily: z.enum(["Anton", "Bebas Neue", "Montserrat"]).optional(),
  template: z.enum(["split-left", "impact-corner", "top-banner", "pill-pop"]).optional(),
  theme: z
    .enum(["yellow-dark", "coral-dark", "teal-dark", "crimson-white", "ink-light"])
    .optional(),
  layoutZone: z
    .enum(["left", "right", "top", "bottom", "top-left", "top-right", "bottom-left", "bottom-right"])
    .optional(),
});

/** Wraps headline text into at most 3 balanced uppercase lines without orphan digits/units. */
export function wrapHeadline(text: string, maxCharsPerLine: number): string[] {
  const words = text.trim().toUpperCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  if (words.join(" ").length <= maxCharsPerLine) return [words.join(" ")];

  const lines: string[] = [];
  let current = "";
  for (let idx = 0; idx < words.length; idx++) {
    const word = words[idx];
    const nextWord = words[idx + 1];
    const isNumberBeforeUnit =
      /^\d+[KMB%]?$/.test(word) && nextWord !== undefined && nextWord.length <= 5;
    const candidate = current ? `${current} ${word}` : word;
    if (
      current &&
      (candidate.length > maxCharsPerLine ||
        (isNumberBeforeUnit && `${candidate} ${nextWord}`.length > maxCharsPerLine))
    ) {
      lines.push(current);
      current = word;
      if (lines.length === 2) {
        current = [word, ...words.slice(idx + 1)].join(" ");
        break;
      }
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, 3);
}

interface OverlayParams {
  text: string;
  badgeText?: string;
  fontFamily: "Anton" | "Bebas Neue" | "Montserrat";
  template: ThumbnailTemplate;
  theme: ThumbnailTheme;
  textColorOverride?: string;
  pillColorOverride?: string;
  layoutZone?: string;
  baseSize?: number;
  scrimOpacity?: number;
}

const layouts = {
  "split-left": { wrap: 11, width: 720, max: 132, size: 118 },
  "top-banner": { wrap: 22, width: 1150, max: 110, size: 100 },
  "pill-pop": { wrap: 16, width: 960, max: 98, size: 88 },
  "impact-corner": { wrap: 15, width: 980, max: 124, size: 110 },
};

function typography(params: OverlayParams) {
  const layout = layouts[params.template];
  let limit = layout.wrap;
  let lines = wrapHeadline(params.text, limit);
  // Redistribute long titles instead of squeezing half the title into the last line.
  while (lines.length === 3 && lines[2].length > limit) {
    lines = wrapHeadline(params.text, ++limit);
  }
  const badge = (params.badgeText || "").trim().toUpperCase().replace(/\s+/g, " ");
  const devanagari = /\p{Script=Devanagari}/u;
  const hindi = devanagari.test(params.text);
  const hindiFont = "'Noto Sans Devanagari', 'Nirmala UI', Mangal, sans-serif";
  const fontStack = hindi
    ? hindiFont
    : `'${params.fontFamily}', Impact, 'Arial Black', 'Segoe UI Black', 'DejaVu Sans', sans-serif`;
  const badgeFont = devanagari.test(badge) ? hindiFont : "'Montserrat', 'Arial Black', 'Segoe UI Black', sans-serif";
  return { layout, lines, badge, fontStack, badgeFont, hindi, tracking: hindi ? 0 : 2, badgeTracking: devanagari.test(badge) ? 0 : 2 };
}

// Pango shapes the actual installed font, including conjuncts, vowel marks and font fallback.
async function widthInEm(line: string, stack: string): Promise<number> {
  if (!line) return 0;
  const text = `<span weight="900" font_family="${stack.replaceAll("'", "")}">${escapeXml(line)}</span>`;
  const { width } = await sharp({ text: { text, font: "sans 100" } }).metadata();
  return width / 100;
}

export async function fittedThumbnailOverlaySvg(params: OverlayParams) {
  const { lines, fontStack, badge, badgeFont } = typography(params);
  const widths = await Promise.all(lines.map((line) => widthInEm(line, fontStack)));
  return buildThumbnailOverlaySvg(params, { widths, badgeWidth: await widthInEm(badge, badgeFont) });
}

/** Generate the 1280x720 SVG. The export route supplies the measured widths. */
export function buildThumbnailOverlaySvg(params: OverlayParams, metrics?: { widths: number[]; badgeWidth: number }): string {
  const palette = THEME_MAP[params.theme];
  const headlineColor = params.textColorOverride
    ? sanitizeCssColor(params.textColorOverride, palette.headline)
    : palette.headline;
  const pillFill = params.pillColorOverride
    ? sanitizeCssColor(params.pillColorOverride, palette.pillBg)
    : palette.pillBg;
  const scrimMax = Math.min(0.96, Math.max(0.1, params.scrimOpacity ?? (palette.isLight ? 0.2 : 0.72)));
  const scrimMid = Number((scrimMax * 0.65).toFixed(2));
  const scrimColor = palette.isLight ? "#FFFFFF" : "#050508";

  const { layout, lines, fontStack, badge: cleanBadge, badgeFont, hindi, tracking, badgeTracking } = typography(params);
  const widths = metrics?.widths ?? lines.map((line) => line.length * 0.66);
  const spacing = lines.map((line) => line.length * tracking);
  const size = Math.floor(Math.min(
    layout.max,
    params.baseSize ?? layout.size,
    ...widths.map((w, i) => (layout.width - spacing[i]) / Math.max(1, w))
  ));
  const textWidth = Math.max(0, ...widths.map((w, i) => w * size + spacing[i]));
  // Devanagari marks extend above the headline and below the baseline.
  const lineH = Math.ceil(size * (hindi ? 1.5 : 1.08));
  const baseline = Math.round(size * (hindi ? 1.12 : 0.86));
  const badgeWidth = Math.max(122, Math.ceil((metrics?.badgeWidth ?? cleanBadge.length * 0.8) * 24 + cleanBadge.length * badgeTracking + 42));

  const parts: string[] = [
    `<svg width="1280" height="720" viewBox="0 0 1280 720" xmlns="http://www.w3.org/2000/svg">`,
    `<defs>`,
    `  <linearGradient id="scrimLeft" x1="0%" y1="0%" x2="72%" y2="0%">`,
    `    <stop offset="0%" stop-color="${scrimColor}" stop-opacity="${scrimMax}"/>`,
    `    <stop offset="52%" stop-color="${scrimColor}" stop-opacity="${scrimMid}"/>`,
    `    <stop offset="100%" stop-color="${scrimColor}" stop-opacity="0"/>`,
    `  </linearGradient>`,
    `  <linearGradient id="scrimBottom" x1="0%" y1="28%" x2="0%" y2="100%">`,
    `    <stop offset="0%" stop-color="${scrimColor}" stop-opacity="0"/>`,
    `    <stop offset="100%" stop-color="${scrimColor}" stop-opacity="${scrimMax}"/>`,
    `  </linearGradient>`,
    `  <linearGradient id="scrimTop" x1="0%" y1="0%" x2="0%" y2="56%">`,
    `    <stop offset="0%" stop-color="${scrimColor}" stop-opacity="${scrimMax}"/>`,
    `    <stop offset="100%" stop-color="${scrimColor}" stop-opacity="0"/>`,
    `  </linearGradient>`,
    `</defs>`,
  ];

  const drawLine = (
    line: string,
    x: number,
    y: number,
    size: number,
    fill: string,
    anchor: "start" | "middle" = "start",
    strokeW = 8
  ) => {
    const safe = escapeXml(line);
    const aAttr = anchor === "middle" ? ` text-anchor="middle"` : "";
    const stroke = Math.min(strokeW, Math.max(1, size * (hindi || palette.isLight ? 0.04 : 0.08)));
    const shadow = palette.isLight
      ? ""
      : `<text x="${x + 5}" y="${y + 7}" fill="#000000" fill-opacity="0.72" font-family="${fontStack}" font-size="${size}px" font-weight="900" letter-spacing="${tracking}"${aAttr}>${safe}</text>\n`;
    return `${shadow}<text x="${x}" y="${y}" fill="${fill}" font-family="${fontStack}" font-size="${size}px" font-weight="900" letter-spacing="${tracking}"${aAttr} stroke="${palette.stroke}" stroke-width="${stroke}" paint-order="stroke">${safe}</text>`;
  };

  if (!lines.length && !cleanBadge) {
    parts.push(`</svg>`);
    return parts.join("\n");
  }

  const renderBadge = (x: number, y: number, anchor: "start" | "middle" = "start") => {
    if (!cleanBadge) return "";
    const w = badgeWidth;
    const bx = anchor === "middle" ? x - Math.round(w / 2) : x;
    return `<g>
      <rect x="${bx + 4}" y="${y + 5}" width="${w}" height="48" rx="8" fill="#000000" fill-opacity="${palette.isLight ? 0.16 : 0.45}"/>
      <rect x="${bx}" y="${y}" width="${w}" height="48" rx="8" fill="${palette.badgeBg}"/>
      <text x="${bx + Math.round(w / 2)}" y="${y + 33}" fill="${palette.badgeFg}" font-family="${badgeFont}" font-size="24" font-weight="900" letter-spacing="${badgeTracking}" text-anchor="middle">${escapeXml(cleanBadge)}</text>
    </g>`;
  };

  if (params.template === "split-left") {
    const blockH = lines.length * lineH + (cleanBadge ? 70 : 0);
    const startY = Math.round((720 - blockH) / 2) + (cleanBadge ? 70 : 0) + baseline;

    if (scrimMax > 0.12) parts.push(`<rect width="1280" height="720" fill="url(#scrimLeft)"/>`);
    parts.push(`<rect x="0" y="0" width="16" height="720" fill="${palette.accent}"/>`);
    if (cleanBadge) parts.push(renderBadge(68, Math.round((720 - blockH) / 2)));

    lines.forEach((line, i) => {
      const fill = i === lines.length - 1 && lines.length > 1 ? palette.secondary : headlineColor;
      parts.push(drawLine(line, 68, Math.round(startY + i * lineH), size, fill, "start", 9));
    });
  } else if (params.template === "top-banner") {
    const bannerH = Math.round(lines.length * lineH + 54 + (cleanBadge ? 56 : 0));

    if (scrimMax > 0.12) parts.push(`<rect width="1280" height="${bannerH + 130}" fill="url(#scrimTop)"/>`);
    parts.push(`<rect x="0" y="0" width="1280" height="12" fill="${palette.accent}"/>`);
    if (cleanBadge) parts.push(renderBadge(640, 28, "middle"));

    const startY = (cleanBadge ? 98 : 42) + baseline;
    lines.forEach((line, i) => {
      parts.push(
        drawLine(line, 640, Math.round(startY + i * lineH), size, i === 0 ? headlineColor : palette.secondary, "middle", 9)
      );
    });
  } else if (params.template === "pill-pop") {
    const isRight = (params.layoutZone || "").includes("right");
    const isTop = (params.layoutZone || "").startsWith("top");
    const isCenter = params.layoutZone === "top";
    const padX = 36;
    const padY = 20;
    const pillW = Math.max(250, badgeWidth, Math.ceil(textWidth + padX * 2));
    const pillH = Math.round(lines.length * lineH + padY * 2);
    const pillX = isCenter ? Math.round((1280 - pillW) / 2) : isRight ? 1280 - 64 - pillW : 64;
    const pillY = isTop ? (cleanBadge ? 98 : 64) : 720 - (isRight ? 116 : 64) - pillH;

    if (scrimMax > 0.12) parts.push(`<rect width="1280" height="720" fill="${isTop ? "url(#scrimTop)" : "url(#scrimBottom)"}"/>`);
    if (cleanBadge) parts.push(renderBadge(pillX, pillY - 62));
    parts.push(`<rect x="${pillX + 5}" y="${pillY + 7}" width="${pillW}" height="${pillH}" rx="18" fill="#000000" fill-opacity="0.5"/>`);
    parts.push(
      `<rect x="${pillX}" y="${pillY}" width="${pillW}" height="${pillH}" rx="18" fill="${pillFill}" stroke="${palette.pillBorder}" stroke-width="6"/>`
    );
    lines.forEach((line, i) => {
      parts.push(
        drawLine(
          line,
          pillX + Math.round(pillW / 2),
          Math.round(pillY + padY + baseline + i * lineH),
          size,
          headlineColor,
          "middle",
          5
        )
      );
    });
  } else {
    const blockH = lines.length * lineH;
    const startY = 720 - 66 - blockH + baseline;

    if (scrimMax > 0.12) parts.push(`<rect width="1280" height="720" fill="url(#scrimBottom)"/>`);
    parts.push(`<rect x="56" y="${720 - 66 - blockH - 6}" width="14" height="${blockH + 12}" rx="4" fill="${palette.accent}"/>`);
    if (cleanBadge) parts.push(renderBadge(86, 720 - 66 - blockH - 68));

    lines.forEach((line, i) => {
      parts.push(
        drawLine(line, 86, Math.round(startY + i * lineH), size, i === 0 ? headlineColor : palette.secondary, "start", 9)
      );
    });
  }

  parts.push(`</svg>`);
  return parts.join("\n");
}

/**
 * POST /api/export/thumbnail
 * Composites high-contrast YouTube-ready 1280x720 JPEG from an uploaded photo,
 * remote URL (SSRF-safe), or one of the 5 shared illustrated SVG templates.
 */
router.post(
  "/thumbnail",
  exportLimiter,
  requireAuthOrToken,
  asyncHandler(async (req, res) => {
    const parsed = exportThumbnailSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid export payload." });
    }

    const {
      imageUrl,
      backdropPreset = "cobalt-chart",
      overlayText = "",
      badgeText = "",
      textColor,
      pillColor,
      textSize,
      scrimOpacity,
      objectPosition = "center",
      fontFamily = "Anton",
      template = "split-left",
      theme = "yellow-dark",
      layoutZone = "bottom-left",
    } = parsed.data;

    let imageBuffer: Buffer;
    if (!imageUrl) {
      imageBuffer = await sharp(Buffer.from(BACKDROP_SVG_MAP[backdropPreset])).jpeg({ quality: 95 }).toBuffer();
    } else if (imageUrl.startsWith("data:")) {
      const match = imageUrl.match(/^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/);
      if (!match) {
        return res.status(400).json({ error: "Only base64 PNG, JPEG, or WebP data URLs are supported." });
      }
      imageBuffer = Buffer.from(match[2], "base64");
      if (imageBuffer.byteLength === 0 || imageBuffer.byteLength > MAX_DATA_URL_BYTES) {
        return res.status(413).json({ error: "Source image exceeds the 5 MB limit." });
      }
    } else {
      try {
        const fetched = await fetchSafeRemoteImage(imageUrl);
        imageBuffer = fetched.buffer;
      } catch {
        return res.status(400).json({ error: "Unable to load this image. Try uploading a JPG, PNG or WebP." });
      }
    }

    if (imageUrl) {
      const metadata = await sharp(imageBuffer, { limitInputPixels: 40_000_000 }).metadata().catch(() => null);
      if (!metadata || !["jpeg", "png", "webp", "gif"].includes(metadata.format)) {
        return res.status(400).json({ error: "Invalid or oversized source image." });
      }
    }

    const overlays: OverlayOptions[] = [];
    if (overlayText.trim() || badgeText.trim()) {
      const svgOverlay = await fittedThumbnailOverlaySvg({
        text: overlayText,
        badgeText,
        fontFamily,
        template,
        theme,
        textColorOverride: textColor,
        pillColorOverride: pillColor,
        layoutZone,
        baseSize: textSize,
        scrimOpacity,
      });
      overlays.push({ input: Buffer.from(svgOverlay), top: 0, left: 0 });
    }

    const sharpPos =
      objectPosition === "left" ? "west" : objectPosition === "right" ? "east" : "center";

    let compositeBuffer: Buffer;
    try {
      const base = sharp(imageBuffer, { limitInputPixels: 40_000_000 }).resize(1280, 720, {
        fit: "cover",
        position: sharpPos,
      });
      compositeBuffer =
        overlays.length > 0
          ? await base.composite(overlays).jpeg({ quality: 93 }).toBuffer()
          : await base.jpeg({ quality: 93 }).toBuffer();
    } catch {
      return res.status(400).json({ error: "Unable to decode this image. Try another JPG, PNG or WebP." });
    }

    const acceptHeader = req.headers.accept || "";
    if (acceptHeader.includes("image/") || req.query.format === "binary") {
      res.setHeader("Content-Type", "image/jpeg");
      res.setHeader("Content-Disposition", 'attachment; filename="wavelength-thumbnail.jpg"');
      return res.send(compositeBuffer);
    }

    return res.json({
      success: true,
      imageUrl: `data:image/jpeg;base64,${compositeBuffer.toString("base64")}`,
      width: 1280,
      height: 720,
      format: "jpeg",
      template,
      theme,
    });
  })
);

export default router;
