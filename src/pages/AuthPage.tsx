import { Creator, Envelope } from "../lib/studioIcons";
import FilmmakerScene from "../components/FilmmakerScene";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, Eye, EyeOff, Loader2, AudioLines } from "lucide-react";
import { useStore } from "../lib/store";
import { ApiError } from "../lib/client";

type Mode = "login" | "register";

const INTENT_LABELS: Record<string, { label: string; path: string }> = {
  packaging: { label: "Title & Thumbnail Studio", path: "/packaging" },
  shorts: { label: "Shorts Studio", path: "/shorts" },
  script: { label: "Script Studio", path: "/script" },
  research: { label: "Topic Research", path: "/research" },
  projects: { label: "Projects", path: "/projects" },
  analytics: { label: "Analytics", path: "/analytics" },
  calendar: { label: "Content Calendar", path: "/calendar" },
};

const PLAN_LABELS: Record<string, string> = {
  local: "Self-Hosted (BYO API keys)",
  creator: "Creator Studio (Free Early Access)",
  team: "Custom Deploy (Docker + Nginx)",
};

import "../styles/auth.css";

export default function AuthPage() {
  const { login, register } = useStore();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialMode: Mode = searchParams.get("mode") === "register" ? "register" : "login";
  const intentParam = (searchParams.get("intent") || "").toLowerCase();
  const activeIntent = INTENT_LABELS[intentParam];
  const planParam = (searchParams.get("plan") || "").toLowerCase();
  const activePlan = PLAN_LABELS[planParam];
  const topicParam = useMemo(() => (searchParams.get("topic") || "").trim().slice(0, 180), [searchParams]);

  const [mode, setMode] = useState<Mode>(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const urlMode = searchParams.get("mode");
    if (urlMode === "login" || urlMode === "register") {
      setMode(urlMode);
    }
  }, [searchParams]);

  const switchMode = (nextMode: Mode) => {
    if (submitting || nextMode === mode) return;
    setShowPassword(false);
    setMode(nextMode);
    setError("");
    const next = new URLSearchParams(searchParams);
    next.set("mode", nextMode);
    setSearchParams(next, { replace: true });
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError("");
    setSubmitting(true);
    try {
      if (mode === "register") {
        await register(email.trim(), password, name.trim());
      } else {
        await login(email.trim(), password);
      }
      const targetPath = activeIntent?.path || "/";
      navigate(targetPath, {
        replace: true,
        state: topicParam ? { topic: topicParam, title: topicParam } : undefined,
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong. Try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="entry-scene">
      <FilmmakerScene />
      <section className="entry-box">
        <Link className="entry-brand" to="/">
          <AudioLines size={26} /> Wavelength <ArrowLeft size={16} /> <span>Home</span>
        </Link>
        <h1>
          {mode === "register" ? (
            <>
              Create your <em>studio</em>
            </>
          ) : (
            <>
              Welcome <em>back</em>
            </>
          )}
        </h1>
        {(activeIntent || activePlan || topicParam) && (
          <div
            style={{
              marginBottom: 18,
              padding: "12px 14px",
              borderRadius: 12,
              border: "1px solid var(--select-border)",
              background: "var(--select-dim)",
              fontSize: 12.5,
              color: "var(--text)",
              lineHeight: 1.5,
            }}
          >
            <div style={{ fontWeight: 600, color: "var(--select-ink)", marginBottom: 2 }}>
              {activeIntent
                ? `Opening ${activeIntent.label} after sign-in`
                : activePlan
                  ? `Selected plan: ${activePlan}`
                  : "Topic queued for your studio"}
            </div>
            {topicParam && (
              <div style={{ color: "var(--text-secondary)", wordBreak: "break-word" }}>“{topicParam}”</div>
            )}
          </div>
        )}

        <div className="entry-tabs" role="group" aria-label="Authentication mode">
          {(["login", "register"] as Mode[]).map((m) => {
            const selected = mode === m;
            return (
              <button
                key={m}
                type="button"
                disabled={submitting}
                aria-pressed={selected}
                onClick={() => switchMode(m)}
                className="rounded-full px-4 py-2 text-sm font-semibold transition"
                style={{
                  minHeight: 40,
                  cursor: "pointer",
                  background: selected ? "var(--select-dim)" : "transparent",
                  border: selected ? "1px solid var(--select-border)" : "1px solid transparent",
                  color: selected ? "var(--select-ink)" : "var(--text-muted)",
                }}
              >
                {m === "login" ? "Log in" : "Create account"}
              </button>
            );
          })}
        </div>

        <form onSubmit={submit} className="entry-form" noValidate={false}>
          {mode === "register" && (
            <div>
              <label className="field-label" htmlFor="name">
                Name
              </label>
              <div className="entry-field">
                <Creator size={18} aria-hidden="true" />
                <input
                  id="name"
                  className="input"
                  placeholder="Your name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  autoComplete="name"
                />
              </div>
            </div>
          )}

          <div>
            <label className="field-label" htmlFor="email">
              Email
            </label>
            <div className="entry-field">
              <Envelope size={18} aria-hidden="true" />
              <input
                id="email"
                className="input"
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="email"
              />
            </div>
          </div>

          <div>
            <label className="field-label" htmlFor="password">
              Password
            </label>
            <div className="entry-field">
              <input
                id="password"
                className="input"
                type={showPassword ? "text" : "password"}
                placeholder={mode === "login" ? "Your password" : "At least 8 characters"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={8}
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                style={{ paddingRight: 44, paddingLeft: 14 }}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                style={{
                  position: "absolute",
                  right: 6,
                  top: "50%",
                  transform: "translateY(-50%)",
                  width: 32,
                  height: 32,
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  background: "transparent",
                  border: "none",
                  borderRadius: 6,
                  color: "var(--text-muted)",
                  cursor: "pointer",
                }}
              >
                {showPassword ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
              </button>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              aria-live="polite"
              style={{
                padding: "10px 12px",
                borderRadius: 8,
                border: "1px solid var(--accent-red-border)",
                background: "var(--accent-red-dim)",
                color: "var(--accent-red)",
                fontSize: 13,
                fontWeight: 500,
              }}
            >
              {error}
            </div>
          )}

          {mode === "register" && (
            <label style={{ display: "flex", gap: 8, fontSize: 13, lineHeight: 1.45, alignItems: "flex-start" }}>
              <input type="checkbox" required style={{ width: 18, height: 18, flexShrink: 0 }} />
              <span>I’m 18 or older and accept the <Link to="/terms" target="_blank">Terms</Link>.
                I’ve read the <Link to="/privacy" target="_blank">Privacy Policy</Link>.</span>
            </label>
          )}

          <button
            className="btn btn-primary w-full"
            type="submit"
            disabled={submitting}
            style={{ minHeight: 44, justifyContent: "center" }}
          >
            {submitting ? <Loader2 size={16} className="spin" aria-hidden="true" /> : null}
            {submitting ? "Opening your studio…" : mode === "login" ? "Log in" : "Create free account"}
          </button>

          {import.meta.env.DEV && mode === "login" && (
            <button
              type="button"
              className="btn btn-secondary w-full"
              onClick={() => {
                switchMode("login");
                setEmail("admin@wavelength.local");
                setPassword("password123");
              }}
              style={{ fontSize: "var(--text-xs, 12px)", minHeight: 40, justifyContent: "center" }}
            >
              Fill Local Dev Account
            </button>
          )}
        </form>
      </section>
    </main>
  );
}
