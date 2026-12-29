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
  activeModel: string | null;
  imageModel?: string | null;
  persistence: "neon" | "supabase" | "sqlite" | "unavailable";
  support?: { id: string; payee: string } | null;
  usage?: {
    day: string;
    textRequests: number;
    textLimit: number;
    imageRequests: number;
    imageLimit: number;
    tokensUsed: number;
    tokenLimit: number;
    dedupedRequests: number;
  };
  providers: {
    gemini: boolean;
    freellmapi: boolean;
    groq: boolean;
    openrouter: boolean;
    openai: boolean;
    youtube: boolean;
  };
}

import { enabled, setDiagnostics } from "../lib/diagnostics";

export default function SettingsPage() {
  const [diagnostics, setConsent] = useState(enabled);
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
      .get<HealthResponse>("/api/settings/status")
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
    try {
      localStorage.setItem("wavelength_default_lang", defaultLang);
    } catch {
      // Storage may be unavailable in restricted browsing contexts.
    }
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
        background: ok ? "var(--accent-mint-dim)" : "var(--accent-red-dim)",
        color: ok ? "var(--accent-mint)" : "var(--accent-red)",
        border: `1px solid ${ok ? "var(--accent-mint-border)" : "var(--accent-red-border)"}`,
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
    <div className="page-enter work-page settings-work" style={{ display: "flex", flexDirection: "column", gap: 20, maxWidth: 920 }}>
      <div>
        <div style={{ fontSize: 12, fontFamily: "var(--font-mono)", color: "var(--accent)", letterSpacing: "0.06em", textTransform: "uppercase", fontWeight: 600, marginBottom: 4 }}>
          System Preferences
        </div>
        <h1 style={{ fontFamily: "var(--font-display)", fontSize: "clamp(24px, 3vw, 31px)", fontWeight: 700, margin: 0 }}>
          Studio Settings
        </h1>
        <p style={{ color: "var(--text-secondary)", marginTop: 4, fontSize: 14 }}>
          Set your theme and language, manage your profile and check AI availability.
        </p>
      </div>

      {/* Appearance & language */}
      <div className="card" style={{ padding: "clamp(16px, 3vw, 24px)", display: "flex", flexDirection: "column", gap: 16 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{ padding: 8, borderRadius: "var(--radius-sm)", background: "var(--accent-amber-dim)", color: "var(--accent-amber)" }}>
            <Globe size={18} aria-hidden="true" />
          </div>
          <div>
            <h2>Appearance & language</h2>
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
          <div style={{ padding: 10, borderRadius: "var(--radius-sm)", background: "var(--accent-dim)", color: "var(--accent)" }}>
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
          <div style={{ padding: 8, borderRadius: "var(--radius-sm)", background: "var(--accent-dim)", color: "var(--accent)" }}>
            <Cpu size={18} aria-hidden="true" />
          </div>
          <div style={{ flex: 1 }}>
            <h2>AI & connected services</h2>
            <div style={{ fontSize: 13, color: "var(--text-secondary)" }}>Configured services can still reach their usage limits.</div>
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
              <strong style={{ color: "var(--text-primary)" }}>AI thumbnail backgrounds</strong>
              <p style={{ overflowWrap: "anywhere" }}>
                {health.imageModel
                  ? `AI image creation is enabled (${health.imageModel}). It uses a separate allowance from text writing.`
                  : "Upload your own photo or pick a free Studio background in Titles & thumbnails."}
              </p>
              <Link to="/packaging" className="btn btn-secondary btn-sm">Open thumbnail editor</Link>
              <details style={{ marginTop: 12, overflowWrap: "anywhere" }}>
                <summary style={{ cursor: "pointer" }}>Self-host setup (for workspace owners)</summary>
                Add provider credentials in your server environment file (see{" "}
                <code style={{ fontFamily: "var(--font-mono)" }}>.env.example</code>) and restart the server.
                Never paste keys into chat or browser code.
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
          {health?.usage && (() => {
            const u = health.usage;
            const rows = [
              { label: "Text generations", used: u.textRequests, limit: u.textLimit },
              { label: "AI thumbnails", used: u.imageRequests, limit: u.imageLimit },
              { label: "Tokens used", used: u.tokensUsed, limit: u.tokenLimit },
            ];
            return (
              <div style={{ background: "var(--surface-2)", padding: 14, borderRadius: "var(--radius-sm)", border: "1px solid var(--border)", gridColumn: "1 / -1", display: "grid", gap: 10 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <div style={{ fontSize: 12, color: "var(--text-secondary)", textTransform: "uppercase", fontWeight: 600 }}>
                    Daily AI Quota ({u.day})
                  </div>
                  <span style={{ fontSize: 11.5, color: "var(--text-muted)", fontFamily: "var(--font-mono)" }}>
                    Resets daily at 00:00 UTC · Deduped {u.dedupedRequests}
                  </span>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: 12 }}>
                  {rows.map((r) => {
                    const pct = r.limit > 0 ? Math.min(100, Math.round((r.used / r.limit) * 100)) : 0;
                    const atLimit = r.limit > 0 && r.used >= r.limit;
                    const nearLimit = r.limit > 0 && !atLimit && pct >= 80;
                    const barColor = atLimit ? "var(--accent-red)" : nearLimit ? "var(--accent-amber)" : "var(--accent)";
                    return (
                      <div key={r.label} style={{ display: "grid", gap: 6 }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 6, fontSize: 12.5 }}>
                          <span style={{ color: "var(--text-secondary)", fontWeight: 600 }}>{r.label}</span>
                          <span style={{ fontFamily: "var(--font-mono)", fontWeight: 600, color: atLimit ? "var(--accent-red)" : nearLimit ? "var(--accent-amber)" : "var(--text-primary)" }}>
                            {r.used.toLocaleString()}/{r.limit > 0 ? r.limit.toLocaleString() : "∞"}
                          </span>
                        </div>
                        <div
                          role="progressbar"
                          aria-label={r.label}
                          aria-valuenow={r.used}
                          aria-valuemin={0}
                          aria-valuemax={r.limit > 0 ? r.limit : r.used || 1}
                          style={{ height: 6, borderRadius: 999, background: "var(--surface-3)", overflow: "hidden" }}
                        >
                          <div style={{ height: "100%", width: `${pct}%`, borderRadius: 999, background: barColor, transition: "width 180ms ease" }} />
                        </div>
                        {(atLimit || nearLimit) && (
                          <span style={{ fontSize: 11, color: barColor, fontWeight: 600 }}>
                            {atLimit ? "Limit reached — resets at 00:00 UTC" : "Almost full"}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()}
        </div>
      </div>

      <section className="card" style={{ padding: "clamp(16px, 3vw, 24px)", display: "grid", gap: 12 }}>
        <h2>Feedback &amp; diagnostics</h2>
        <p style={{ margin: 0 }}>Where did you get stuck? Tell us which step you tried and what you expected.</p>
        <a className="btn btn-secondary btn-sm" style={{ justifySelf: "start" }}
          href="https://www.linkedin.com/in/akkshay-sharma/" target="_blank" rel="noopener noreferrer">
          Give feedback on LinkedIn ↗
        </a>
        <label style={{ display: "flex", gap: 10, alignItems: "center", minHeight: 44 }}>
          <input type="checkbox" checked={diagnostics} onChange={e=>setConsent(setDiagnostics(e.target.checked))} />
          Share basic usage and error counts from this browser
        </label>
        <small>Optional. Includes page speed ranges and plan actions. Excludes your prompts and project content. <Link to="/privacy">Privacy details</Link></small>
      </section>

      {/* Reset server workspace */}
      <div className="card reset-zone" style={{ padding: "clamp(16px, 3vw, 24px)", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 14 }}>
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

