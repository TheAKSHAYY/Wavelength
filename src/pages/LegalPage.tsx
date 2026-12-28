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
            minHeight: 32,
            padding: "4px 2px",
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
                ideas, and calendar entries) in the database configured for this deployment (Neon Postgres,
                Supabase Postgres, or local SQLite).
              </p>
            </section>
            <section>
              <h2 style={{ fontSize: 18, marginBottom: 8 }}>Cookies & sessions</h2>
              <p>
                Authentication uses a single strictly necessary httpOnly session cookie (<code>wl_token</code>).
                Theme, sidebar state, and default language preferences are stored locally in your browser.
                We do not store session tokens in localStorage or run third-party advertising trackers.
              </p>
            </section>
            <section>
              <h2 style={{ fontSize: 18, marginBottom: 8 }}>Third-party AI & image providers</h2>
              <p>
                When you invoke a studio generation endpoint, your prompt is sent server-side to the AI
                or image provider configured in this deployment (such as Google Gemini, FreeLLMAPI, Groq,
                OpenRouter, or OpenAI). For personalized suggestions, the text model also receives
                relevant settings such as your niche, target audience, tone and optional creator brief.
                Planning requests can include your upload goal. You can change or clear these defaults
                in Creator Profile. Keep sensitive information out of prompts and channel preferences.
              </p>
            </section>
            <section>
              <h2 style={{ fontSize: 18, marginBottom: 8 }}>Retention, export & deletion</h2>
              <p>
                You can export your profile and workspace JSON or permanently delete your account and
                associated workspace records at any time from Creator Profile → Security (password
                confirmation required). You can also reset workspace projects without deleting your
                account from Settings → Reset Workspace. Browser-cached thumbnail photos stay on your
                own device and clear on sign-out.
              </p>
            </section>
            <section>
              <h2 style={{ fontSize: 18, marginBottom: 8 }}>Operator contact</h2>
              <p>
                Publish your real legal entity name, postal/jurisdiction notice, and privacy contact
                email on this page before opening public registration.
              </p>
            </section>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 18, fontSize: 15, lineHeight: 1.7 }}>
            <section>
              <h2 style={{ fontSize: 18, marginBottom: 8 }}>Acceptable use & eligibility</h2>
              <p>
                Wavelength is a creative planning workspace. You must use the service lawfully and avoid
                submitting sensitive personal data, copyrighted material you lack rights to use, or
                harmful prompts. You are responsible for reviewing and fact-checking AI-generated scripts,
                titles, claims, and visuals before publishing them to YouTube or any other platform.
              </p>
            </section>
            <section>
              <h2 style={{ fontSize: 18, marginBottom: 8 }}>External API availability & usage limits</h2>
              <p>
                Generation features depend on configured third-party AI and YouTube API keys and their
                respective quotas. Wavelength enforces per-account daily safety limits and reports
                explicit errors when a provider is unavailable or rate-limited instead of substituting
                fabricated results.
              </p>
            </section>
            <section>
              <h2 style={{ fontSize: 18, marginBottom: 8 }}>No warranty</h2>
              <p>
                This software is provided as-is without guarantees of view counts, click-through rate
                improvements, or monetization outcomes.
              </p>
            </section>
            <section>
              <h2 style={{ fontSize: 18, marginBottom: 8 }}>Operator terms review</h2>
              <p>
                Prior to public commercial launch, add operator identity, governing law, age eligibility
                notice, and support contact details reviewed by qualified counsel.
              </p>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
