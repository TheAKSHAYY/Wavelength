import { useState } from "react";
import { RotateCcw } from "lucide-react";
import { Link } from "react-router-dom";
import { useStore } from "../lib/store";
import type { Project } from "../types";

function ResultForm({ project }: { project: Project }) {
  const { updateProject } = useStore();
  const title = project.packaging!.selectedTitle!;
  const previous = project.firstWeek;
  const saved = previous?.title === title && previous.language === project.language ? previous : undefined;
  const [impressions, setImpressions] = useState(String(saved?.impressions ?? ""));
  const [ctr, setCtr] = useState(String(saved?.ctr ?? ""));
  return (
    <form
      style={{ display: "flex", gap: 12, alignItems: "end", flexWrap: "wrap" }}
      onSubmit={(event) => {
        event.preventDefault();
        updateProject(project.id, {
          firstWeek: { title, language: project.language, impressions: Number(impressions), ctr: Number(ctr) },
        });
      }}
    >
      <label>
        Impressions
        <input
          className="input"
          type="number"
          min={1}
          max={Number.MAX_SAFE_INTEGER}
          required
          value={impressions}
          onChange={(e) => setImpressions(e.target.value)}
        />
      </label>
      <label>
        Impressions CTR (%)
        <input
          className="input"
          type="number"
          min={0}
          max={100}
          step="any"
          required
          value={ctr}
          onChange={(e) => setCtr(e.target.value)}
        />
      </label>
      <button className="btn btn-primary" type="submit">
        {saved ? "Update result" : "Add result"}
      </button>
      {previous && (
        <button
          className="btn"
          type="button"
          onClick={() => {
            updateProject(project.id, { firstWeek: undefined });
            setImpressions("");
            setCtr("");
          }}
        >
          Remove result
        </button>
      )}
      <small style={{ width: "100%" }} role="status">
        {saved
          ? "Recorded for this title · " + saved.impressions + " impressions · " + saved.ctr + "% CTR"
          : previous
            ? "Title or language changed. The previous result is excluded."
            : "Only enter results for the published title shown above."}
      </small>
    </form>
  );
}

export default function CreatorLearning() {
  const { user, state, setState } = useStore();
  const clearedAtMs = state.creatorDna?.clearedAt ? Date.parse(state.creatorDna.clearedAt) || 0 : 0;
  const projects = state.projects.filter((p) => p.packaging?.selectedTitle?.trim() && p.language);
  const eligibleProjects = projects.filter((p) => {
    if (clearedAtMs === 0) return true;
    return (Date.parse(p.updatedAt) || 0) > clearedAtMs;
  });
  const [id, choose] = useState("");
  const [clearedMsg, setClearedMsg] = useState("");
  const project = projects.find((p) => p.id === id) ?? projects[0];
  const enabled = state.creatorLearning !== false;

  const countsByLang = new Map<string, Set<string>>();
  for (const p of eligibleProjects) {
    const lang = p.language || "English";
    const key = (p.packaging?.selectedTitle || "").normalize("NFC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, "");
    if (!key) continue;
    if (!countsByLang.has(lang)) countsByLang.set(lang, new Set());
    countsByLang.get(lang)!.add(key);
  }
  const activeLanguages = [...countsByLang.entries()].filter(([, set]) => set.size >= 3);

  const preferredVocab = state.creatorDna?.preferredVocab || "";
  const avoidPhrases = state.creatorDna?.avoidPhrases || "";

  const handleClearLearned = () => {
    setState((prev) => ({
      ...prev,
      creatorDna: {
        ...prev.creatorDna,
        clearedAt: new Date().toISOString(),
      },
    }));
    setClearedMsg("Learned history patterns cleared. Your projects were kept safe.");
  };

  return (
    <section className="card" style={{ display: "grid", gap: 16, padding: 20, minWidth: 0 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
        <div>
          <h2 style={{ fontSize: 18, margin: 0 }}>Creator DNA &amp; history personalization</h2>
          <small style={{ color: "var(--text-muted)" }}>
            Separates what you state, what is learned from saved edits, and any CTR you enter yourself.
          </small>
        </div>
        <span
          style={{
            fontSize: 12,
            fontFamily: "var(--font-mono)",
            color: !enabled ? "var(--text-muted)" : activeLanguages.length > 0 ? "var(--accent-mint)" : "var(--accent-amber)",
          }}
        >
          {!enabled ? "Off · profile only" : activeLanguages.length > 0 ? `Active (${activeLanguages.map(([l, s]) => `${l}: ${s.size}`).join(", ")})` : "Waiting for 3+ titles"}
        </span>
      </div>

      {/* 1. Stated preferences (Profile) */}
      <div style={{ padding: 12, borderRadius: 10, background: "var(--surface-2)", border: "1px solid var(--border)", display: "grid", gap: 6, fontSize: 13 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <strong style={{ fontSize: 12, fontFamily: "var(--font-mono)", color: "var(--text-muted)", textTransform: "uppercase" }}>
            1. Stated preferences
          </strong>
          <Link
            to="/profile"
            style={{
              display: "inline-flex",
              alignItems: "center",
              minHeight: 32,
              padding: "2px 6px",
              fontSize: 12,
              color: "var(--select-ink)",
            }}
          >
            Edit in Profile →
          </Link>
        </div>
        <span style={{ color: "var(--text-secondary)" }}>
          Topics: <strong style={{ color: "var(--text-primary)" }}>{user?.niche || state.niche || "Not set"}</strong> ·{" "}
          Audience: <strong style={{ color: "var(--text-primary)" }}>{user?.target_audience || "Not set"}</strong> ·{" "}
          Voice: <strong style={{ color: "var(--text-primary)" }}>{user?.tone || "Not set"}</strong>
        </span>
      </div>

      {/* 2. Editable voice rules (vocabulary & avoid list) */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12 }}>
        <label style={{ display: "grid", gap: 6, fontSize: 13, fontWeight: 600 }}>
          Preferred words or phrases
          <input
            className="input"
            value={preferredVocab}
            maxLength={200}
            placeholder="e.g. step by step, simple, bhai, real talk"
            onChange={(e) =>
              setState((prev) => ({
                ...prev,
                creatorDna: { ...prev.creatorDna, preferredVocab: e.target.value },
              }))
            }
          />
          <small style={{ fontWeight: 400, color: "var(--text-muted)" }}>Saved with your workspace. Guides future phrasing.</small>
        </label>
        <label style={{ display: "grid", gap: 6, fontSize: 13, fontWeight: 600 }}>
          Phrases to avoid
          <input
            className="input"
            value={avoidPhrases}
            maxLength={200}
            placeholder="e.g. game-changer, secret hack, guaranteed"
            onChange={(e) =>
              setState((prev) => ({
                ...prev,
                creatorDna: { ...prev.creatorDna, avoidPhrases: e.target.value },
              }))
            }
          />
          <small style={{ fontWeight: 400, color: "var(--text-muted)" }}>Helps keep suggestions sounding like you.</small>
        </label>
      </div>

      {/* 3. Learned history & controls */}
      <div style={{ display: "grid", gap: 10, paddingTop: 6, borderTop: "1px solid var(--border)" }}>
        <strong style={{ fontSize: 12, fontFamily: "var(--font-mono)", color: "var(--text-muted)", textTransform: "uppercase" }}>
          2. Learned from saved titles (optional)
        </strong>
        <label style={{ display: "flex", alignItems: "center", gap: 10, cursor: "pointer", fontSize: 14, minHeight: 36 }}>
          <input
            type="checkbox"
            style={{ width: 18, height: 18, accentColor: "var(--accent)", flexShrink: 0 }}
            checked={enabled}
            onChange={(e) => setState({ creatorLearning: e.target.checked })}
          />
          <span>Use my saved titles and optional first-week CTR to shape future suggestions</span>
        </label>
        <p style={{ fontSize: 13, color: "var(--text-secondary)", margin: 0 }}>
          {enabled
            ? activeLanguages.length > 0
              ? "Only high-level style patterns (typical length and title shape) are used for this account. Pause or clear learned patterns anytime without deleting projects."
              : "You need at least 3 distinct saved titles in one language before history influences suggestions. Right now suggestions use only your topic and stated preferences."
            : "History personalization is paused. New suggestions rely only on your current topic, language, and stated preferences."}
        </p>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <button type="button" className="btn btn-secondary btn-sm" onClick={handleClearLearned} style={{ gap: 6 }}>
            <RotateCcw size={13} aria-hidden="true" /> Clear learned patterns
          </button>
          {clearedMsg && <small role="status" style={{ color: "var(--accent-mint)" }}>{clearedMsg}</small>}
          {!clearedMsg && clearedAtMs > 0 && (
            <small style={{ color: "var(--text-muted)" }}>
              History reset on {new Date(clearedAtMs).toLocaleDateString()}.
            </small>
          )}
        </div>
      </div>

      {/* 4. Measured results (creator-entered CTR only) */}
      {enabled && (
        project ? (
          <details style={{ paddingTop: 6, borderTop: "1px solid var(--border)" }}>
            <summary style={{ cursor: "pointer", fontSize: 13.5, fontWeight: 600, color: "var(--select-ink)" }}>
              3. Add first-week CTR from YouTube Studio (optional)
            </summary>
            <p style={{ fontSize: 13, color: "var(--text-secondary)", margin: "8px 0 12px" }}>
              Use the first seven days for each upload. Public views alone never estimate CTR. Style comparisons only turn on with at least 3 comparable videos on each side and 500+ impressions per video.
            </p>
            <label>
              Published title
              <select
                className="input"
                style={{ width: "100%", marginBlock: 10 }}
                value={project.id}
                onChange={(e) => choose(e.target.value)}
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.language} · {p.packaging?.selectedTitle}
                  </option>
                ))}
              </select>
            </label>
            <ResultForm key={project.id} project={project} />
          </details>
        ) : (
          <small style={{ color: "var(--text-muted)" }}>Save a title in Titles &amp; thumbnails to start tracking first-week CTR.</small>
        )
      )}
    </section>
  );
}
