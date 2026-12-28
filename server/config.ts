import dotenv from "dotenv";
dotenv.config();

const DEFAULT_JWT_SECRET = "dev-only-secret-change-me";

function parseList(value: string | undefined, fallback: string[]): string[] {
  const parsed = (value || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return parsed.length > 0 ? parsed : fallback;
}

const isProduction = process.env.NODE_ENV === "production";

export type AIProviderName = "gemini" | "freellmapi" | "groq" | "openrouter" | "openai";

function parsePreferredProvider(value: string | undefined): AIProviderName | "" {
  const norm = (value || "").trim().toLowerCase();
  if (
    norm === "gemini" ||
    norm === "freellmapi" ||
    norm === "groq" ||
    norm === "openrouter" ||
    norm === "openai"
  ) {
    return norm;
  }
  return "";
}

export function freeLLMEndpoint(value: string | undefined, onVercel: boolean) {
  const base = value?.trim() || (onVercel ? "" : "http://localhost:3001/v1");
  if (!onVercel) return base;
  try {
    const url = new URL(base);
    const host = url.hostname.replace(/\.$/, "");
    if (url.protocol !== "https:" || /(^|\.)localhost$|^127\.|^0\.0\.0\.0$|^\[::1?\]$/i.test(host)) return "";
    return base;
  } catch {
    return "";
  }
}

const freeBase = freeLLMEndpoint(process.env.FREELLMAPI_BASE_URL, Boolean(process.env.VERCEL));
const preferred = parsePreferredProvider(process.env.AI_PROVIDER);
export const config = {
  port: Number(process.env.PORT || 4180),
  preferredProvider: !freeBase && preferred === "freellmapi" ? "" : preferred,
  freellmapiApiKey: freeBase ? process.env.FREELLMAPI_API_KEY?.trim() || "" : "",
  freellmapiBaseUrl: freeBase,
  freellmapiModel: process.env.FREELLMAPI_MODEL || "auto",
  openaiApiKey: process.env.OPENAI_API_KEY || "",
  openaiModel: process.env.OPENAI_MODEL || "gpt-4o-mini",
  openaiBaseUrl: process.env.OPENAI_BASE_URL || "https://api.openai.com/v1",
  geminiApiKey: process.env.GEMINI_API_KEY?.trim() || process.env.GEMINI_TEXT_API_KEY?.trim() || "",
  geminiImageModel: process.env.GEMINI_TEXT_API_KEY?.trim() && !process.env.GEMINI_API_KEY?.trim()
    ? "" : process.env.GEMINI_IMAGE_MODEL?.trim() || "gemini-3.1-flash-lite-image",
  geminiModel: process.env.GEMINI_MODEL?.trim() || "gemini-3.1-flash-lite",
  groqApiKey: process.env.GROQ_API_KEY || "",
  groqModel: process.env.GROQ_MODEL || "llama-3.3-70b-versatile",
  openrouterApiKey: process.env.OPENROUTER_API_KEY || "",
  openrouterModel: process.env.OPENROUTER_MODEL || "meta-llama/llama-3.3-70b-instruct:free",
  jwtSecret: process.env.JWT_SECRET || DEFAULT_JWT_SECRET,
  jwtExpiresIn: "7d",
  corsOrigins: parseList(process.env.CORS_ORIGIN, isProduction ? [] : [
    "http://localhost:5173",
    "http://localhost:5174",
    "http://127.0.0.1:5173",
    "http://127.0.0.1:5174",
  ]),
  apiToken: process.env.API_TOKEN || "",
  dbPath: process.env.DB_PATH || "./data/wavelength.db",
  youtubeApiKey: process.env.YOUTUBE_API_KEY || "",
  youtubeChannelId: process.env.YOUTUBE_CHANNEL_ID || "",
  neonUrl: process.env.NODE_ENV === "test" ? "" : process.env.DATABASE_URL || "",
  supabaseUrl: process.env.SUPABASE_URL || "",
  // Service role key only — backend must never fall back to anon key with hardened RLS.
  supabaseServiceRoleKey: process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || "",
  cookieSecure: isProduction || process.env.COOKIE_SECURE === "true",
  isProduction,
  publicAppUrl: process.env.PUBLIC_APP_URL || "",
};

export function assertProductionConfig(): void {
  if (!config.isProduction) return;
  if (config.jwtSecret === DEFAULT_JWT_SECRET || config.jwtSecret.length < 32) {
    throw new Error(
      "FATAL: JWT_SECRET must be set to a random string of at least 32 characters in production."
    );
  }
}
