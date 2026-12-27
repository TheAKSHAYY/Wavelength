import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

export default function LegalPage({ kind }: { kind: "privacy" | "terms" }) {
  const isPrivacy = kind === "privacy";

  return (
    <div
      style={{
        minHeight: "100vh",
        background: "var(--bg)",
        color: "var(--text-primary)",
        padding: "clamp(24px, 5vw, 64px) 24px",
      }}
    >
      <div style={{ maxWidth: 760, margin: "0 auto", display: "flex", flexDirection: "column", gap: 24 }}>
        <Link
          to="/"
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 8,
            fontSize: 14,
            color: "var(--text-secondary)",
            width: "fit-content",
          }}
        >
          <ArrowLeft size={16} aria-hidden="true" />
          Back to Wavelength
        </Link>

        <h1 style={{ fontFamily: "var(--font-display)", fontSize: "clamp(28px, 4vw, 40px)", margin: 0 }}>
          {isPrivacy ? "Privacy Policy" : "Terms of Use"}
        </h1>

        <p style={{ color: "var(--text-secondary)", fontSize: 14 }}>
          Last updated: December 2026
        </p>

        {isPrivacy ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 18, fontSize: 15, lineHeight: 1.7 }}>
            <section>
              <h2 style={{ fontSize: 18, marginBottom: 8 }}>What Wavelength stores</h2>
              <p>
                Wavelength stores your account email, display name, hashed password (scrypt), optional
                channel profile metadata, and the workspace data you create (projects, scripts, saved
                ideas, and calendar entries) in the database configured for this deployment (SQLite or
                Supabase Postgres).
              </p>
            </section>
            <section>
              <h2 style={{ fontSize: 18, marginBottom: 8 }}>Cookies & sessions</h2>
              <p>
                Authentication uses a single httpOnly session cookie (<code>wl_token</code>). We do not
                store session tokens in localStorage or run third-party advertising trackers.
              </p>
            </section>
            <section>
              <h2 style={{ fontSize: 18, marginBottom: 8 }}>Third-party AI & image providers</h2>
              <p>
                When you invoke a studio generation endpoint, your prompt is sent server-side to the AI
                or image provider configured in this deployment (such as Google Gemini, Groq, OpenRouter,
                or OpenAI). For personalized suggestions, the text model also receives
                relevant settings such as your niche, target audience, tone and optional creator brief. Planning requests can include your
                upload goal. You can change or clear these defaults in Creator Profile. Keep sensitive information
                out of prompts and channel preferences.
              </p>
            </section>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 18, fontSize: 15, lineHeight: 1.7 }}>
            <section>
              <h2 style={{ fontSize: 18, marginBottom: 8 }}>Acceptable use</h2>
              <p>
                Wavelength is a creative planning workspace. You are responsible for reviewing and
                fact-checking AI-generated scripts, titles, claims, and visuals before publishing them
                to YouTube or any other platform.
              </p>
            </section>
            <section>
              <h2 style={{ fontSize: 18, marginBottom: 8 }}>External API availability</h2>
              <p>
                Generation features depend on configured third-party AI and YouTube API keys and their
                respective quotas. When a provider is unavailable or rate-limited, Wavelength reports
                an explicit error instead of substituting fabricated results.
              </p>
            </section>
            <section>
              <h2 style={{ fontSize: 18, marginBottom: 8 }}>No warranty</h2>
              <p>
                This software is provided as-is without guarantees of view counts, click-through rate
                improvements, or monetization outcomes.
              </p>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
