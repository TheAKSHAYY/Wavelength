import { useEffect, useMemo, useState, useRef, type ChangeEvent } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Check,
  Download,
  Image as ImageIcon,
  Layers,
  Loader2,
  Monitor,
  Palette,
  RefreshCw,
  Save,
  Shield,
  Smartphone,
  Sparkles,
  Type,
  Upload,
  X,
} from "lucide-react";
import { ErrorBanner } from "../components/SharedUI";
import { ApiError, api } from "../lib/client";
import { fetchGeneratedImage, type GenerateImageResult } from "../lib/imageGenerator";
import { useTask } from "../lib/hooks";
import { useStore } from "../lib/store";
import { projectPreferences } from "../lib/creator";
import { defaultLanguage, LANGUAGE_OPTIONS, type OutputLanguage } from "../lib/language";
import "../styles/packaging.css";
import CreatorNote from "../components/CreatorNote";
import { initials } from "../lib/format";
import { CANONICAL_LABELS, isPlaceholderTopic } from "../lib/project";
import {
  getBackdropDataUrl,
  THUMBNAIL_BACKDROPS,
  type BackdropPreset,
  type ThumbnailTemplate,
  type ThumbnailTheme,
} from "../lib/thumbnailBackdrops";
import ProjectWorkflowBar from "../components/ProjectWorkflowBar";

interface TitleFormulaItem {
  framework: string;
  title: string;
  score: number;
  trigger: string;
}

interface TitleIntelligenceState {
  personalization?: { saved: number; typicalLength: number; preferred?: string; experiment?: { shape: string; samples: number; otherSamples: number } };
  recommendedTitle: string;
  whyRecommended: string;
  titles: TitleFormulaItem[];
}

const scenes = [
  ["Street food", "/covers/food.webp"],
  ["Tech", "/covers/tech.webp"],
  ["Travel", "/covers/travel.webp"],
  ["Finance", "/covers/finance.webp"],
  ["Filmmaking", "/covers/blue-hour.webp"],
  ["Sunset", "/covers/solar-drift.webp"],
];
function isScene(src?: string | null) {
  return scenes.some(([, url]) => url === src);
}
async function exportSource(src: string | null) {
  if (!src || !isScene(src)) return src || undefined;
  const response = await fetch(src);
  if (!response.ok) throw new Error("Could not load this photo. Please retry.");
  const blob = await response.blob();
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read the photo."));
    reader.readAsDataURL(blob);
  });
}

type EditorLayerTab = "background" | "text" | "layout";

const TEMPLATES: Array<{ id: ThumbnailTemplate; label: string; desc: string }> = [
  { id: "split-left", label: "Split Left", desc: "Huge left stack" },
  { id: "impact-corner", label: "Impact Corner", desc: "Bottom punch + bar" },
  { id: "top-banner", label: "Top Banner", desc: "Centered top hook" },
  { id: "pill-pop", label: "Pill Pop", desc: "Bordered badge pill" },
];

const THEMES: Array<{
  id: ThumbnailTheme;
  label: string;
  headline: string;
  secondary: string;
  accent: string;
  badgeBg: string;
  badgeFg: string;
  pillBg: string;
  pillBorder: string;
  stroke: string;
  isLight?: boolean;
}> = [
  {
    id: "yellow-dark",
    label: "Yellow / Dark",
    headline: "#FFE600",
    secondary: "#FFFFFF",
    accent: "#FFE600",
    badgeBg: "#FFE600",
    badgeFg: "#0B0B0F",
    pillBg: "rgba(11,11,15,0.92)",
    pillBorder: "#FFE600",
    stroke: "#000000",
  },
  {
    id: "coral-dark",
    label: "Coral / Dark",
    headline: "#FFFFFF",
    secondary: "#FFE4DE",
    accent: "#FF6B4A",
    badgeBg: "#FF6B4A",
    badgeFg: "#0B0B0F",
    pillBg: "#0B0B0F",
    pillBorder: "#FF6B4A",
    stroke: "#000000",
  },
  {
    id: "teal-dark",
    label: "Teal / Dark",
    headline: "#FFFFFF",
    secondary: "#5EEAD4",
    accent: "#2DD4BF",
    badgeBg: "#2DD4BF",
    badgeFg: "#0B0B0F",
    pillBg: "#0B0B0F",
    pillBorder: "#2DD4BF",
    stroke: "#000000",
  },
  {
    id: "crimson-white",
    label: "Crimson Punch",
    headline: "#FFFFFF",
    secondary: "#FFE600",
    accent: "#FFE600",
    badgeBg: "#0B0B0F",
    badgeFg: "#FFE600",
    pillBg: "#DC2626",
    pillBorder: "#FFFFFF",
    stroke: "#0B0B0F",
  },
  {
    id: "ink-light",
    label: "Ink / Light",
    headline: "#0B0B0F",
    secondary: "#DC2626",
    accent: "#FF4D2A",
    badgeBg: "#0B0B0F",
    badgeFg: "#FFE600",
    pillBg: "#FFE600",
    pillBorder: "#0B0B0F",
    stroke: "#FFFFFF",
    isLight: true,
  },
];

// Each A/B/C variant uses a VISUALLY DISTINCT scene backdrop, layout, and color palette.
const ABC_VARIANTS: Array<{
  id: string;
  label: string;
  backdrop: BackdropPreset;
  template: ThumbnailTemplate;
  theme: ThumbnailTheme;
  scrim: number;
  sampleHeadline: string;
  sampleBadge: string;
}> = [
  {
    id: "A",
    label: "A · Cobalt Finance",
    backdrop: "cobalt-chart",
    template: "split-left",
    theme: "yellow-dark",
    scrim: 0.72,
    sampleHeadline: "WHO PAYS ₹0?",
    sampleBadge: "UPI 2026",
  },
  {
    id: "B",
    label: "B · Coral Energy",
    backdrop: "coral-burst",
    template: "impact-corner",
    theme: "crimson-white",
    scrim: 0.48,
    sampleHeadline: "STOP DOING THIS",
    sampleBadge: "FIX IN 60S",
  },
  {
    id: "C",
    label: "C · Light Editorial",
    backdrop: "light-editorial",
    template: "split-left",
    theme: "ink-light",
    scrim: 0.25,
    sampleHeadline: "3X BETTER CTR",
    sampleBadge: "CASE STUDY",
  },
];

const QUICK_STARTERS: Array<{
  label: string;
  headline: string;
  badge: string;
  backdrop: BackdropPreset;
  template: ThumbnailTemplate;
  theme: ThumbnailTheme;
  scrim: number;
}> = [
  {
    label: "Finance",
    headline: "WHO PAYS ₹0?",
    badge: "UPI 2026",
    backdrop: "cobalt-chart",
    template: "split-left",
    theme: "yellow-dark",
    scrim: 0.72,
  },
  {
    label: "Hook Fix",
    headline: "STOP DOING THIS",
    badge: "MISTAKE",
    backdrop: "coral-burst",
    template: "impact-corner",
    theme: "crimson-white",
    scrim: 0.48,
  },
  {
    label: "Explainer",
    headline: "REAL TRUTH",
    badge: "EXPLAINED",
    backdrop: "light-editorial",
    template: "split-left",
    theme: "ink-light",
    scrim: 0.25,
  },
  {
    label: "Tech",
    headline: "BUILD IT FAST",
    badge: "STEP 1",
    backdrop: "teal-circuit",
    template: "split-left",
    theme: "teal-dark",
    scrim: 0.72,
  },
  {
    label: "Compare",
    headline: "OLD vs NEW",
    badge: "2026 TEST",
    backdrop: "red-green-vs",
    template: "top-banner",
    theme: "yellow-dark",
    scrim: 0.56,
  },
];

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

function shortHeadline(title: string) {
  const words = title.trim().split(/\s+/).slice(0, 3).join(" ").toUpperCase();
  return words.length <= 64 ? words : "";
}

function filename(title: string) {
  return (
    title
      .trim()
      .replace(/[^\p{L}\p{M}\p{N}_-]+/gu, "_")
      .toLowerCase() || "wavelength"
  );
}

function wrapPreviewLines(text: string, maxChars: number): string[] {
  const words = text.trim().toUpperCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  if (words.join(" ").length <= maxChars) return [words.join(" ")];
  const lines: string[] = [];
  let cur = "";
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const next = words[i + 1];
    const isNumUnit = /^\d+[KMB%]?$/.test(w) && next !== undefined && next.length <= 5;
    const cand = cur ? `${cur} ${w}` : w;
    if (cur && (cand.length > maxChars || (isNumUnit && `${cand} ${next}`.length > maxChars))) {
      lines.push(cur);
      cur = w;
      if (lines.length === 2) {
        cur = [w, ...words.slice(i + 1)].join(" ");
        break;
      }
    } else {
      cur = cand;
    }
  }
  if (cur) lines.push(cur);
  return lines.slice(0, 3);
}

// Use the same 1280×720 geometry and font metrics as server/routes/export.ts.
const TEXT_LAYOUTS = {
  "split-left": { wrap: 11, width: 720, max: 132 },
  "top-banner": { wrap: 22, width: 1150, max: 110 },
  "pill-pop": { wrap: 16, width: 960, max: 98 },
  "impact-corner": { wrap: 15, width: 980, max: 124 },
};

function fitPreview(text: string, tag: string, font: string, template: ThumbnailTemplate, textSize: number) {
  const layout = TEXT_LAYOUTS[template];
  let limit = layout.wrap;
  let lines = wrapPreviewLines(text, limit);
  while (lines.length === 3 && lines[2].length > limit) lines = wrapPreviewLines(text, ++limit);

  const devanagari = /\p{Script=Devanagari}/u;
  const hindi = devanagari.test(text);
  const hindiStack = "'Noto Sans Devanagari', 'Nirmala UI', Mangal, sans-serif";
  const stack = hindi ? hindiStack : `'${font}', Impact, 'Arial Black', 'Segoe UI Black', 'DejaVu Sans', sans-serif`;
  const badgeStack = devanagari.test(tag) ? hindiStack : "'Montserrat', 'Arial Black', 'Segoe UI Black', sans-serif";
  const tracking = hindi ? 0 : 2;
  const badgeTracking = devanagari.test(tag) ? 0 : 2;
  const ctx = document.createElement("canvas").getContext("2d");
  const measure = (line: string, family: string) => {
    if (!ctx) return line.length * 0.66;
    ctx.font = `900 100px ${family}`;
    return ctx.measureText(line).width / 100;
  };
  const widths = lines.map((line) => measure(line, stack));
  const spacing = lines.map((line) => line.length * tracking);
  const size = Math.floor(
    Math.min(layout.max, textSize, ...widths.map((width, i) => (layout.width - spacing[i]) / Math.max(1, width)))
  );
  return {
    lines,
    stack,
    size,
    tracking,
    badgeStack,
    badgeTracking,
    hindi,
    lineH: Math.ceil(size * (hindi ? 1.5 : 1.08)),
    baseline: Math.round(size * (hindi ? 1.12 : 0.86)),
    textWidth: Math.max(0, ...widths.map((width, i) => width * size + spacing[i])),
    badgeWidth: Math.max(122, Math.ceil(measure(tag, badgeStack) * 24 + tag.length * badgeTracking + 42)),
  };
}

/**
 * Container-query proportional 16:9 thumbnail preview matching Sharp's 1280x720 export
 * at desktop (~700px), home feed (320px), and mobile shelf (168px).
 */
function ThumbnailFrame({
  backgroundUrl,
  backdropPreset,
  objectPosition,
  template,
  theme,
  headline,
  badge,
  fontFamily,
  scrimOpacity,
  textSize,
  layoutZone = "bottom-left",
  showHeadline,
  showBadge,
  showSafeZone,
  showDuration = true,
}: {
  backgroundUrl: string | null;
  backdropPreset: BackdropPreset;
  objectPosition: "left" | "center" | "right";
  template: ThumbnailTemplate;
  theme: ThumbnailTheme;
  headline: string;
  badge: string;
  fontFamily: "Anton" | "Bebas Neue" | "Montserrat";
  scrimOpacity: number;
  textSize: number;
  layoutZone?: string;
  showHeadline: boolean;
  showBadge: boolean;
  showSafeZone?: boolean;
  showDuration?: boolean;
}) {
  const th = THEMES.find((t) => t.id === theme) || THEMES[0];
  const text = showHeadline ? headline : "";
  const tag = showBadge ? badge.trim().toUpperCase().replace(/\s+/g, " ") : "";
  const { lines, stack, size, tracking, lineH, baseline, textWidth, badgeWidth, badgeStack, badgeTracking, hindi } =
    useMemo(() => fitPreview(text, tag, fontFamily, template, textSize), [text, tag, fontFamily, template, textSize]);
  const hasOverlay = lines.length > 0 || Boolean(tag);
  const split = template === "split-left";
  const top = template === "top-banner";
  const pill = template === "pill-pop";
  const blockH = lines.length * lineH;
  const splitY = Math.round((720 - blockH - (tag ? 70 : 0)) / 2);
  const pillW = Math.max(250, badgeWidth, Math.ceil(textWidth + 72));
  const pillRight = layoutZone.includes("right");
  const pillTop = layoutZone.startsWith("top");
  const pillX = layoutZone === "top" ? (1280 - pillW) / 2 : pillRight ? 1216 - pillW : 64;
  const pillY = pillTop ? (tag ? 98 : 64) : 720 - (pillRight ? 116 : 64) - blockH - 40;
  const x = split ? 68 : top ? 640 : pill ? pillX + pillW / 2 : 86;
  const y = split ? splitY + (tag ? 70 : 0) : top ? (tag ? 98 : 42) : pill ? pillY + 20 : 654 - blockH;
  const badgeX = top ? 640 - badgeWidth / 2 : pill ? pillX : x;
  const badgeY = split ? splitY : top ? 28 : pill ? pillY - 62 : y - 68;
  const objPos =
    objectPosition === "left" ? "left center" : objectPosition === "right" ? "right center" : "center center";
  const src = backgroundUrl || getBackdropDataUrl(backdropPreset);
  const scrimRgb = th.isLight ? "255,255,255" : "5,5,8";
  return (
    <div
      style={{
        containerType: "inline-size",
        position: "relative",
        width: "100%",
        aspectRatio: "16 / 9",
        borderRadius: 8,
        overflow: "hidden",
        background: "#0B0B0F",
        border: "1px solid rgba(255,255,255,0.1)",
      }}
    >
      <img
        src={src}
        alt="Thumbnail background layer"
        style={{
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
          objectFit: "cover",
          objectPosition: backgroundUrl ? objPos : "center center",
          display: "block",
        }}
      />

      {hasOverlay && scrimOpacity > 0.12 && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            pointerEvents: "none",
            background:
              template === "split-left"
                ? `linear-gradient(90deg, rgba(${scrimRgb},${scrimOpacity}) 0%, rgba(${scrimRgb},${(scrimOpacity * 0.65).toFixed(2)}) 46%, rgba(${scrimRgb},0) 72%)`
                : top || (pill && pillTop)
                  ? `linear-gradient(180deg, rgba(${scrimRgb},${scrimOpacity}) 0%, rgba(${scrimRgb},0) 56%)`
                  : `linear-gradient(0deg, rgba(${scrimRgb},${scrimOpacity}) 0%, rgba(${scrimRgb},0) 62%)`,
          }}
        />
      )}

      {hasOverlay && (
        <svg
          viewBox="0 0 1280 720"
          style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }}
          fontWeight={900}
        >
          {split && <rect width={16} height={720} fill={th.accent} />}
          {top && <rect width={1280} height={12} fill={th.accent} />}
          {template === "impact-corner" && (
            <rect x={56} y={y - 6} width={14} height={blockH + 12} rx={4} fill={th.accent} />
          )}
          {pill && (
            <rect
              x={pillX}
              y={pillY}
              width={pillW}
              height={blockH + 40}
              rx={18}
              fill={th.pillBg}
              stroke={th.pillBorder}
              strokeWidth={6}
            />
          )}
          {tag && (
            <g transform={`translate(${badgeX} ${badgeY})`}>
              <rect width={badgeWidth} height={48} rx={8} fill={th.badgeBg} />
              <text
                x={badgeWidth / 2}
                y={33}
                textAnchor="middle"
                fontFamily={badgeStack}
                fontSize={24}
                letterSpacing={badgeTracking}
                fill={th.badgeFg}
              >
                {tag}
              </text>
            </g>
          )}
          <g fontFamily={stack} fontSize={size} letterSpacing={tracking} textAnchor={top || pill ? "middle" : "start"}>
            {lines.map((line, index) => {
              const secondary = split ? index > 0 && index === lines.length - 1 : !pill && index > 0;
              const stroke = Math.min(pill ? 8 : 9, Math.max(1, size * (hindi || th.isLight ? 0.04 : 0.08)));
              return (
                <g key={index} transform={`translate(${x} ${y + baseline + index * lineH})`}>
                  {!th.isLight && (
                    <text x={5} y={7} fill="#000" fillOpacity={0.72} aria-hidden="true">
                      {line}
                    </text>
                  )}
                  <text
                    fill={secondary ? th.secondary : th.headline}
                    stroke={th.stroke}
                    strokeWidth={stroke}
                    paintOrder="stroke"
                  >
                    {line}
                  </text>
                </g>
              );
            })}
          </g>
        </svg>
      )}

      {showSafeZone && (
        <div
          style={{
            position: "absolute",
            right: "1.2%",
            bottom: "1.8%",
            width: "16%",
            height: "15%",
            border: "1.5px dashed #FBBF24",
            background: "rgba(251, 191, 36, 0.2)",
            borderRadius: 4,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: "1.8cqw",
            fontFamily: "var(--font-mono)",
            color: "#FCD34D",
            fontWeight: 700,
          }}
        >
          SAFE
        </div>
      )}

      {showDuration && (
        <div
          style={{
            position: "absolute",
            right: "1.5%",
            bottom: "2.2%",
            background: "rgba(0,0,0,0.88)",
            color: "#FFFFFF",
            fontSize: "2.3cqw",
            fontWeight: 700,
            fontFamily: "var(--font-mono)",
            padding: "0.35cqw 0.9cqw",
            borderRadius: "0.5cqw",
          }}
        >
          12:45
        </div>
      )}
    </div>
  );
}

export default function PackagingPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, activeProject, updateProject, createProject, setCurrentProject } = useStore();
  const { audience, tone } = projectPreferences(user, activeProject);
  const state = (location.state || {}) as {
    title?: string;
    topic?: string;
    hook?: string;
    projectId?: string;
  };

  const rawInitial = state.topic || state.title || activeProject?.topic || activeProject?.title || "";
  const safeInitial = isPlaceholderTopic(rawInitial) ? "" : rawInitial;

  const [language, setLanguage] = useState<OutputLanguage>(() => activeProject?.language || defaultLanguage());
  const [currentIdea, setCurrentIdea] = useState(safeInitial);
  const [selectedTitle, setSelectedTitle] = useState(
    activeProject?.packaging?.selectedTitle || state.title || safeInitial
  );
  const hook = state.hook || "";

  const [titleData, setTitleData] = useState<TitleIntelligenceState | null>(() => {
    const saved = activeProject?.packaging;
    return saved?.titles?.length
      ? {
          titles: saved.titles,
          recommendedTitle: saved.recommendedTitle || saved.titles[0].title,
          whyRecommended: saved.whyRecommended || "",
        }
      : null;
  });
  const [thumbnailData, setThumbnailData] = useState<any>(null);
  const [generatedImageUrl, setGeneratedImageUrl] = useState<string | null>(null);
  const [uploadedPhotoUrl, setUploadedPhotoUrl] = useState<string | null>(() => {
    const saved = activeProject?.packaging?.renderedImageUrl;
    return saved && isScene(saved) ? saved : null;
  });
  const [variants, setVariants] = useState<string[]>([]);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [uploadError, setUploadError] = useState("");

  // Editable layer state — starts on a punchy, high-contrast YouTube thumbnail example (honestly labeled)
  const [layerTab, setLayerTab] = useState<EditorLayerTab>("background");
  const [template, setTemplate] = useState<ThumbnailTemplate>("split-left");
  const [theme, setTheme] = useState<ThumbnailTheme>("yellow-dark");
  const [backdropPreset, setBackdropPreset] = useState<BackdropPreset>("cobalt-chart");
  const [objectPosition, setObjectPosition] = useState<"left" | "center" | "right">("right");
  const [scrimOpacity, setScrimOpacity] = useState<number>(0.72);
  const [textSize, setTextSize] = useState<number>(112);
  const [overlayText, setOverlayText] = useState(
    activeProject?.packaging?.overlayText ?? (safeInitial ? shortHeadline(safeInitial) : "WHO PAYS ₹0?")
  );
  const [badgeText, setBadgeText] = useState(activeProject?.packaging?.overlayBadge ?? (safeInitial ? "" : "TEMPLATE"));
  const [selectedFont, setSelectedFont] = useState<"Anton" | "Bebas Neue" | "Montserrat">("Anton");
  const [showHeadline, setShowHeadline] = useState(true);
  const [showBadge, setShowBadge] = useState(true);
  const [showSafeZone, setShowSafeZone] = useState(false);
  const [aiHookOptions, setAiHookOptions] = useState<string[]>([]);
  const [previewMode, setPreviewMode] = useState<"desktop" | "mobile">("desktop");

  const fileInputRef = useRef<HTMLInputElement>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const titlesRef = useRef<HTMLElement>(null);
  const reveal = useRef<"preview" | "titles" | null>(null);

  const {
    loading: titlesLoading,
    error: titlesError,
    errorDetail: titlesErrorDetail,
    clearError: clearTitlesError,
    run: runTitles,
  } = useTask();
  const {
    loading: thumbLoading,
    error: thumbError,
    errorDetail: thumbErrorDetail,
    clearError: clearThumbError,
    run: runThumb,
  } = useTask();

  const step: "title" | "design" | "export" =
    location.hash === "#design" ? "design" : location.hash === "#export" ? "export" : "title";
  const stepHeading = useRef<HTMLHeadingElement>(null);
  const previousStep = useRef(step);
  function openStep(next: "title" | "design" | "export") {
    navigate(
      { pathname: location.pathname, search: location.search, hash: next === "title" ? "" : "#" + next },
      { state: location.state }
    );
  }
  useEffect(() => {
    if (previousStep.current === step) return;
    previousStep.current = step;
    stepHeading.current?.focus({ preventScroll: true });
    stepHeading.current?.closest(".package-page")?.scrollIntoView({ block: "start" });
  }, [step]);

  const image = useTask();
  const [imageEnabled, setImageEnabled] = useState(false);
  useEffect(() => {
    let active = true;
    api
      .get<{ imageModel?: string | null }>("/api/settings/status")
      .then(({ imageModel }) => {
        if (active) setImageEnabled(Boolean(imageModel));
      })
      .catch(() => {
        /* Keep the free editor available if status is unavailable. */
      });
    return () => {
      active = false;
    };
  }, []);
  const jpeg = useTask();
  const headlines = useTask();
  const busy = titlesLoading || thumbLoading || image.loading || jpeg.loading || headlines.loading;
  useEffect(() => {
    if (busy || !reveal.current) return;
    const target = reveal.current === "preview" ? previewRef.current : titlesRef.current;
    reveal.current = null;
    if (!titlesError && !thumbError && !image.error) target?.scrollIntoView({ block: "nearest" });
  }, [busy, image.error, thumbError, titlesError]);

  const activeTheme = THEMES.find((t) => t.id === theme) || THEMES[0];
  const activeBackgroundUrl = uploadedPhotoUrl || generatedImageUrl;

  const sourceLabel = uploadedPhotoUrl
    ? { text: isScene(uploadedPhotoUrl) ? "Studio photo" : "Uploaded photo", tone: "mint" as const }
    : generatedImageUrl
      ? { text: "Gemini image", tone: "teal" as const }
      : { text: "Template", tone: "amber" as const };

  const applyStarter = (st: (typeof QUICK_STARTERS)[number]) => {
    setUploadedPhotoUrl(null);
    setGeneratedImageUrl(null);
    setBackdropPreset(st.backdrop);
    setTemplate(st.template);
    setTheme(st.theme);
    setScrimOpacity(st.scrim);
    setOverlayText(st.headline);
    setBadgeText(st.badge);
    setShowHeadline(true);
    setShowBadge(true);
  };

  const selectBackdrop = (preset: BackdropPreset) => {
    const meta = THUMBNAIL_BACKDROPS.find((b) => b.id === preset);
    setUploadedPhotoUrl(null);
    setGeneratedImageUrl(null);
    setBackdropPreset(preset);
    if (meta) {
      setTheme(meta.defaultTheme);
      setTemplate(meta.defaultTemplate);
      setScrimOpacity(meta.defaultScrim);
    }
  };

  const changeTopic = (value: string) => {
    headlines.clearError();
    setCurrentIdea(value);
    setSelectedTitle(value);
    setTitleData(null);
    setThumbnailData(null);
    setAiHookOptions([]);
    clearTitlesError();
    clearThumbError();
    image.clearError();
    if (!activeBackgroundUrl || overlayText === shortHeadline(currentIdea)) {
      setOverlayText(shortHeadline(value));
      setBadgeText("");
    }
  };

  const changeLanguage = (value: OutputLanguage) => {
    if (value === language) return;
    headlines.clearError();
    setLanguage(value);
    setTitleData(null);
    setThumbnailData(null);
    setAiHookOptions([]);
    clearTitlesError();
    clearThumbError();
    image.clearError();
    if (activeProject) updateProject(activeProject.id, { language: value });
  };

  const titleRequest = useRef<AbortController | null>(null);
  const titleInput = useRef<HTMLInputElement>(null);
  useEffect(() => () => titleRequest.current?.abort(), []);

  const editManually = () => {
    titleRequest.current?.abort();
    clearTitlesError();
    requestAnimationFrame(() => titleInput.current?.focus());
  };

  const fetchTitleIntelligence = async (titlesOnly: boolean) => {
    const topic = currentIdea.trim();
    if (isPlaceholderTopic(topic)) return;
    if (titleRequest.current) return;
    const controller = new AbortController();
    titleRequest.current = controller;
    let recommended: string | undefined;
    await runTitles(async () => {
      const data = await api.post<{
        personalization?: TitleIntelligenceState["personalization"];
        titles: Array<{ framework: string; title: string; score: number; whyItWorks?: string }>;
      }>("/api/generate/title-intelligence", { topic, audience, tone, language }, controller.signal)
        .catch(error => {
          if (!controller.signal.aborted) throw error;
          return null;
        });
      if (!data || controller.signal.aborted) return;
      const first = data.titles?.[0];
      if (!first?.title?.trim()) throw new Error("No titles were returned. Try a more specific topic.");
      recommended = first.title;
      setTitleData({
        personalization: data.personalization,
        recommendedTitle: recommended,
        whyRecommended: first.whyItWorks || "",
        titles: data.titles.map((t) => ({
          framework: t.framework,
          title: t.title,
          score: t.score,
          trigger: t.whyItWorks || t.framework,
        })),
      });
      setSelectedTitle(recommended);
      setOverlayText(shortHeadline(recommended));
      if (badgeText === "TEMPLATE") setBadgeText("");
      if (titlesOnly) reveal.current = "titles";
      setThumbnailData(null);
      setAiHookOptions([]);
    });
    titleRequest.current = null;
    return recommended;
  };

  const suggestHeadlines = () =>
    headlines.run(async () => {
      const data = await api.post<{ hooks: string[] }>("/api/generate/thumbnail-hooks", {
        topic: currentIdea.trim(),
        title: selectedTitle.trim(),
        language,
        audience,
        tone,
      });
      if (!data.hooks?.length) throw new Error("No matching headlines returned. Try a different title.");
      setAiHookOptions(data.hooks);
    });

  const generateImage = async (prompt: string, negativePrompt?: string) => {
    await image.run(async () => {
      const result = await fetchGeneratedImage({
        prompt: prompt.slice(0, 1500),
        negativePrompt: negativePrompt?.slice(0, 800),
      });
      reveal.current = "preview";
      setUploadedPhotoUrl(null);
      setGeneratedImageUrl(result.imageUrl);
      setVariants((prev) => Array.from(new Set([result.imageUrl, ...prev])).slice(0, 3));
    });
  };

  const imagePrompt = (title: string) =>
    `Create a cinematic thumbnail for the video "${title}". Topic: ${currentIdea.trim()}. Leave space for an editable ${language} headline.`;

  const generateThumbnail = async (title: string, keepPhoto = false) => {
    const topic = currentIdea.trim() || title;
    if (isPlaceholderTopic(topic)) return;
    let prompt = imagePrompt(title);
    let negativePrompt: string | undefined;
    image.clearError();
    setThumbnailData(null);
    setAiHookOptions([]);
    await runThumb(async () => {
      const blueprint = await api.post<any>("/api/generate/thumbnail-intelligence", {
        title,
        topic,
        script: hook || undefined,
        audience,
        tone,
        language,
      });
      setThumbnailData(blueprint);
      const headline = blueprint.textStrategy?.overlayText || shortHeadline(title);
      setOverlayText(headline);
      setShowHeadline(true);
      if (badgeText === "TEMPLATE") setBadgeText("");
      if (blueprint.textStrategy?.fontFamily) setSelectedFont(blueprint.textStrategy.fontFamily);
      setAiHookOptions(blueprint.textStrategy?.suggestedHooks || [headline]);
      prompt = blueprint.enginePrompt || prompt;
      negativePrompt = blueprint.negativePrompt;
    });
    // Gemini can draw the topic even if the separate text service is unavailable.
    if (imageEnabled && !keepPhoto) await generateImage(prompt, negativePrompt);
  };

  const generatePackage = async () => {
    if (busy || isPlaceholderTopic(currentIdea)) return;
    const title = await fetchTitleIntelligence(false);
    if (!title) return;
    await generateThumbnail(title, Boolean(uploadedPhotoUrl));
    titlesRef.current?.scrollIntoView({ block: "nearest" });
  };

  const handlePhotoUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploadError("");
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      setUploadError("Please upload a PNG, JPEG, or WebP image.");
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setUploadError("Image must be 5 MB or smaller.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setUploadedPhotoUrl(reader.result);
        image.clearError();
      }
    };
    reader.onerror = () => setUploadError("Could not read image file.");
    reader.readAsDataURL(file);
  };

  const handleGenerateAIBackground = () =>
    generateImage(
      thumbnailData?.enginePrompt || imagePrompt(selectedTitle || currentIdea),
      thumbnailData?.negativePrompt
    );

  const handleGenerateVariations = async () => {
    const basePrompt = thumbnailData?.enginePrompt || imagePrompt(selectedTitle || currentIdea);
    await image.run(async () => {
      const results = await Promise.allSettled(
        ["Tight close-up with shallow depth of field", "Wide establishing shot with atmospheric depth"].map((style) =>
          fetchGeneratedImage({ prompt: basePrompt, style, negativePrompt: thumbnailData?.negativePrompt })
        )
      );
      const urls = results
        .filter((r): r is PromiseFulfilledResult<GenerateImageResult> => r.status === "fulfilled")
        .map((r) => r.value.imageUrl);
      if (urls.length) {
        setUploadedPhotoUrl(null);
        setVariants((prev) => Array.from(new Set([...urls, ...prev])).slice(0, 3));
        setGeneratedImageUrl(urls[0]);
      }
      const failed = results.find((r) => r.status === "rejected");
      if (failed?.status === "rejected") throw failed.reason;
    });
  };

  const handleSaveToProject = () => {
    const safeRenderedUrl =
      activeBackgroundUrl && !activeBackgroundUrl.startsWith("data:") ? activeBackgroundUrl : undefined;
    const packagingObj = {
      recommendedTitle: titleData?.recommendedTitle,
      whyRecommended: titleData?.whyRecommended,
      selectedTitle,
      titles: titleData?.titles,
      visualBlueprint: thumbnailData
        ? {
            subject: thumbnailData.visualStory?.primaryFocalSubject || "",
            visualMedium: thumbnailData.blueprint?.visualMedium || "",
            lightingScheme: thumbnailData.blueprint?.lightingScheme || "",
            cameraFraming: thumbnailData.blueprint?.cameraFraming || "",
            visualStyle: thumbnailData.blueprint?.visualStyle || "",
            environment: thumbnailData.blueprint?.environment || "",
            emotionalTone: thumbnailData.blueprint?.emotionalTone || "",
            composition: template,
            colorPalette: activeTheme.accent,
            enginePrompt: thumbnailData.enginePrompt || "",
            negativePrompt: thumbnailData.negativePrompt || "",
          }
        : undefined,
      renderedImageUrl: safeRenderedUrl,
      overlayText: showHeadline ? overlayText : "",
      overlayBadge: showBadge && badgeText ? badgeText : undefined,
    };

    if (activeProject) {
      updateProject(activeProject.id, {
        packaging: packagingObj,
        title: selectedTitle || activeProject.title,
        topic: currentIdea.trim() || activeProject.topic,
        language,
        status: activeProject.status === "Draft" ? "Packaged" : activeProject.status,
      });
    } else if (!isPlaceholderTopic(currentIdea || selectedTitle)) {
      const proj = createProject({
        title: selectedTitle || currentIdea,
        topic: currentIdea || selectedTitle,
        contentType: "Thumbnail",
        language,
        packaging: packagingObj,
        status: "Packaged",
      });
      setCurrentProject(proj.id);
    }
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 2600);
  };

  const handleDownloadBakedThumbnail = () =>
    jpeg.run(async () => {
      const data = await api.post<{ imageUrl?: string }>("/api/export/thumbnail", {
        imageUrl: await exportSource(activeBackgroundUrl),
        backdropPreset,
        overlayText: showHeadline ? overlayText : "",
        badgeText: showBadge ? badgeText : "",
        textSize,
        scrimOpacity,
        objectPosition,
        fontFamily: selectedFont,
        template,
        theme,
        layoutZone: thumbnailData?.textStrategy?.layoutZone || "bottom-left",
      });
      if (!data.imageUrl) throw new Error("Server returned an empty thumbnail export.");
      const a = document.createElement("a");
      a.href = data.imageUrl;
      a.download = `${filename(selectedTitle || overlayText)}_1280x720.jpg`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    });

  const handleDownloadCleanBg = () => {
    const src = activeBackgroundUrl || getBackdropDataUrl(backdropPreset);
    const a = document.createElement("a");
    a.href = src;
    const ext = src.startsWith("data:image/jpeg")
      ? "jpg"
      : src.startsWith("data:image/webp") || isScene(src)
        ? "webp"
        : activeBackgroundUrl
          ? "png"
          : "svg";
    a.download = `${filename(selectedTitle || backdropPreset)}_bg.${ext}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleNextStep = () => {
    handleSaveToProject();
    if (activeProject?.contentType === "Short") {
      navigate("/shorts", { state: { projectId: activeProject?.id, title: selectedTitle, topic: currentIdea, hook } });
    } else {
      navigate("/script", { state: { projectId: activeProject?.id, title: selectedTitle, topic: currentIdea, hook } });
    }
  };

  return (
    <div
      className="page-enter film-editor package-page"
      style={{ display: "flex", flexDirection: "column", gap: 20, maxWidth: 1280, margin: "0 auto", paddingBottom: 60 }}
    >
      <ProjectWorkflowBar
        currentPhase="packaging"
        onNextPhase={handleNextStep}
        nextPhaseLabel={
          activeProject?.contentType === "Short"
            ? `Next: ${CANONICAL_LABELS.shorts} →`
            : `Next: ${CANONICAL_LABELS.script} →`
        }
      />

      <header className="package-heading">
        <h1>{CANONICAL_LABELS.packaging}</h1>
        <button
          type="button"
          onClick={handleSaveToProject}
          disabled={busy || isPlaceholderTopic(currentIdea || selectedTitle)}
          className="btn btn-secondary btn-sm"
        >
          {savedSuccess ? <Check size={14} /> : <Save size={14} />}
          {savedSuccess ? "Saved to project" : "Save to project"}
        </button>
      </header>

      <nav aria-label="Thumbnail steps" className="pack-steps">
        {(["title", "design", "export"] as const).map((id, index) => (
          <button
            type="button"
            key={id}
            aria-current={step === id ? "step" : undefined}
            disabled={busy}
            onClick={() => openStep(id)}
          >
            <span>{index + 1}</span>
            {["Title", "Design", "Export"][index]}
          </button>
        ))}
      </nav>
      <div className="pack-guide">
        <div>
          <h2 tabIndex={-1} ref={stepHeading}>
            {step === "title"
              ? "Choose a video title"
              : step === "design"
                ? "Build your thumbnail"
                : "Check the final cover"}
          </h2>
          <p>
            {step === "title"
              ? "Write your own title or enter a topic for suggestions."
              : step === "design"
                ? "Choose a photo or backdrop, then edit the headline and layout."
                : "Check the mobile preview before downloading your JPEG."}
          </p>
        </div>
        {step === "design" ? (
          <div className="pack-jumps">
            <button
              type="button"
              className="btn btn-secondary pack-jump"
              onClick={() => document.getElementById("pack-tools")?.scrollIntoView({ block: "start" })}
            >
              Edit photo & text
            </button>
            <button type="button" disabled={busy} className="btn btn-primary" onClick={() => openStep("export")}>
              Review & export <ArrowRight size={16} />
            </button>
          </div>
        ) : step === "export" ? (
          <button type="button" className="btn btn-secondary" onClick={() => openStep("design")}>
            Edit design
          </button>
        ) : null}
      </div>
      {step === "title" && (
        <>
          <form
            className="card package-controls"
            onSubmit={(event) => {
              event.preventDefault();
              if (!busy) void fetchTitleIntelligence(true);
            }}
          >
            <div className="package-inputs">
              <label>
                Video idea
                <input
                  className="input"
                  value={currentIdea}
                  placeholder={
                    language === "Hindi" ? "जैसे, घर की चाय इतनी खास क्यों है?" : "What is your video about?"
                  }
                  onChange={(event) => changeTopic(event.target.value)}
                  maxLength={240}
                  disabled={busy}
                />
              </label>
              <label>
                Output language
                <select
                  className="input"
                  value={language}
                  disabled={busy}
                  onChange={(event) => changeLanguage(event.target.value as OutputLanguage)}
                >
                  {LANGUAGE_OPTIONS.map(({ value, label }) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="package-actions">
              <button type="submit" className="btn btn-primary" disabled={busy || isPlaceholderTopic(currentIdea)}>
                <Sparkles size={16} />
                {titlesLoading ? "Writing titles…" : titleData ? "Get new titles" : "Suggest titles"}
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={generatePackage}
                disabled={busy || isPlaceholderTopic(currentIdea)}
              >
                {imageEnabled && !uploadedPhotoUrl ? "Titles + AI thumbnail" : "Titles + photo headline"}
              </button>
              {titlesLoading && (
                <button type="button" className="btn btn-secondary" onClick={editManually}>
                  Stop waiting & edit
                </button>
              )}
            </div>
            <div role="status" className="package-status">
              {busy ? (
                <>
                  <Loader2 className="spin" size={15} />
                  {titlesLoading
                    ? "Checking your topic and title options…"
                    : thumbLoading
                      ? "Planning your thumbnail…"
                      : headlines.loading
                        ? "Writing headlines…"
                        : image.loading
                          ? "Gemini is creating your image…"
                          : "Preparing JPEG…"}
                </>
              ) : imageEnabled ? (
                <CreatorNote />
              ) : (
                <span>Use your own photo or choose a free background.</span>
              )}
            </div>
          </form>
          {titlesError && (
            <div role="alert" className="card package-controls">
              <strong>
                {titlesErrorDetail instanceof ApiError && titlesErrorDetail.status === 429
                  ? "Too many requests. Try again in a minute."
                  : titlesErrorDetail instanceof ApiError && titlesErrorDetail.status === 400
                    ? "Add a specific subject to your video idea."
                    : "Title suggestions couldn’t finish."}
              </strong>
              <span>Your text is still here. Edit it below or try again.</span>
              <div className="package-actions">
                <button type="button" className="btn btn-primary" onClick={editManually}>Edit my title</button>
                <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => fetchTitleIntelligence(true)}>Retry titles</button>
              </div>
            </div>
          )}
          {titleData && (
            <section className="card package-titles" ref={titlesRef}>
              <h2>Title ideas</h2>
              {titleData.personalization && (
                <small>
                  Based on {titleData.personalization.saved} saved titles · typically {titleData.personalization.typicalLength} characters.
                  {titleData.personalization.preferred && " Your usual style is a " + titleData.personalization.preferred + "."}
                  {titleData.personalization.experiment && " Try a " + titleData.personalization.experiment.shape + " title. Its median first-week CTR was higher in your entries (" + titleData.personalization.experiment.samples + " vs " + titleData.personalization.experiment.otherSamples + " videos)."}
                </small>
              )}
              <div>
                {titleData.titles.map((entry, index) => (
                  <button
                    type="button"
                    key={index}
                    aria-pressed={selectedTitle === entry.title}
                    disabled={busy}
                    onClick={() => {
                      setSelectedTitle(entry.title);
                      setOverlayText(shortHeadline(entry.title));
                      setAiHookOptions([]);
                      setThumbnailData(null);
                    }}
                  >
                    <small>{index === 0 ? "Suggested pick · " : ""}{entry.framework}</small>
                    <strong>{entry.title}</strong>
                    {selectedTitle === entry.title && entry.trigger !== entry.framework && <small>{entry.trigger}</small>}
                  </button>
                ))}
              </div>
            </section>
          )}

          <div className="card pack-choice">
            <label className="package-title">
              Your title · edit before designing
              <input
                ref={titleInput}
                className="input"
                value={selectedTitle}
                maxLength={240}
                disabled={busy}
                placeholder="Enter a video title"
                onChange={(event) => {
                  setSelectedTitle(event.target.value);
                  setOverlayText(shortHeadline(event.target.value));
                  if (badgeText === "TEMPLATE") setBadgeText("");
                  setThumbnailData(null);
                  setAiHookOptions([]);
                }}
              />
            </label>
            <button
              type="button"
              className="btn btn-primary"
              disabled={busy || !selectedTitle.trim()}
              onClick={() => openStep("design")}
            >
              Design thumbnail <ArrowRight size={16} />
            </button>
          </div>
        </>
      )}
      {thumbError && (
        <ErrorBanner
          detail={thumbErrorDetail}
          message={`Headline and image brief failed. ${thumbError}`}
          onRetry={busy ? undefined : () => generateThumbnail(selectedTitle || currentIdea, true)}
          onDismiss={clearThumbError}
        />
      )}
      {image.error && (
        <div>
          <ErrorBanner
            detail={image.errorDetail}
            message={`Gemini image failed. ${image.error}`}
            onRetry={busy ? undefined : handleGenerateAIBackground}
            onDismiss={image.clearError}
          />
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
            <button type="button" className="btn btn-secondary" onClick={() => fileInputRef.current?.click()}>
              Use my own photo
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                setLayerTab("text");
                image.clearError();
                requestAnimationFrame(() => document.getElementById("headline-options")?.focus());
              }}
            >
              Edit headline instead
            </button>
          </div>
        </div>
      )}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        onChange={handlePhotoUpload}
        hidden
      />
      {jpeg.error && (
        <ErrorBanner
          detail={jpeg.errorDetail}
          message={`JPEG export failed. ${jpeg.error}`}
          onRetry={busy ? undefined : handleDownloadBakedThumbnail}
          onDismiss={jpeg.clearError}
        />
      )}
      {uploadError && <ErrorBanner error={uploadError} onDismiss={() => setUploadError("")} />}

      {step !== "title" && (
        <div
          style={{ display: "grid", gap: 20, alignItems: "start" }}
          className={"grid-cols-1 film-columns pack-" + step}
        >
          {/* Left: Live 16:9 Canvas + Quick Style Starters + Distinct A/B/C Variants + Small-Size Check */}
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div className="card" style={{ padding: 18, display: "flex", flexDirection: "column", gap: 14 }}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 8,
                  flexWrap: "wrap",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <ImageIcon size={16} color="var(--select-ink)" aria-hidden="true" />
                  <span style={{ fontSize: 14.5, fontWeight: 700 }}>Thumbnail preview</span>
                  <span
                    style={{
                      fontFamily: "var(--font-mono)",
                      fontSize: 10.5,
                      fontWeight: 600,
                      padding: "2px 8px",
                      borderRadius: 5,
                      background:
                        sourceLabel.tone === "mint"
                          ? "var(--accent-mint-dim)"
                          : sourceLabel.tone === "teal"
                            ? "var(--select-dim)"
                            : "var(--accent-amber-dim)",
                      color:
                        sourceLabel.tone === "mint"
                          ? "var(--accent-mint)"
                          : sourceLabel.tone === "teal"
                            ? "var(--select-ink)"
                            : "var(--accent-amber)",
                      border: `1px solid ${
                        sourceLabel.tone === "mint"
                          ? "rgba(52,211,153,0.35)"
                          : sourceLabel.tone === "teal"
                            ? "var(--select-border)"
                            : "rgba(251,191,36,0.35)"
                      }`,
                    }}
                  >
                    {sourceLabel.text}
                  </span>
                </div>

                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  <button
                    type="button"
                    aria-pressed={showSafeZone}
                    onClick={() => setShowSafeZone((v) => !v)}
                    className={`btn btn-sm ${showSafeZone ? "btn-select" : "btn-secondary"}`}
                    style={{ gap: 4 }}
                  >
                    <Shield size={12} aria-hidden="true" /> Safe Zone
                  </button>
                  <div
                    style={{
                      display: "inline-flex",
                      background: "var(--surface-2)",
                      borderRadius: 8,
                      padding: 2,
                      border: "1px solid var(--border)",
                    }}
                  >
                    <button
                      type="button"
                      aria-pressed={previewMode === "desktop"}
                      onClick={() => setPreviewMode("desktop")}
                      className={`btn btn-sm ${previewMode === "desktop" ? "btn-select" : "btn-ghost"}`}
                      style={{
                        minHeight: 44,
                        padding: "4px 8px",
                        border: previewMode === "desktop" ? undefined : "none",
                      }}
                    >
                      <Monitor size={12} aria-hidden="true" /> Desktop
                    </button>
                    <button
                      type="button"
                      aria-pressed={previewMode === "mobile"}
                      onClick={() => setPreviewMode("mobile")}
                      className={`btn btn-sm ${previewMode === "mobile" ? "btn-select" : "btn-ghost"}`}
                      style={{
                        minHeight: 44,
                        padding: "4px 8px",
                        border: previewMode === "mobile" ? undefined : "none",
                      }}
                    >
                      <Smartphone size={12} aria-hidden="true" /> Phone
                    </button>
                  </div>
                </div>
              </div>

              <div
                className="yt-mockup-container"
                ref={previewRef}
                style={{
                  padding: previewMode === "mobile" ? 12 : 16,
                  maxWidth: previewMode === "mobile" ? 360 : "100%",
                  width: "100%",
                  margin: "0 auto",
                }}
              >
                <ThumbnailFrame
                  backgroundUrl={activeBackgroundUrl}
                  backdropPreset={backdropPreset}
                  objectPosition={objectPosition}
                  template={template}
                  theme={theme}
                  headline={overlayText}
                  badge={badgeText}
                  fontFamily={selectedFont}
                  scrimOpacity={scrimOpacity}
                  textSize={textSize}
                  layoutZone={thumbnailData?.textStrategy?.layoutZone}
                  showHeadline={showHeadline}
                  showBadge={showBadge}
                  showSafeZone={showSafeZone}
                />

                <div style={{ display: "flex", gap: 10, marginTop: 11 }}>
                  <div
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: "50%",
                      background: user?.avatar_color || "var(--accent)",
                      color: "#0B0B0F",
                      fontWeight: 700,
                      fontSize: 12,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      flexShrink: 0,
                    }}
                  >
                    {initials(user?.name || user?.channel_name || "Creator")}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        overflowWrap: "anywhere",
                        fontSize: previewMode === "mobile" ? 13 : 14.5,
                        fontWeight: 600,
                        color: "#f1f1f1",
                        lineHeight: 1.35,
                      }}
                    >
                      {selectedTitle || "Your video title"}
                    </div>
                    <div style={{ fontSize: 12, color: "#A8A8B8", marginTop: 2 }}>
                      {user?.channel_name || user?.name || "Your Channel"} · Preview
                    </div>
                  </div>
                </div>
              </div>

              {step === "export" && (
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 10,
                    flexWrap: "wrap",
                    paddingTop: 4,
                    borderTop: "1px solid var(--border)",
                  }}
                >
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <button
                      type="button"
                      onClick={handleDownloadBakedThumbnail}
                      disabled={busy}
                      className="btn btn-primary"
                      style={{ gap: 7 }}
                    >
                      {jpeg.loading ? <Loader2 size={15} className="spin" /> : <Download size={15} />}
                      Export 1280×720 JPEG
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadCleanBg}
                      className="btn btn-secondary btn-sm"
                      style={{ gap: 5 }}
                    >
                      <Download size={13} /> Background only
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={handleNextStep}
                    className="btn btn-secondary btn-sm"
                    style={{ gap: 6 }}
                  >
                    <span>
                      {activeProject?.contentType === "Short" ? CANONICAL_LABELS.shorts : CANONICAL_LABELS.script}
                    </span>
                    <ArrowRight size={13} />
                  </button>
                </div>
              )}
            </div>

            {step === "design" && (
              <details className="pack-presets">
                <summary>More templates & comparisons</summary>
                <div
                  className="card package-examples"
                  style={{ padding: 16, display: "flex", flexDirection: "column", gap: 14 }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                    <span
                      style={{
                        fontSize: 11,
                        fontFamily: "var(--font-mono)",
                        color: "var(--text-dim)",
                        textTransform: "uppercase",
                        marginRight: 4,
                      }}
                    >
                      Example templates
                    </span>
                    {QUICK_STARTERS.map((st) => {
                      const active = !activeBackgroundUrl && backdropPreset === st.backdrop;
                      return (
                        <button
                          key={st.label}
                          type="button"
                          aria-pressed={active}
                          onClick={() => applyStarter(st)}
                          className={`btn btn-sm ${active ? "btn-select" : "btn-secondary"}`}
                          style={{ fontSize: 11.5, padding: "4px 10px" }}
                        >
                          {st.label}
                        </button>
                      );
                    })}
                  </div>

                  <div
                    style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(175px, 1fr))", gap: 10 }}
                  >
                    {ABC_VARIANTS.map((v) => {
                      const selected = !activeBackgroundUrl && backdropPreset === v.backdrop && template === v.template;
                      return (
                        <button
                          key={v.id}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => {
                            setUploadedPhotoUrl(null);
                            setGeneratedImageUrl(null);
                            setBackdropPreset(v.backdrop);
                            setTemplate(v.template);
                            setTheme(v.theme);
                            setScrimOpacity(v.scrim);
                            if (!currentIdea) {
                              setOverlayText(v.sampleHeadline);
                              setBadgeText(v.sampleBadge);
                            }
                          }}
                          style={{
                            padding: 6,
                            borderRadius: 9,
                            background: selected ? "var(--select-dim)" : "var(--surface-2)",
                            border: selected ? "1.5px solid var(--select-border)" : "1px solid var(--border)",
                            cursor: "pointer",
                            textAlign: "left",
                            display: "flex",
                            flexDirection: "column",
                            gap: 6,
                          }}
                        >
                          <ThumbnailFrame
                            backgroundUrl={activeBackgroundUrl}
                            backdropPreset={v.backdrop}
                            objectPosition={objectPosition}
                            template={v.template}
                            theme={v.theme}
                            headline={currentIdea ? overlayText : v.sampleHeadline}
                            badge={currentIdea ? badgeText : v.sampleBadge}
                            fontFamily={selectedFont}
                            scrimOpacity={v.scrim}
                            textSize={textSize}
                            layoutZone={thumbnailData?.textStrategy?.layoutZone}
                            showHeadline={showHeadline}
                            showBadge={showBadge}
                          />
                          <span
                            style={{
                              fontSize: 11,
                              fontFamily: "var(--font-mono)",
                              fontWeight: 600,
                              color: selected ? "var(--select-ink)" : "var(--text-secondary)",
                            }}
                          >
                            {v.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 14,
                      paddingTop: 10,
                      borderTop: "1px solid var(--border)",
                      flexWrap: "wrap",
                    }}
                  >
                    <span
                      style={{
                        fontSize: 11,
                        fontFamily: "var(--font-mono)",
                        color: "var(--text-dim)",
                        textTransform: "uppercase",
                      }}
                    >
                      Mobile Shelf Check (168×94):
                    </span>
                    <div style={{ width: 168, flexShrink: 0 }}>
                      <ThumbnailFrame
                        backgroundUrl={activeBackgroundUrl}
                        backdropPreset={backdropPreset}
                        objectPosition={objectPosition}
                        template={template}
                        theme={theme}
                        headline={overlayText}
                        badge={badgeText}
                        fontFamily={selectedFont}
                        scrimOpacity={scrimOpacity}
                        textSize={textSize}
                        layoutZone={thumbnailData?.textStrategy?.layoutZone}
                        showHeadline={showHeadline}
                        showBadge={showBadge}
                      />
                    </div>
                    <span style={{ fontSize: 12, color: "var(--text-secondary)", lineHeight: 1.5, maxWidth: "34ch" }}>
                      Preview uses exact proportional scaling (<code>cqw</code>) so you can verify headline legibility
                      at 168px wide before exporting 1280×720.
                    </span>
                  </div>
                </div>
              </details>
            )}
          </div>

          {step === "design" && (
            <div className="package-tools" id="pack-tools">
              <button
                type="button"
                className="btn btn-secondary pack-jump"
                onClick={() => previewRef.current?.scrollIntoView({ block: "center" })}
              >
                View thumbnail ↑
              </button>
              <div className="card" style={{ padding: 18, display: "flex", flexDirection: "column", gap: 14 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <Layers size={15} color="var(--select-ink)" aria-hidden="true" />
                  <h2 style={{ fontSize: 15, fontWeight: 700, margin: 0 }}>Design tools</h2>
                </div>

                <div role="tablist" aria-label="Thumbnail editor layers" className="tabs" style={{ flexWrap: "wrap" }}>
                  {(
                    [
                      { id: "background", label: "Photo", icon: ImageIcon },
                      { id: "text", label: "Text", icon: Type },
                      { id: "layout", label: "Layout", icon: Palette },
                    ] as const
                  ).map((tab) => {
                    const Icon = tab.icon;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={layerTab === tab.id}
                        className={`tab ${layerTab === tab.id ? "active" : ""}`}
                        onClick={() => setLayerTab(tab.id)}
                        style={{
                          flex: "1 1 0",
                          justifyContent: "center",
                          fontSize: 12,
                          minHeight: 44,
                          whiteSpace: "normal",
                        }}
                      >
                        <Icon size={13} aria-hidden="true" />
                        <span>{tab.label}</span>
                      </button>
                    );
                  })}
                </div>

                {layerTab === "background" && (
                  <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="btn btn-secondary btn-sm"
                        style={{ flex: 1, gap: 6 }}
                      >
                        <Upload size={13} /> Upload Photo
                      </button>
                      {imageEnabled && (
                        <button
                          type="button"
                          onClick={handleGenerateAIBackground}
                          disabled={busy || isPlaceholderTopic(currentIdea || selectedTitle)}
                          className="btn btn-secondary btn-sm"
                          style={{ flex: 1, gap: 6 }}
                        >
                          {image.loading ? <Loader2 size={13} className="spin" /> : <Sparkles size={13} />}
                          Gemini background
                        </button>
                      )}
                    </div>

                    <strong>Free photos</strong>
                    <div className="scene-options">
                      {scenes.map(([label, url]) => (
                        <button
                          key={url}
                          type="button"
                          aria-pressed={uploadedPhotoUrl === url}
                          onClick={() => {
                            setUploadedPhotoUrl(url);
                            setGeneratedImageUrl(null);
                            setUploadError("");
                            image.clearError();
                            setObjectPosition("center");
                            setTemplate("split-left");
                            setScrimOpacity(0.54);
                          }}
                        >
                          <img src={url} width={160} height={90} alt="" loading="lazy" />
                          <span>{label}</span>
                        </button>
                      ))}
                    </div>
                    {uploadedPhotoUrl && (
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: 8,
                          fontSize: 12,
                          color: "var(--accent-mint)",
                        }}
                      >
                        <span>
                          {isScene(uploadedPhotoUrl)
                            ? "Studio photo selected"
                            : "Photo ready · Download before leaving"}
                        </span>
                        <button
                          type="button"
                          onClick={() => setUploadedPhotoUrl(null)}
                          className="btn btn-ghost btn-sm"
                          style={{ gap: 4 }}
                        >
                          <X size={12} /> Remove
                        </button>
                      </div>
                    )}

                    {activeBackgroundUrl && (
                      <div>
                        <span
                          style={{
                            display: "block",
                            fontSize: 11,
                            fontWeight: 700,
                            color: "var(--text-dim)",
                            textTransform: "uppercase",
                            marginBottom: 6,
                          }}
                        >
                          Focal Subject Position (keeps faces uncropped)
                        </span>
                        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 6 }}>
                          {(["left", "center", "right"] as const).map((pos) => (
                            <button
                              key={pos}
                              type="button"
                              aria-pressed={objectPosition === pos}
                              onClick={() => setObjectPosition(pos)}
                              className={`btn btn-sm ${objectPosition === pos ? "btn-select" : "btn-secondary"}`}
                            >
                              {pos.charAt(0).toUpperCase() + pos.slice(1)}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <div>
                      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                        <label
                          htmlFor="scrim-range"
                          style={{
                            fontSize: 11,
                            fontWeight: 700,
                            color: "var(--text-dim)",
                            textTransform: "uppercase",
                          }}
                        >
                          Darken background
                        </label>
                        <span style={{ fontSize: 11, fontFamily: "var(--font-mono)", color: "var(--text-secondary)" }}>
                          {Math.round(scrimOpacity * 100)}%
                        </span>
                      </div>
                      <input
                        id="scrim-range"
                        type="range"
                        min={0.1}
                        max={0.96}
                        step={0.02}
                        value={scrimOpacity}
                        onChange={(e) => setScrimOpacity(Number(e.target.value))}
                        style={{ width: "100%", accentColor: "var(--select)" }}
                      />
                    </div>

                    <div>
                      <span
                        style={{
                          display: "block",
                          fontSize: 11,
                          fontWeight: 700,
                          color: "var(--text-dim)",
                          textTransform: "uppercase",
                          marginBottom: 6,
                        }}
                      >
                        Illustrated backgrounds
                      </span>
                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                        {THUMBNAIL_BACKDROPS.map((b) => {
                          const active = !activeBackgroundUrl && backdropPreset === b.id;
                          return (
                            <button
                              key={b.id}
                              type="button"
                              aria-pressed={active}
                              onClick={() => selectBackdrop(b.id)}
                              style={{
                                padding: 4,
                                borderRadius: 8,
                                background: active ? "var(--select-dim)" : "var(--surface-2)",
                                border: active ? "2px solid var(--select)" : "1px solid var(--border)",
                                cursor: "pointer",
                                textAlign: "left",
                                display: "flex",
                                flexDirection: "column",
                                gap: 4,
                              }}
                            >
                              <img
                                src={getBackdropDataUrl(b.id)}
                                alt={`${b.label} template`}
                                style={{
                                  width: "100%",
                                  aspectRatio: "16 / 9",
                                  objectFit: "cover",
                                  borderRadius: 4,
                                  display: "block",
                                }}
                              />
                              <div
                                style={{
                                  padding: "0 3px 2px",
                                  display: "flex",
                                  justifyContent: "space-between",
                                  alignItems: "center",
                                  gap: 4,
                                }}
                              >
                                <span
                                  style={{
                                    fontSize: 11,
                                    fontWeight: 700,
                                    color: active ? "var(--select-ink)" : "var(--text-primary)",
                                  }}
                                >
                                  {b.label}
                                </span>
                                <span style={{ fontSize: 9.5, color: "var(--text-dim)" }}>{b.genre}</span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {variants.length > 0 && (
                      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 6 }}>
                        {variants.map((url, idx) => (
                          <button
                            key={url.slice(0, 64) + idx}
                            type="button"
                            aria-pressed={generatedImageUrl === url && !uploadedPhotoUrl}
                            onClick={() => {
                              setUploadedPhotoUrl(null);
                              setGeneratedImageUrl(url);
                            }}
                            style={{
                              padding: 0,
                              borderRadius: 6,
                              overflow: "hidden",
                              aspectRatio: "16 / 9",
                              border:
                                generatedImageUrl === url && !uploadedPhotoUrl
                                  ? "2px solid var(--select)"
                                  : "1px solid var(--border)",
                              cursor: "pointer",
                            }}
                          >
                            <img
                              src={url}
                              alt={`AI Variant ${idx + 1}`}
                              style={{ width: "100%", height: "100%", objectFit: "cover" }}
                            />
                          </button>
                        ))}
                      </div>
                    )}

                    {imageEnabled && (
                      <button
                        type="button"
                        onClick={handleGenerateVariations}
                        disabled={busy || isPlaceholderTopic(currentIdea || selectedTitle)}
                        className="btn btn-ghost btn-sm"
                        style={{ alignSelf: "flex-start", gap: 5 }}
                      >
                        <RefreshCw size={12} /> Generate 2 Gemini images
                      </button>
                    )}
                  </div>
                )}

                {layerTab === "text" && (
                  <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                    <div style={{ display: "flex", gap: 14, fontSize: 12.5, color: "var(--text-secondary)" }}>
                      <label style={{ display: "inline-flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
                        <input
                          type="checkbox"
                          checked={showHeadline}
                          onChange={(e) => setShowHeadline(e.target.checked)}
                        />
                        Show Headline
                      </label>
                      <label style={{ display: "inline-flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
                        <input type="checkbox" checked={showBadge} onChange={(e) => setShowBadge(e.target.checked)} />
                        Show Badge
                      </label>
                    </div>

                    <div>
                      <label
                        htmlFor="thumb-headline"
                        style={{
                          display: "block",
                          fontSize: 11,
                          fontWeight: 700,
                          color: "var(--text-dim)",
                          textTransform: "uppercase",
                          marginBottom: 4,
                        }}
                      >
                        Headline (2–4 punchy words work best)
                      </label>
                      <input
                        id="thumb-headline"
                        type="text"
                        className="input"
                        value={overlayText}
                        onChange={(e) => setOverlayText(e.target.value)}
                        placeholder="e.g. WHO PAYS ₹0?"
                        maxLength={64}
                        style={{ height: 40 }}
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="thumb-badge"
                        style={{
                          display: "block",
                          fontSize: 11,
                          fontWeight: 700,
                          color: "var(--text-dim)",
                          textTransform: "uppercase",
                          marginBottom: 4,
                        }}
                      >
                        Eyebrow Badge (Optional)
                      </label>
                      <input
                        id="thumb-badge"
                        type="text"
                        className="input"
                        value={badgeText}
                        onChange={(e) => setBadgeText(e.target.value)}
                        placeholder="e.g. 2026 or ₹0 FEE"
                        maxLength={24}
                        style={{ height: 38 }}
                      />
                    </div>

                    <div>
                      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                        <label
                          htmlFor="size-range"
                          style={{
                            fontSize: 11,
                            fontWeight: 700,
                            color: "var(--text-dim)",
                            textTransform: "uppercase",
                          }}
                        >
                          Headline Size
                        </label>
                        <span style={{ fontSize: 11, fontFamily: "var(--font-mono)", color: "var(--text-secondary)" }}>
                          {textSize}px
                        </span>
                      </div>
                      <input
                        id="size-range"
                        type="range"
                        min={64}
                        max={132}
                        step={2}
                        value={textSize}
                        onChange={(e) => setTextSize(Number(e.target.value))}
                        style={{ width: "100%", accentColor: "var(--select)" }}
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="font-picker"
                        style={{
                          display: "block",
                          fontSize: 11,
                          fontWeight: 700,
                          color: "var(--text-dim)",
                          textTransform: "uppercase",
                          marginBottom: 4,
                        }}
                      >
                        Display Font
                      </label>
                      <select
                        id="font-picker"
                        className="input"
                        value={selectedFont}
                        onChange={(e) => setSelectedFont(e.target.value as "Anton" | "Bebas Neue" | "Montserrat")}
                        style={{ height: 38, fontSize: 13 }}
                      >
                        <option value="Anton">Anton (Ultra Bold)</option>
                        <option value="Bebas Neue">Bebas Neue (Condensed)</option>
                        <option value="Montserrat">Montserrat (Modern Heavy)</option>
                      </select>
                    </div>

                    <button
                      type="button"
                      id="headline-options"
                      className="btn btn-secondary"
                      onClick={suggestHeadlines}
                      disabled={busy || isPlaceholderTopic(currentIdea || selectedTitle)}
                    >
                      <Sparkles size={15} /> {headlines.loading ? "Writing…" : "Suggest headlines"}
                    </button>
                    {headlines.error && (
                      <ErrorBanner
                        detail={headlines.errorDetail}
                        error={headlines.error}
                        onDismiss={headlines.clearError}
                      />
                    )}
                    {aiHookOptions.length > 0 && (
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                        {aiHookOptions.map((hk, i) => (
                          <button
                            key={`${hk}-${i}`}
                            type="button"
                            onClick={() => {
                              setOverlayText(hk);
                              setShowHeadline(true);
                            }}
                            className={`btn btn-sm ${overlayText === hk ? "btn-select" : "btn-secondary"}`}
                            style={{ fontSize: 14, whiteSpace: "normal", overflowWrap: "anywhere", minHeight: 40 }}
                          >
                            {hk}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {layerTab === "layout" && (
                  <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                    <div>
                      <span
                        style={{
                          display: "block",
                          fontSize: 11,
                          fontWeight: 700,
                          color: "var(--text-dim)",
                          textTransform: "uppercase",
                          marginBottom: 6,
                        }}
                      >
                        Composition Template
                      </span>
                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
                        {TEMPLATES.map((tpl) => (
                          <button
                            key={tpl.id}
                            type="button"
                            aria-pressed={template === tpl.id}
                            onClick={() => setTemplate(tpl.id)}
                            className={`btn btn-sm ${template === tpl.id ? "btn-select" : "btn-secondary"}`}
                            style={{
                              flexDirection: "column",
                              height: "auto",
                              alignItems: "flex-start",
                              padding: "8px 10px",
                              gap: 2,
                            }}
                          >
                            <span>{tpl.label}</span>
                            <span style={{ fontSize: 10, fontWeight: 400, opacity: 0.8 }}>{tpl.desc}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <span
                        style={{
                          display: "block",
                          fontSize: 11,
                          fontWeight: 700,
                          color: "var(--text-dim)",
                          textTransform: "uppercase",
                          marginBottom: 6,
                        }}
                      >
                        High-Contrast Color Theme
                      </span>
                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
                        {THEMES.map((th) => (
                          <button
                            key={th.id}
                            type="button"
                            aria-pressed={theme === th.id}
                            onClick={() => setTheme(th.id)}
                            className={`btn btn-sm ${theme === th.id ? "btn-select" : "btn-secondary"}`}
                            style={{ justifyContent: "flex-start", gap: 7 }}
                          >
                            <span
                              style={{
                                width: 11,
                                height: 11,
                                borderRadius: "50%",
                                background: th.isLight ? "#FFFFFF" : th.accent,
                                border: th.isLight ? "2px solid #0B0B0F" : "none",
                                flexShrink: 0,
                              }}
                            />
                            {th.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
