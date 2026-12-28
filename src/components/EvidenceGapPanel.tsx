import { useMemo, useState } from "react";
import { Bookmark, ExternalLink, Plus, Trash2 } from "lucide-react";
import { useStore } from "../lib/store";
import { findContentGaps } from "../lib/evidenceTools";
import type { CompetitorSample } from "../types";

function safeHttpUrl(raw?: string): string | undefined {
  if (!raw?.trim()) return undefined;
  try {
    const u = new URL(raw.trim());
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : undefined;
  } catch {
    return undefined;
  }
}

export default function EvidenceGapPanel() {
  const { state, setState, saveIdea } = useStore();
  const samples = useMemo(() => state.competitorSamples || [], [state.competitorSamples]);
  const gaps = useMemo(() => findContentGaps(samples, state.projects || []), [samples, state.projects]);

  const [channel, setChannel] = useState("");
  const [url, setUrl] = useState("");
  const [format, setFormat] = useState<"Full Video" | "Short">("Full Video");
  const [topic, setTopic] = useState("");
  const [question, setQuestion] = useState("");
  const [savedGapIds, setSavedGapIds] = useState<Record<string, boolean>>({});

  const addSample = (e: React.FormEvent) => {
    e.preventDefault();
    if (!channel.trim() || !topic.trim()) return;
    const entry: CompetitorSample = {
      id: `smp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      channel: channel.trim().slice(0, 80),
      url: safeHttpUrl(url),
      format,
      topic: topic.trim().slice(0, 140),
      recurringQuestion: question.trim().slice(0, 200),
      observedDate: new Date().toISOString().slice(0, 10),
    };
    setState((prev) => ({ ...prev, competitorSamples: [entry, ...(prev.competitorSamples || [])].slice(0, 30) }));
    setChannel("");
    setUrl("");
    setTopic("");
    setQuestion("");
  };

  const removeSample = (id: string) => {
    setState((prev) => ({
      ...prev,
      competitorSamples: (prev.competitorSamples || []).filter((s) => s.id !== id),
    }));
  };

  return (
    <section className="card" style={{ padding: 20, display: "grid", gap: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10, flexWrap: "wrap" }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 18 }}>Competitor Samples &amp; Content Gap Finder</h2>
          <p style={{ margin: "4px 0 0", fontSize: 13, color: "var(--text-secondary)" }}>
            Add creator-supplied public video examples to compare topics, formats, and viewer questions against your library — without copying titles or artwork.
          </p>
        </div>
        <span style={{ fontSize: 11.5, fontFamily: "var(--font-mono)", color: "var(--text-muted)" }}>
          Sample size: {samples.length}
        </span>
      </div>

      <form onSubmit={addSample} style={{ display: "grid", gap: 10, padding: 14, borderRadius: 10, background: "var(--surface-2)", border: "1px solid var(--border)" }}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 10 }}>
          <input className="input" aria-label="Reference channel name" placeholder="Channel name (required)" value={channel} onChange={(e) => setChannel(e.target.value)} maxLength={80} required />
          <input className="input" aria-label="Public topic observed" placeholder="Topic covered (required)" value={topic} onChange={(e) => setTopic(e.target.value)} maxLength={140} required />
          <select className="input" aria-label="Reference video format" value={format} onChange={(e) => setFormat(e.target.value as "Full Video" | "Short")}>
            <option value="Full Video">Full Video (16:9)</option>
            <option value="Short">Short (9:16)</option>
          </select>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 10 }}>
          <input className="input" aria-label="Recurring viewer question" placeholder="Recurring viewer question from comments (optional)" value={question} onChange={(e) => setQuestion(e.target.value)} maxLength={200} />
          <input className="input" aria-label="Source link URL" type="url" placeholder="Public source link (https://..., optional)" value={url} onChange={(e) => setUrl(e.target.value)} />
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <small style={{ color: "var(--text-muted)" }}>
            Automated competitor scraping is off — add authorized public examples here anytime (works even without API quota).
          </small>
          <button type="submit" className="btn btn-primary btn-sm" style={{ gap: 5 }}>
            <Plus size={14} aria-hidden="true" /> Add example
          </button>
        </div>
      </form>

      {samples.length > 0 && (
        <div style={{ display: "grid", gap: 8 }}>
          <strong style={{ fontSize: 12, fontFamily: "var(--font-mono)", color: "var(--text-muted)", textTransform: "uppercase" }}>
            Logged reference sample ({samples.length})
          </strong>
          {samples.map((s) => (
            <div key={s.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, padding: "8px 12px", borderRadius: 8, border: "1px solid var(--border)", background: "var(--surface-2)", flexWrap: "wrap", fontSize: 13 }}>
              <span style={{ display: "grid", gap: 2 }}>
                <strong>{s.topic}</strong>
                <small style={{ color: "var(--text-secondary)" }}>
                  {s.channel} · {s.format} · Observed {s.observedDate}
                  {s.url && (
                    <>
                      {" · "}
                      <a href={s.url} target="_blank" rel="noreferrer noopener" style={{ color: "var(--select-ink)" }}>
                        Source <ExternalLink size={11} style={{ verticalAlign: "-1px" }} />
                      </a>
                    </>
                  )}
                </small>
              </span>
              <button type="button" className="icon-btn" aria-label={`Remove sample ${s.topic}`} onClick={() => removeSample(s.id)} style={{ width: 32, height: 32 }}>
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>
      )}

      {gaps.length > 0 && (
        <div style={{ display: "grid", gap: 10 }}>
          <strong style={{ fontSize: 12, fontFamily: "var(--font-mono)", color: "var(--text-muted)", textTransform: "uppercase" }}>
            Content gap analysis vs your library ({state.projects.length} project{state.projects.length === 1 ? "" : "s"})
          </strong>
          {gaps.map((g) => (
            <article key={g.id} style={{ padding: 14, borderRadius: 10, border: "1px solid var(--border)", background: "var(--surface-2)", display: "grid", gap: 6 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <strong style={{ fontSize: 14 }}>{g.topic}</strong>
                <span style={{ fontFamily: "var(--font-mono)", fontSize: 11, padding: "2px 7px", borderRadius: 5, background: g.confidence === "Observed pattern" ? "var(--accent-mint-dim)" : "var(--accent-amber-dim)", color: g.confidence === "Observed pattern" ? "var(--accent-mint)" : "var(--accent-amber)" }}>
                  {g.confidence}
                </span>
              </div>
              <span style={{ fontSize: 12.5, color: "var(--text-secondary)" }}><strong>Evidence:</strong> {g.evidence}</span>
              <span style={{ fontSize: 12.5, color: "var(--text-secondary)" }}><strong>Underserved question:</strong> {g.viewerQuestion}</span>
              <span style={{ fontSize: 12.5, color: "var(--text-primary)" }}><strong>Distinct angle:</strong> {g.distinctAngle}</span>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                style={{ justifySelf: "start", gap: 6, marginTop: 4 }}
                disabled={Boolean(savedGapIds[g.id])}
                onClick={() => {
                  saveIdea({
                    id: `idea_gap_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
                    title: g.viewerQuestion,
                    viral: 0,
                    demand: g.confidence === "Observed pattern" ? "High" : "Medium",
                    difficulty: "Low",
                    audience: state.niche || "Creators",
                  });
                  setSavedGapIds((prev) => ({ ...prev, [g.id]: true }));
                }}
              >
                <Bookmark size={13} aria-hidden="true" />
                {savedGapIds[g.id] ? "Saved as idea" : "Save gap as idea"}
              </button>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
