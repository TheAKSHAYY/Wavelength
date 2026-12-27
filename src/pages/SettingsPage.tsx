import { useTheme, setTheme } from "../lib/theme";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Check,
  Cpu,
  Database,
  Globe,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sun,
  Trash2,
  User,
  Youtube,
  AlertCircle,
} from "lucide-react";
import { api } from "../lib/client";
import { useStore } from "../lib/store";
import { defaultLanguage, LANGUAGE_OPTIONS } from "../lib/language";
import StudioPlan from "../components/StudioPlan";

interface HealthResponse {
  ok: boolean;
  aiConfigured: boolean;
  preferredProvider: string | null;
  freellmapiBaseUrl?: string;
  activeModel: string | null;
  imageModel?: string | null;
  persistence: "neon" | "supabase" | "sqlite" | "unavailable";
  support?: { id: string; payee: string } | null;
  providers: {
    gemini: boolean;
    freellmapi: boolean;
    groq: boolean;
    openrouter: boolean;
    openai: boolean;
    youtube: boolean;
  };
}

export default function SettingsPage() {
  const { user, resetWorkspaceState } = useStore();
  const theme = useTheme();
  const [defaultLang, setDefaultLang] = useState(defaultLanguage);
  const [saved, setSaved] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [cleared, setCleared] = useState(false);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthError, setHealthError] = useState("");

  useEffect(() => {
    let active = true;
    api
      .get<HealthResponse>("/api/health")
      .then((res) => {
        if (!res?.providers || typeof res.persistence !== "string") throw new Error("Studio status is temporarily unavailable.");
        if (active) setHealth(res);
      })
      .catch((err) => {
        if (active) setHealthError(err instanceof Error ? err.message : "Could not reach backend health endpoint.");
      });
    return () => {
      active = false;
    };
  }, []);


  const handleSaveDefaults = () => {
    localStorage.setItem("wavelength_default_lang", defaultLang);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  const handleResetWorkspace = async () => {
    if (
      !window.confirm(
        "Reset all saved projects, scripts, ideas, and calendar entries in your account? This keeps your login and profile."
      )
    ) {
      return;
    }
    setClearing(true);
    try {
      await resetWorkspaceState();
      setCleared(true);
      setTimeout(() => setCleared(false), 2500);
    } finally {
      setClearing(false);
    }
  };

  const statusPill = (ok: boolean, label: string) => (
    <span
      style={{
        fontSize: 12,
        fontWeight: 600,
        padding: "4px 10px",
        borderRadius: "var(--radius-full)",
        background: ok ? "rgba(52, 211, 153, 0.12)" : "rgba(248, 113, 113, 0.12)",
        color: ok ? "var(--accent-mint)" : "var(--accent-red)",
        border: `1px solid ${ok ? "rgba(52, 211, 153, 0.3)" : "rgba(248, 113, 113, 0.3)"}`,
        display: "inline-flex",
        alignItems: "center",
        gap: 5,
      }}
    >
      {ok ? <ShieldCheck size={13} aria-hidden="true" /> : <AlertCircle size={13} aria-hidden="true" />}
      {label}
    </span>
  );

  return (
    <div className="page-enter" style={{ display: "flex", flexDirection: "column", gap: 20, maxWidth: 920 }}>
      <div>
        <div style={{ fontSize: 12, fontFamily: "var(--font-mono)", color: "var(--accent)", letterSpacing: "0.06em", textTransform: "uppercase", fontWeight: 600, marginBottom: 4 }}>
          System Preferences
        </div>
        <h1 style={{ fontFamily: "var(--font-display)", fontSize: "clamp(24px, 3vw, 31px)", fontWeight: 700, margin: 0 }}>
          Studio Settings
        </h1>
        <p style={{ color: "var(--text-secondary)", marginTop: 4, fontSize: 14 }}>
          Live backend integration status, appearance, and default language settings.
        </p>
      </div>

      {/* Quick link to profile */}
      <Link
        to="/profile"
        className="card"
        style={{
          padding: "16px 20px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          textDecoration: "none",
          color: "inherit",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div style={{ padding: 10, borderRadius: "var(--radius-sm)", background: "rgba(255, 107, 74, 0.12)", color: "var(--accent)" }}>
            <User size={20} aria-hidden="true" />
          </div>
          <div>
            <div style={{ fontSize: 15, fontWeight: 700, color: "var(--text-primary)" }}>Creator Profile</div>
            <div style={{ fontSize: 13, color: "var(--text-secondary)" }}>Edit your niche, audience, tone, YouTube channel ID, and password</div>
          </div>
        </div>
        <span style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, color: "var(--accent)", fontWeight: 600 }}>
          Manage <ArrowRight size={14} aria-hidden="true" />
        </span>
      </Link>

      <StudioPlan recipient={health?.support} />

      {/* Live backend & provider status */}
      <div className="card" style={{ padding: "clamp(16px, 3vw, 24px)", display: "flex", flexDirection: "column", gap: 16 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <div style={{ padding: 8, borderRadius: "var(--radius-sm)", background: "rgba(255, 107, 74, 0.12)", color: "var(--accent)" }}>
            <Cpu size={18} aria-hidden="true" />
          </div>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 15, fontWeight: 700 }}>Live Backend Status</div>
            <div style={{ fontSize: 13, color: "var(--text-secondary)" }}>Keys configured on the server. Availability depends on provider quota.</div>
          </div>
          {health && statusPill(health.aiConfigured, health.aiConfigured ? `Text · ${health.activeModel}` : "No AI Key Configured")}
        </div>

        {healthError && (
          <div style={{ color: "var(--accent-red)", fontSize: 13 }}>{healthError}</div>
        )}

        {health && (
          <>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 10 }}>
              {[
                { label: "Gemini", ok: health.providers.gemini },
                { label: "FreeLLMAPI", ok: health.providers.freellmapi },
                { label: "Groq", ok: health.providers.groq },
                { label: "OpenRouter", ok: health.providers.openrouter },
                { label: "OpenAI", ok: health.providers.openai },
                { label: "YouTube API", ok: health.providers.youtube },
              ].map((p) => (
                <div key={p.label} style={{ background: "var(--surface-2)", padding: 12, borderRadius: "var(--radius-sm)", border: "1px solid var(--border)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span style={{ fontSize: 13, fontWeight: 600 }}>{p.label}</span>
                  <span style={{ fontSize: 12, fontFamily: "var(--font-mono)", color: p.ok ? "var(--accent-mint)" : "var(--text-tertiary)" }}>
                    {p.ok ? "SET" : "OFF"}
                  </span>
                </div>
              ))}
            </div>

            <div
              style={{
                background: "var(--surface-2)",
                border: "1px solid var(--border)",
                borderRadius: "var(--radius-sm)",
                padding: "12px 14px",
                fontSize: 12.5,
                color: "var(--text-secondary)",
                lineHeight: 1.6,
              }}
            >
              <strong style={{ color: "var(--text-primary)" }}>Gemini thumbnails</strong>
              <p style={{overflowWrap:"anywhere"}}>
                {health.imageModel ? `Image model · ${health.imageModel}. The image quota is separate from text generation.` :
                  "Set GEMINI_API_KEY in the server .env and restart. Use GEMINI_IMAGE_MODEL to choose a supported image model."}
              </p>
              <Link to="/packaging" className="btn btn-secondary btn-sm">Open thumbnail editor</Link>
              <details style={{marginTop:12, overflowWrap:"anywhere"}}>
              <summary style={{cursor:"pointer"}}>Local FreeLLMAPI setup</summary>
              Never paste API keys into chat or source code. Add these lines to your local gitignored{" "}
              <code style={{ fontFamily: "var(--font-mono)" }}>.env</code> file (template in{" "}
              <code style={{ fontFamily: "var(--font-mono)" }}>.env.example</code>) and restart the backend:{" "}
              <code style={{ fontFamily: "var(--font-mono)", display: "block", marginTop: 6, color: "var(--select-ink)" }}>
                AI_PROVIDER=freellmapi · FREELLMAPI_BASE_URL={health.freellmapiBaseUrl || "http://localhost:3001/v1"} · FREELLMAPI_MODEL=auto · FREELLMAPI_API_KEY=&lt;your-key&gt;
              </code>
              </details>
            </div>
          </>
        )}

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 10 }}>
          <div style={{ background: "var(--surface-2)", padding: 14, borderRadius: "var(--radius-sm)", border: "1px solid var(--border)" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: "var(--text-secondary)", textTransform: "uppercase", fontWeight: 600 }}>
              <Youtube size={14} aria-hidden="true" /> Your Channel ID
            </div>
            <div style={{ fontFamily: "var(--font-mono)", fontSize: 13, fontWeight: 600, color: "var(--text-primary)", marginTop: 4 }}>
              {user?.youtube_channel_id || "Not configured"}
            </div>
          </div>
          <div style={{ background: "var(--surface-2)", padding: 14, borderRadius: "var(--radius-sm)", border: "1px solid var(--border)" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: "var(--text-secondary)", textTransform: "uppercase", fontWeight: 600 }}>
              <Database size={14} aria-hidden="true" /> Persistence Store
            </div>
            <div style={{ fontFamily: "var(--font-mono)", fontSize: 13, fontWeight: 600, color: "var(--text-primary)", marginTop: 4 }}>
              {health ? health.persistence.toUpperCase() : healthError ? "Unavailable" : "Checking…"}
            </div>
          </div>
        </div>
      </div>

      {/* Appearance & language */}
      <div className="card" style={{ padding: "clamp(16px, 3vw, 24px)", display: "flex", flexDirection: "column", gap: 16 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{ padding: 8, borderRadius: "var(--radius-sm)", background: "rgba(251, 191, 36, 0.12)", color: "var(--accent-amber)" }}>
            <Globe size={18} aria-hidden="true" />
          </div>
          <div>
            <div style={{ fontSize: 15, fontWeight: 700 }}>Display & Default Language</div>
            <div style={{ fontSize: 13, color: "var(--text-secondary)" }}>Used for new projects, ideas, titles, thumbnails and scripts on this device</div>
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 14 }}>
          <div>
            <label style={{ fontSize: 13, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 6, display: "block" }}>
              Dashboard Theme
            </label>
            <div style={{ display: "flex", gap: 8 }}>
              <button
                type="button"
                aria-pressed={theme === "dark"}
                onClick={() => setTheme("dark")}
                className={`btn ${theme === "dark" ? "btn-select" : "btn-secondary"}`}
                style={{ flex: 1, gap: 6 }}
              >
                <Moon size={14} aria-hidden="true" /> Dark
              </button>
              <button
                type="button"
                aria-pressed={theme === "light"}
                onClick={() => setTheme("light")}
                className={`btn ${theme === "light" ? "btn-select" : "btn-secondary"}`}
                style={{ flex: 1, gap: 6 }}
              >
                <Sun size={14} aria-hidden="true" /> Light
              </button>
            </div>
          </div>

          <div>
            <label style={{ fontSize: 13, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 6, display: "block" }}>
              Default output language
            </label>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {LANGUAGE_OPTIONS.map(({ value: lang, label }) => (
                <button
                  key={lang}
                  type="button"
                  aria-pressed={defaultLang === lang}
                  onClick={() => setDefaultLang(lang)}
                  className={`btn ${defaultLang === lang ? "btn-select" : "btn-secondary"}`}
                  style={{ flex: 1, padding: "8px 10px", fontSize: 13 }}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <button type="button" onClick={handleSaveDefaults} className="btn btn-primary" style={{ gap: 6 }}>
            {saved ? <Check size={14} color="var(--accent-mint)" aria-hidden="true" /> : <RefreshCw size={14} aria-hidden="true" />}
            {saved ? "Saved!" : "Save Defaults"}
          </button>
        </div>
      </div>

      {/* Reset server workspace */}
      <div className="card" style={{ padding: "clamp(16px, 3vw, 24px)", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 14 }}>
        <div>
          <div style={{ fontSize: 15, fontWeight: 700, color: "var(--text-primary)" }}>Reset Workspace Data</div>
          <div style={{ fontSize: 13, color: "var(--text-secondary)", marginTop: 2 }}>
            Clears your saved projects, scripts, ideas, and calendar on the server while keeping your account intact.
          </div>
        </div>
        <button
          type="button"
          onClick={() => void handleResetWorkspace()}
          disabled={clearing}
          className="btn btn-danger"
          style={{ gap: 6 }}
        >
          <Trash2 size={14} aria-hidden="true" />
          {cleared ? "Workspace Reset" : clearing ? "Resetting…" : "Reset Workspace"}
        </button>
      </div>
    </div>
  );
}

