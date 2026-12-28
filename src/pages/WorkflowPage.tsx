import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, ArrowRight, Check, Copy, Download, ExternalLink, SkipForward, AlertTriangle } from "lucide-react";
import { useStore } from "../lib/store";
import {
  deriveShotsFromScript,
  detectAffectedWorkflowSteps,
  formatChaptersFromKnownTimings,
} from "../lib/creativeTools";
import { LANGUAGE_OPTIONS, type OutputLanguage } from "../lib/language";
import { isPlaceholderTopic } from "../lib/project";

const STEPS = [
  { id: "idea", label: "Idea" },
  { id: "research", label: "Research" },
  { id: "titles", label: "Titles" },
  { id: "thumbnail", label: "Thumbnail" },
  { id: "script", label: "Script" },
  { id: "shotlist", label: "Shot list" },
  { id: "description", label: "Description" },
  { id: "checklist", label: "Checklist" },
] as const;

type StepId = (typeof STEPS)[number]["id"];

const CHECKLIST_ITEMS = [
  { id: "title_cover", label: "Reviewed title and thumbnail together at small phone size" },
  { id: "claims", label: "Verified factual claims, numbers, and names match the script" },
  { id: "rights", label: "Confirmed rights/license for photos, music, and B-roll clips" },
  { id: "captions", label: "Checked captions/subtitles plan for Hindi, Hinglish, or English" },
  { id: "links", label: "Double-checked links in description (never auto-published)" },
];

export default function WorkflowPage() {
  const navigate = useNavigate();
  const { activeProject, createProject, updateProject, setCurrentProject } = useStore();
  const [step, setStep] = useState<StepId>("idea");
  const [newTopic, setNewTopic] = useState("");
  const [copiedDesc, setCopiedDesc] = useState(false);

  const proj = activeProject;
  const wf = proj?.workflow || {};
  const skipped = new Set(wf.skippedSteps || []);
  const currentIdx = STEPS.findIndex((s) => s.id === step);

  const currentTitle = proj?.packaging?.selectedTitle || proj?.title || "";
  const currentTopic = proj?.topic || "";
  const affectedLater = proj
    ? detectAffectedWorkflowSteps({
        currentTitle,
        currentTopic,
        lastTitleForDownstream: wf.lastTitleForDownstream,
        lastTopicForDownstream: wf.lastTopicForDownstream,
        hasScript: Boolean(proj.longFormScript),
        hasDescription: Boolean(wf.descriptionDraft?.trim()),
        hasShots: Boolean(wf.shotList?.length),
      })
    : [];

  const updateWf = (patch: Partial<NonNullable<typeof proj>["workflow"]>) => {
    if (!proj) return;
    updateProject(proj.id, { workflow: { ...(proj.workflow || {}), ...patch } });
  };

  const skipStep = () => {
    if (!proj) return;
    const nextSkipped = Array.from(new Set([...(wf.skippedSteps || []), step]));
    updateWf({ skippedSteps: nextSkipped });
    if (currentIdx < STEPS.length - 1) setStep(STEPS[currentIdx + 1].id);
  };

  const markBaseline = () => {
    if (!proj) return;
    updateWf({ lastTitleForDownstream: currentTitle.trim(), lastTopicForDownstream: currentTopic.trim() });
  };

  const handleStartFromIdea = (e: React.FormEvent) => {
    e.preventDefault();
    if (isPlaceholderTopic(newTopic)) return;
    const created = createProject({
      title: newTopic.trim(),
      topic: newTopic.trim(),
      contentType: "Full Video",
      workflow: { lastTitleForDownstream: newTopic.trim(), lastTopicForDownstream: newTopic.trim() },
    });
    setCurrentProject(created.id);
    setNewTopic("");
    setStep("research");
  };

  const shots = wf.shotList || [];
  const chapters = formatChaptersFromKnownTimings(shots);
  const fullDescription = [
    wf.descriptionDraft?.trim() || "",
    chapters ? `\nChapters:\n${chapters}` : "",
    wf.descriptionLinks?.trim() ? `\nLinks:\n${wf.descriptionLinks.trim()}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  const copyDescription = async () => {
    try {
      await navigator.clipboard.writeText(fullDescription);
      setCopiedDesc(true);
      setTimeout(() => setCopiedDesc(false), 1800);
    } catch {
      /* Clipboard unavailable; keep button honest. */
    }
  };

  const exportPack = () => {
    if (!proj) return;
    const md = `# ${currentTitle || proj.title}

Topic: ${proj.topic}
Language: ${proj.language || "English"}
Audience: ${proj.targetAudience || "General"}
Takeaway: ${wf.takeaway || "(not set)"}

## Hook & Script
${proj.longFormScript ? `${proj.longFormScript.hook}\n\n${proj.longFormScript.sections.map((s) => `### ${s.heading}\n${s.spokenVoiceover}`).join("\n\n")}` : "(Not written yet)"}

## Shot List
${shots.length ? shots.map((s, i) => `${i + 1}. **${s.sectionHeading}** (${s.estimatedSeconds ? `${s.estimatedSeconds}s` : "timing TBD"}) — ${s.framing} | B-roll: ${s.bRoll}`).join("\n") : "(Not generated yet)"}

## Description
${fullDescription || "(Empty)"}
`;
    const blob = new Blob([md], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(proj.title || "video-plan").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, "-")}-plan.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  if (!proj) {
    return (
      <div className="page-enter work-page plan-work" style={{ maxWidth: 820, margin: "0 auto", display: "grid", gap: 20 }}>
        <header>
          <h1 style={{ margin: 0, fontSize: 26 }}>Idea to Video</h1>
          <p style={{ margin: "6px 0 0", color: "var(--text-secondary)", fontSize: 14 }}>
            Start with one topic and move step by step from research to publishing checklist. Skip or revisit any step anytime.
          </p>
        </header>
        <form className="card" onSubmit={handleStartFromIdea} style={{ padding: 20, display: "grid", gap: 12 }}>
          <label style={{ display: "grid", gap: 6, fontWeight: 600, fontSize: 14 }}>
            Video idea
            <input
              className="input"
              value={newTopic}
              onChange={(e) => setNewTopic(e.target.value)}
              placeholder="e.g. Python vs Java for college beginners"
              maxLength={240}
            />
          </label>
          <button type="submit" className="btn btn-primary" disabled={isPlaceholderTopic(newTopic)} style={{ justifySelf: "start" }}>
            Start 8-step plan <ArrowRight size={15} />
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="page-enter work-page plan-work" style={{ maxWidth: 1020, margin: "0 auto", display: "grid", gap: 18, paddingBottom: 60 }}>
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
        <div>
          <h1 style={{ margin: 0, fontSize: "clamp(22px, 3vw, 28px)" }}>Idea to Video</h1>
          <p style={{ margin: "4px 0 0", fontSize: 13.5, color: "var(--text-secondary)" }}>
            <strong>{proj.title}</strong> · Step {currentIdx + 1} of {STEPS.length}
          </p>
        </div>
        <button type="button" className="btn btn-secondary btn-sm" onClick={exportPack} style={{ gap: 6 }}>
          <Download size={14} aria-hidden="true" /> Export plan (.md)
        </button>
      </header>

      {affectedLater.length > 0 && (
        <div role="status" style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 14px", borderRadius: 10, border: "1px solid var(--accent-amber-border)", background: "var(--accent-amber-dim)", flexWrap: "wrap", fontSize: 13 }}>
          <AlertTriangle size={15} color="var(--accent-amber)" aria-hidden="true" />
          <span style={{ flex: 1, minWidth: 200 }}>
            Title or topic changed — <strong>{affectedLater.join(", ")}</strong> may need review. Your edits were kept untouched.
          </span>
          <button type="button" className="btn btn-secondary btn-sm" onClick={markBaseline}>
            Keep current drafts
          </button>
        </div>
      )}

      <label className="plan-picker">
        Jump to a step
        <select className="input" value={step} onChange={e => setStep(e.target.value as StepId)}>
          {STEPS.map((s, i) => <option key={s.id} value={s.id}>{i + 1}. {s.label}{skipped.has(s.id) ? " (skipped)" : ""}</option>)}
        </select>
      </label>
      <nav aria-label="Idea to Video steps" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(105px, 1fr))", gap: 6 }}>
        {STEPS.map((s, idx) => {
          const active = s.id === step;
          const isSkipped = skipped.has(s.id);
          return (
            <button
              key={s.id}
              type="button"
              aria-current={active ? "step" : undefined}
              onClick={() => setStep(s.id)}
              style={{
                minHeight: 44,
                padding: "6px 8px",
                borderRadius: 10,
                border: `1px solid ${active ? "var(--select-border)" : "var(--border)"}`,
                background: active ? "var(--select-dim)" : "var(--surface-1)",
                color: active ? "var(--select-ink)" : isSkipped ? "var(--text-dim)" : "var(--text-secondary)",
                fontSize: 12.5,
                fontWeight: active ? 700 : 550,
                cursor: "pointer",
                textAlign: "left",
              }}
            >
              <span style={{ fontFamily: "var(--font-mono)", fontSize: 10.5, marginRight: 5 }}>{idx + 1}.</span>
              {s.label}{isSkipped && !active ? " (skip)" : ""}
            </button>
          );
        })}
      </nav>

      <section className="card" style={{ padding: 20, display: "grid", gap: 14 }}>
        {step === "idea" && (
          <>
            <h2 style={{ margin: 0, fontSize: 18 }}>1. Idea &amp; viewer takeaway</h2>
            <label style={{ display: "grid", gap: 6, fontSize: 13, fontWeight: 600 }}>
              Core topic
              <input className="input" value={proj.topic} onChange={(e) => updateProject(proj.id, { topic: e.target.value })} />
            </label>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12 }}>
              <label style={{ display: "grid", gap: 6, fontSize: 13, fontWeight: 600 }}>
                Target audience
                <input className="input" value={proj.targetAudience || ""} placeholder="e.g. First-year college students" onChange={(e) => updateProject(proj.id, { targetAudience: e.target.value })} />
              </label>
              <label style={{ display: "grid", gap: 6, fontSize: 13, fontWeight: 600 }}>
                Output language
                <select className="input" value={proj.language || "English"} onChange={(e) => updateProject(proj.id, { language: e.target.value as OutputLanguage })}>
                  {LANGUAGE_OPTIONS.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
                </select>
              </label>
            </div>
            <label style={{ display: "grid", gap: 6, fontSize: 13, fontWeight: 600 }}>
              Intended viewer takeaway
              <textarea className="writing-textarea" rows={2} value={wf.takeaway || ""} placeholder="What should the viewer know or be able to do after watching?" onChange={(e) => updateWf({ takeaway: e.target.value })} />
            </label>
          </>
        )}

        {step === "research" && (
          <>
            <h2 style={{ margin: 0, fontSize: 18 }}>2. Research &amp; viewer questions</h2>
            <p style={{ margin: 0, fontSize: 13.5, color: "var(--text-secondary)" }}>
              {proj.research?.angle ? `Chosen angle: ${proj.research.angle}` : "Already have a script or angle? You can skip research and move straight ahead."}
            </p>
            <button type="button" className="btn btn-secondary btn-sm" style={{ justifySelf: "start", gap: 6 }} onClick={() => navigate("/research", { state: { projectId: proj.id, topic: proj.topic } })}>
              <ExternalLink size={13} /> Open Research Studio
            </button>
          </>
        )}

        {step === "titles" && (
          <>
            <h2 style={{ margin: 0, fontSize: 18 }}>3. Title &amp; promise</h2>
            <label style={{ display: "grid", gap: 6, fontSize: 13, fontWeight: 600 }}>
              Selected title
              <input
                className="input"
                value={currentTitle}
                onChange={(e) =>
                  updateProject(proj.id, {
                    title: e.target.value,
                    packaging: { ...(proj.packaging || {}), selectedTitle: e.target.value },
                  })
                }
              />
            </label>
            <button type="button" className="btn btn-secondary btn-sm" style={{ justifySelf: "start", gap: 6 }} onClick={() => navigate("/packaging", { state: { projectId: proj.id, topic: proj.topic, title: currentTitle } })}>
              <ExternalLink size={13} /> Generate &amp; compare titles
            </button>
          </>
        )}

        {step === "thumbnail" && (
          <>
            <h2 style={{ margin: 0, fontSize: 18 }}>4. Thumbnail cover</h2>
            <p style={{ margin: 0, fontSize: 13.5, color: "var(--text-secondary)" }}>
              Current headline: <strong>{proj.packaging?.overlayText || "(not set yet)"}</strong>
            </p>
            <button type="button" className="btn btn-secondary btn-sm" style={{ justifySelf: "start", gap: 6 }} onClick={() => navigate("/packaging#design", { state: { projectId: proj.id, topic: proj.topic, title: currentTitle } })}>
              <ExternalLink size={13} /> Open Thumbnail Designer
            </button>
          </>
        )}

        {step === "script" && (
          <>
            <h2 style={{ margin: 0, fontSize: 18 }}>5. Script</h2>
            <p style={{ margin: 0, fontSize: 13.5, color: "var(--text-secondary)" }}>
              {proj.longFormScript
                ? `${proj.longFormScript.sections.length} section(s) saved · Hook: ${proj.longFormScript.hook.slice(0, 110)}${proj.longFormScript.hook.length > 110 ? "…" : ""}`
                : "No script saved yet. Open Script Studio to write manually or generate a draft."}
            </p>
            <button type="button" className="btn btn-secondary btn-sm" style={{ justifySelf: "start", gap: 6 }} onClick={() => navigate("/script", { state: { projectId: proj.id, topic: proj.topic, title: currentTitle } })}>
              <ExternalLink size={13} /> Open Script Studio
            </button>
          </>
        )}

        {step === "shotlist" && (
          <>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <h2 style={{ margin: 0, fontSize: 18 }}>6. Shot list</h2>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={!proj.longFormScript}
                onClick={() => updateWf({ shotList: deriveShotsFromScript(proj.longFormScript) })}
              >
                Build shots from script
              </button>
            </div>
            {shots.length === 0 ? (
              <p style={{ margin: 0, fontSize: 13.5, color: "var(--text-secondary)" }}>
                Add a script first or add a shot manually below.
              </p>
            ) : (
              <div style={{ display: "grid", gap: 10 }}>
                {shots.map((shot, i) => (
                  <div key={shot.id} style={{ padding: 12, borderRadius: 10, background: "var(--surface-2)", border: "1px solid var(--border)", display: "grid", gap: 8 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 13 }}>
                      <strong>{i + 1}. {shot.sectionHeading}</strong>
                      <span style={{ color: "var(--text-muted)", fontFamily: "var(--font-mono)", fontSize: 11.5 }}>
                        {shot.estimatedSeconds ? `~${shot.estimatedSeconds}s` : "Timing TBD"}
                      </span>
                    </div>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 8 }}>
                      <input
                        className="input"
                        aria-label={`Framing for shot ${i + 1}`}
                        value={shot.framing}
                        placeholder="Camera framing"
                        onChange={(e) =>
                          updateWf({ shotList: shots.map((s, idx) => (idx === i ? { ...s, framing: e.target.value } : s)) })
                        }
                      />
                      <input
                        className="input"
                        aria-label={`B-roll for shot ${i + 1}`}
                        value={shot.bRoll}
                        placeholder="B-roll / visual note"
                        onChange={(e) =>
                          updateWf({ shotList: shots.map((s, idx) => (idx === i ? { ...s, bRoll: e.target.value } : s)) })
                        }
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {step === "description" && (
          <>
            <h2 style={{ margin: 0, fontSize: 18 }}>7. Description &amp; chapters</h2>
            <label style={{ display: "grid", gap: 6, fontSize: 13, fontWeight: 600 }}>
              Video summary
              <textarea className="writing-textarea" rows={3} value={wf.descriptionDraft || ""} placeholder="Short, honest summary of what this video covers…" onChange={(e) => updateWf({ descriptionDraft: e.target.value })} />
            </label>
            <label style={{ display: "grid", gap: 6, fontSize: 13, fontWeight: 600 }}>
              Creator-provided links (optional)
              <textarea className="writing-textarea" rows={2} value={wf.descriptionLinks || ""} placeholder="Add only links you want included…" onChange={(e) => updateWf({ descriptionLinks: e.target.value })} />
            </label>
            {chapters ? (
              <div style={{ fontSize: 12.5, padding: 10, borderRadius: 8, background: "var(--surface-2)", border: "1px solid var(--border)", whiteSpace: "pre-line", fontFamily: "var(--font-mono)" }}>
                {chapters}
              </div>
            ) : (
              <small style={{ color: "var(--text-muted)" }}>Chapters appear automatically only once every shot has a known timing.</small>
            )}
            <button type="button" className="btn btn-secondary btn-sm" style={{ justifySelf: "start", gap: 6 }} disabled={!fullDescription} onClick={() => void copyDescription()}>
              {copiedDesc ? <Check size={14} color="var(--accent-mint)" /> : <Copy size={14} />}
              {copiedDesc ? "Copied description" : "Copy description"}
            </button>
          </>
        )}

        {step === "checklist" && (
          <>
            <h2 style={{ margin: 0, fontSize: 18 }}>8. Publishing checklist</h2>
            <p style={{ margin: 0, fontSize: 13, color: "var(--text-secondary)" }}>
              Wavelength never auto-publishes. Use this final check before uploading to YouTube Studio.
            </p>
            <div style={{ display: "grid", gap: 8 }}>
              {CHECKLIST_ITEMS.map((item) => (
                <label key={item.id} style={{ display: "flex", gap: 10, alignItems: "flex-start", fontSize: 13.5, cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    style={{ marginTop: 3, width: 16, height: 16, accentColor: "var(--accent)" }}
                    checked={Boolean(wf.checklist?.[item.id])}
                    onChange={(e) => updateWf({ checklist: { ...(wf.checklist || {}), [item.id]: e.target.checked } })}
                  />
                  <span>{item.label}</span>
                </label>
              ))}
            </div>
            <button type="button" className="btn btn-primary btn-sm" style={{ justifySelf: "start", gap: 6 }} onClick={exportPack}>
              <Download size={14} /> Export complete plan (.md)
            </button>
          </>
        )}

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap", paddingTop: 12, borderTop: "1px solid var(--border)" }}>
          <button type="button" className="btn btn-secondary btn-sm" disabled={currentIdx === 0} onClick={() => setStep(STEPS[currentIdx - 1].id)} style={{ gap: 5 }}>
            <ArrowLeft size={13} /> Back
          </button>
          <div style={{ display: "flex", gap: 8 }}>
            {currentIdx < STEPS.length - 1 && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={skipStep} style={{ gap: 5 }}>
                <SkipForward size={13} /> Skip step
              </button>
            )}
            {currentIdx < STEPS.length - 1 && (
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setStep(STEPS[currentIdx + 1].id)} style={{ gap: 5 }}>
                Next: {STEPS[currentIdx + 1].label} <ArrowRight size={13} />
              </button>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
