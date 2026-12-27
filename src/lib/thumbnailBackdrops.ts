/**
 * Shared static SVG thumbnail scene templates (1280x720) — zero user input interpolated.
 * Used as a single source of truth by both live browser preview and Sharp JPEG export.
 * Honestly labeled in UI as "Illustrated Template (Not AI)".
 */

export type BackdropPreset =
  | "cobalt-chart"
  | "coral-burst"
  | "light-editorial"
  | "teal-circuit"
  | "red-green-vs";

export type ThumbnailTemplate = "split-left" | "impact-corner" | "top-banner" | "pill-pop";

export type ThumbnailTheme =
  | "yellow-dark"
  | "coral-dark"
  | "teal-dark"
  | "crimson-white"
  | "ink-light";

export interface BackdropMeta {
  id: BackdropPreset;
  label: string;
  genre: string;
  swatch: string;
  defaultTheme: ThumbnailTheme;
  defaultTemplate: ThumbnailTemplate;
  defaultScrim: number;
  svg: string;
}

export const THUMBNAIL_BACKDROPS: BackdropMeta[] = [
  {
    id: "cobalt-chart",
    label: "Cobalt Chart",
    genre: "Finance / Growth",
    swatch: "linear-gradient(135deg, #0A2463, #2563EB)",
    defaultTheme: "yellow-dark",
    defaultTemplate: "split-left",
    defaultScrim: 0.72,
    svg: `<svg width="1280" height="720" viewBox="0 0 1280 720" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="cbBg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#07194A"/>
      <stop offset="55%" stop-color="#0F358E"/>
      <stop offset="100%" stop-color="#1D4ED8"/>
    </linearGradient>
    <radialGradient id="cbGlow" cx="78%" cy="38%" r="48%">
      <stop offset="0%" stop-color="#60A5FA" stop-opacity="0.55"/>
      <stop offset="100%" stop-color="#1D4ED8" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="cbArrow" x1="0%" y1="100%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#F59E0B"/>
      <stop offset="100%" stop-color="#FFE600"/>
    </linearGradient>
    <pattern id="cbGrid" width="64" height="64" patternUnits="userSpaceOnUse">
      <path d="M 64 0 L 0 0 0 64" fill="none" stroke="rgba(255,255,255,0.09)" stroke-width="1.5"/>
    </pattern>
  </defs>
  <rect width="1280" height="720" fill="url(#cbBg)"/>
  <rect width="1280" height="720" fill="url(#cbGrid)"/>
  <rect width="1280" height="720" fill="url(#cbGlow)"/>
  <rect x="760" y="455" width="76" height="205" rx="10" fill="#1E40AF" stroke="#93C5FD" stroke-opacity="0.4" stroke-width="3"/>
  <rect x="860" y="380" width="76" height="280" rx="10" fill="#2563EB" stroke="#93C5FD" stroke-opacity="0.5" stroke-width="3"/>
  <rect x="960" y="290" width="76" height="370" rx="10" fill="#3B82F6" stroke="#DBEAFE" stroke-opacity="0.6" stroke-width="3"/>
  <rect x="1060" y="185" width="84" height="475" rx="10" fill="url(#cbArrow)"/>
  <path d="M740 435 L865 360 L965 270 L1110 118" fill="none" stroke="#FFE600" stroke-width="18" stroke-linecap="round" stroke-linejoin="round"/>
  <polygon points="1138,88 1066,108 1118,162" fill="#FFE600"/>
  <circle cx="865" cy="360" r="14" fill="#FFFFFF" stroke="#07194A" stroke-width="5"/>
  <circle cx="965" cy="270" r="14" fill="#FFFFFF" stroke="#07194A" stroke-width="5"/>
</svg>`,
  },
  {
    id: "coral-burst",
    label: "Coral Burst",
    genre: "Hooks / High-Energy",
    swatch: "linear-gradient(135deg, #FF512F, #8E1C5A)",
    defaultTheme: "crimson-white",
    defaultTemplate: "impact-corner",
    defaultScrim: 0.48,
    svg: `<svg width="1280" height="720" viewBox="0 0 1280 720" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <radialGradient id="crBg" cx="76%" cy="44%" r="72%">
      <stop offset="0%" stop-color="#FF7A3D"/>
      <stop offset="48%" stop-color="#E11D48"/>
      <stop offset="100%" stop-color="#4C0B2C"/>
    </radialGradient>
    <pattern id="crDots" width="28" height="28" patternUnits="userSpaceOnUse">
      <circle cx="14" cy="14" r="3" fill="rgba(255,255,255,0.12)"/>
    </pattern>
  </defs>
  <rect width="1280" height="720" fill="url(#crBg)"/>
  <g fill="#FFFFFF" fill-opacity="0.09">
    <polygon points="970,320 1280,0 1120,0"/>
    <polygon points="970,320 1280,260 1280,140"/>
    <polygon points="970,320 1280,580 1280,430"/>
    <polygon points="970,320 980,720 1140,720"/>
    <polygon points="970,320 680,720 820,720"/>
    <polygon points="970,320 800,0 940,0"/>
    <polygon points="970,320 380,0 560,0"/>
  </g>
  <rect width="1280" height="720" fill="url(#crDots)"/>
  <circle cx="970" cy="310" r="195" fill="#FFE600" opacity="0.22"/>
  <circle cx="970" cy="310" r="130" fill="#FFFFFF" opacity="0.16"/>
  <polygon points="970,195 1002,278 1090,282 1021,337 1044,424 970,375 896,424 919,337 850,282 938,278" fill="#FFE600" stroke="#0B0B0F" stroke-width="10" stroke-linejoin="round"/>
</svg>`,
  },
  {
    id: "light-editorial",
    label: "Light Editorial",
    genre: "Explainer / Clean",
    swatch: "linear-gradient(135deg, #F8FAFC, #CBD5E1)",
    defaultTheme: "ink-light",
    defaultTemplate: "split-left",
    defaultScrim: 0.25,
    svg: `<svg width="1280" height="720" viewBox="0 0 1280 720" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="ltBg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFFFFF"/>
      <stop offset="65%" stop-color="#F1F5F9"/>
      <stop offset="100%" stop-color="#DCE4F0"/>
    </linearGradient>
    <pattern id="ltDots" width="32" height="32" patternUnits="userSpaceOnUse">
      <circle cx="3" cy="3" r="1.8" fill="rgba(15,23,42,0.12)"/>
    </pattern>
  </defs>
  <rect width="1280" height="720" fill="url(#ltBg)"/>
  <rect width="1280" height="720" fill="url(#ltDots)"/>
  <polygon points="840,0 1280,0 1280,720 710,720" fill="#FFE600" opacity="0.28"/>
  <rect x="815" y="135" width="365" height="440" rx="26" fill="#0B0B0F"/>
  <rect x="848" y="175" width="299" height="40" rx="10" fill="#FF6B4A"/>
  <rect x="848" y="240" width="220" height="22" rx="6" fill="#F1F5F9" opacity="0.9"/>
  <rect x="848" y="278" width="280" height="18" rx="6" fill="#94A3B8" opacity="0.7"/>
  <rect x="848" y="330" width="299" height="96" rx="14" fill="#1E293B" stroke="#2DD4BF" stroke-width="4"/>
  <circle cx="902" cy="378" r="24" fill="#2DD4BF"/>
  <rect x="944" y="362" width="160" height="16" rx="6" fill="#FFFFFF"/>
  <rect x="944" y="388" width="110" height="12" rx="5" fill="#94A3B8"/>
  <rect x="848" y="454" width="299" height="76" rx="14" fill="#1E293B"/>
  <rect x="876" y="482" width="180" height="20" rx="6" fill="#FFE600"/>
  <circle cx="1175" cy="145" r="38" fill="#FF6B4A" stroke="#0B0B0F" stroke-width="6"/>
</svg>`,
  },
  {
    id: "teal-circuit",
    label: "Teal Tech",
    genre: "Tech / Tutorials",
    swatch: "linear-gradient(135deg, #06303B, #06B6D4)",
    defaultTheme: "teal-dark",
    defaultTemplate: "split-left",
    defaultScrim: 0.72,
    svg: `<svg width="1280" height="720" viewBox="0 0 1280 720" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="tlBg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#041F27"/>
      <stop offset="55%" stop-color="#084C5B"/>
      <stop offset="100%" stop-color="#0891B2"/>
    </linearGradient>
    <radialGradient id="tlGlow" cx="76%" cy="46%" r="48%">
      <stop offset="0%" stop-color="#2DD4BF" stop-opacity="0.5"/>
      <stop offset="100%" stop-color="#0891B2" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="1280" height="720" fill="url(#tlBg)"/>
  <rect width="1280" height="720" fill="url(#tlGlow)"/>
  <g stroke="rgba(94,234,212,0.18)" stroke-width="2" fill="none">
    <path d="M0 540 L1280 540 M0 600 L1280 600 M0 660 L1280 660"/>
    <path d="M640 480 L0 720 M640 480 L280 720 M640 480 L560 720 M640 480 L840 720 M640 480 L1120 720 M640 480 L1280 660"/>
  </g>
  <rect x="770" y="130" width="420" height="390" rx="22" fill="#0B1920" fill-opacity="0.92" stroke="#5EEAD4" stroke-width="4"/>
  <circle cx="814" cy="170" r="10" fill="#F87171"/>
  <circle cx="848" cy="170" r="10" fill="#FBBF24"/>
  <circle cx="882" cy="170" r="10" fill="#34D399"/>
  <rect x="812" y="218" width="160" height="20" rx="6" fill="#2DD4BF"/>
  <rect x="812" y="256" width="290" height="16" rx="5" fill="#E2E8F0" opacity="0.85"/>
  <rect x="812" y="288" width="240" height="16" rx="5" fill="#94A3B8" opacity="0.75"/>
  <rect x="812" y="336" width="330" height="62" rx="10" fill="#11343D" stroke="#2DD4BF" stroke-opacity="0.6" stroke-width="2"/>
  <rect x="836" y="358" width="190" height="18" rx="6" fill="#FFE600"/>
  <rect x="812" y="424" width="210" height="16" rx="5" fill="#5EEAD4" opacity="0.8"/>
  <rect x="812" y="458" width="280" height="16" rx="5" fill="#CBD5E1" opacity="0.55"/>
</svg>`,
  },
  {
    id: "red-green-vs",
    label: "VS Duel Split",
    genre: "Compare / Myth vs Fact",
    swatch: "linear-gradient(120deg, #DC2626 48%, #FFFFFF 48%, #FFFFFF 52%, #059669 52%)",
    defaultTheme: "yellow-dark",
    defaultTemplate: "top-banner",
    defaultScrim: 0.56,
    svg: `<svg width="1280" height="720" viewBox="0 0 1280 720" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="vsLeft" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#991B1B"/>
      <stop offset="100%" stop-color="#EF4444"/>
    </linearGradient>
    <linearGradient id="vsRight" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#065F46"/>
      <stop offset="100%" stop-color="#10B981"/>
    </linearGradient>
  </defs>
  <polygon points="0,0 710,0 570,720 0,720" fill="url(#vsLeft)"/>
  <polygon points="710,0 1280,0 1280,720 570,720" fill="url(#vsRight)"/>
  <line x1="710" y1="0" x2="570" y2="720" stroke="#FFFFFF" stroke-width="18"/>
  <g stroke="#FFFFFF" stroke-width="26" stroke-linecap="round" opacity="0.9">
    <line x1="250" y1="360" x2="380" y2="490"/>
    <line x1="380" y1="360" x2="250" y2="490"/>
  </g>
  <polyline points="860,435 925,500 1055,350" fill="none" stroke="#FFFFFF" stroke-width="28" stroke-linecap="round" stroke-linejoin="round" opacity="0.95"/>
  <circle cx="640" cy="405" r="76" fill="#0B0B0F" stroke="#FFFFFF" stroke-width="10"/>
  <text x="640" y="428" fill="#FFE600" font-family="Impact, 'Arial Black', sans-serif" font-size="66" font-weight="900" text-anchor="middle">VS</text>
</svg>`,
  },
];

export const BACKDROP_SVG_MAP: Record<BackdropPreset, string> = Object.fromEntries(
  THUMBNAIL_BACKDROPS.map((b) => [b.id, b.svg])
) as Record<BackdropPreset, string>;

export function getBackdropDataUrl(preset: BackdropPreset): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(BACKDROP_SVG_MAP[preset])}`;
}

