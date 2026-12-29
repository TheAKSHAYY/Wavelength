import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, ArrowRight, Check, Copy, Download, ExternalLink, Plus } from "lucide-react";
import { useStore } from "../lib/store";
import {
  deriveShotsFromScript,
  detectAffectedWorkflowSteps,
  formatChaptersFromKnownTimings,
} from "../lib/creativeTools";
import { LANGUAGE_OPTIONS, type OutputLanguage } from "../lib/language";
import { report } from "../lib/diagnostics";
import { appendSnapshot, createProjectSnapshot, hasScriptContent, isPlaceholderTopic } from "../lib/project";
import { projectPreferences } from "../lib/creator";
import { formatScriptMarkdown, resumeStage, scriptText, stages, type Choice, type Stage } from "../lib/videoPlan";
import PlanAssistant from "../components/PlanAssistant";
import type { Project, ProjectLongForm, ProjectWorkflow } from "../types";
import "../styles/video-plan.css";
import "../styles/plan-focus.css";

const steps: Record<Stage, {task: string; hint: string; missing: string}> = {
  discover: {task: "Video idea", hint: "Start with a topic. Add an audience to tailor the suggestions.", missing: "Enter a video idea to continue."},
  package: {task: "Title & cover", hint: "Choose a title and a short phrase for the thumbnail.", missing: "Enter a title or pick a suggestion."},
  write: {task: "Script", hint: "Write your opening line first, then build the story around it.", missing: "Add a script or use a draft to continue."},
  produce: {task: "Shot list", hint: "Turn your script into shots or add them one at a time.", missing: "Add a shot or build the list from your script."},
  publish: {task: "Upload prep", hint: "Review the description and checklist. Exporting downloads a plan without publishing anything.", missing: ""},
};

const CHECKLIST_ITEMS = [
  { id: "title_cover", label: "Reviewed title and thumbnail together at small phone size" },
  { id: "claims", label: "Verified factual claims, numbers, and names match the script" },
  { id: "rights", label: "Confirmed rights/license for photos, music, and B-roll clips" },
  { id: "captions", label: "Checked captions/subtitles plan for Hindi, Hinglish, or English" },
  { id: "links", label: "Double-checked links in description (never auto-published)" },
];

export default function WorkflowPage() {
  const { activeProject, createProject } = useStore();
  const [newTopic, setTopic] = useState("");
  const [starting, setStarting] = useState(false);
  if (activeProject && !starting)
    return <Plan key={activeProject.id} proj={activeProject} onNew={() => setStarting(true)} />;
  return (
    <div className="page-enter work-page plan-work video-plan">
      <div className="plan-welcome">
        <h1>Idea to Video</h1>
        <p>From your first idea to a script, shot list and upload checklist.</p>
      </div>
      <form
        className="card"
        onSubmit={(e) => {
          e.preventDefault();
          if (isPlaceholderTopic(newTopic)) return;
          const topic = newTopic.trim();
          createProject({
            title: topic,
            topic,
            contentType: "Full Video",
            workflow: {
              stage: "discover",
              lastTitleForDownstream: topic,
              lastTopicForDownstream: topic,
            },
          });
          setTopic("");
          report("plan_started");
          setStarting(false);
        }}
      >
        <label>
          What do you want to film?
          <input
            className="input"
            value={newTopic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="e.g. Which coding language should I learn first?"
            maxLength={240}
          />
        </label>
        <small>You can change the topic later or jump straight to any step.</small>
        <div className="plan-row">
          <button className="btn btn-primary" disabled={isPlaceholderTopic(newTopic)}>
            Start video plan <ArrowRight size={16} />
          </button>
          {activeProject && (
            <button type="button" className="btn btn-ghost" onClick={() => setStarting(false)}>
              Cancel
            </button>
          )}
        </div>
      </form>
    </div>
  );
}

function Plan({ proj, onNew }: { proj: Project; onNew: () => void }) {
  const { updateProject, user } = useStore();
  const navigate = useNavigate();
  const [copiedDesc, setCopiedDesc] = useState(false);
  const [copyError, setCopyError] = useState(false);
  const prefs = projectPreferences(user, proj);
  const profile = [user?.niche, prefs.tone].filter(Boolean).join(" · ");
  const wf = proj.workflow || {};
  const step = resumeStage(proj);
  const currentIdx = stages.findIndex((s) => s.id === step);
  const stage = stages[currentIdx];
  const next = stages[currentIdx + 1];
  const approved = wf.approvedStages || [];
  const currentTitle = proj.packaging?.selectedTitle ?? proj.title;
  const currentTopic = proj.topic;
  const shots = wf.shotList || [];
  const short = proj.shorts?.[0];
  const script = proj.longFormScript;
  const affectedLater = detectAffectedWorkflowSteps({
    currentTitle,
    currentTopic,
    lastTitleForDownstream: wf.lastTitleForDownstream,
    lastTopicForDownstream: wf.lastTopicForDownstream,
    hasScript: Boolean(script || short),
    hasDescription: Boolean(wf.descriptionDraft?.trim()),
    hasShots: Boolean(shots.length),
  });
  function update(patch: Partial<Project>, fields: ProjectWorkflow = {}) {
    updateProject(proj.id, {
      ...patch,
      workflow: {
        ...wf,
        stage: step,
        ...fields,
        approvedStages: approved.filter((id) => stages.slice(0, currentIdx).some((s) => s.id === id)),
      },
    });
  }
  const updateWf = (fields: ProjectWorkflow) => update({}, fields);
  function go(id: Stage, approve = false) {
    updateProject(proj.id, {
      workflow: {
        ...wf,
        stage: id,
        approvedStages: approve ? Array.from(new Set([...approved, step])) : approved,
        lastTitleForDownstream: wf.lastTitleForDownstream ?? currentTitle.trim(),
        lastTopicForDownstream: wf.lastTopicForDownstream ?? currentTopic.trim(),
      },
    });
    const header = document.getElementById("plan-start");
    header?.focus({ preventScroll: true });
    header?.scrollIntoView({ block: "start" });
  }
  function pick(item: Choice) {
    if (step === "discover") {
      if ((proj.research?.angle || wf.takeaway) && !window.confirm("Replace the current angle and takeaway?")) return;
      update({ research: { ...proj.research, topic: proj.topic, angle: item.text } }, { takeaway: item.detail });
    } else if (step === "package") {
      if (
        (proj.packaging?.selectedTitle || proj.packaging?.overlayText || proj.title !== proj.topic) &&
        !window.confirm("Replace your title and thumbnail text?")
      )
        return;
      update({
        title: item.text,
        packaging: { ...proj.packaging, selectedTitle: item.text, overlayText: item.detail },
      });
    } else if (step === "write" && item.script) {
      if (script && !window.confirm("Replace this script? A copy will be kept in version history.")) return;
      update({
        longFormScript: item.script,
        snapshots: script
          ? appendSnapshot(proj, createProjectSnapshot(proj, "before-regenerate", "Before guided script"))
          : proj.snapshots,
      });
    } else if (step === "publish") {
      if (wf.descriptionDraft && !window.confirm("Replace your description?")) return;
      updateWf({ descriptionDraft: item.text });
    }
  }
  function editScript(patch: Partial<ProjectLongForm>) {
    const empty = { title: currentTitle, hook: "", intro: "", sections: [], cta: "", estimatedMinutes: 1 };
    update({ longFormScript: { ...(script || empty), ...patch } });
  }
  function buildShots() {
    if (shots.length && !window.confirm("Replace the current shot list, including manual edits?")) return;
    // Empty long-form drafts must never mask a valid saved Short timeline.
    const longFormShots = script ? deriveShotsFromScript(script) : [];
    const shotList = longFormShots.length
      ? longFormShots
      : (short?.timeline || []).map((scene, i) => ({
          id: "short_" + i,
          sectionHeading: "Scene " + (i + 1),
          framing: scene.productionMethod,
          bRoll: scene.voiceover,
        }));
    if (shotList.length) updateWf({ shotList });
  }
  const topicMissing = isPlaceholderTopic(currentTopic);
  const studio = (path: string, label: string) => (
    <button
      className="btn btn-ghost btn-sm"
      onClick={() => navigate(path, { state: { projectId: proj.id, topic: proj.topic, title: currentTitle } })}
    >
      {label} <ExternalLink size={14} />
    </button>
  );
  const chapters = formatChaptersFromKnownTimings(shots);
  const fullDescription = [
    wf.descriptionDraft?.trim() || "",
    chapters ? `\nChapters:\n${chapters}` : "",
    wf.descriptionLinks?.trim() ? `\nLinks:\n${wf.descriptionLinks.trim()}` : "",
  ]
    .filter(Boolean)
    .join("\n");
  const hasStageContent = (id: Stage): boolean => {
    if (id === "discover") return !topicMissing;
    if (id === "package") return Boolean(currentTitle.trim());
    if (id === "write") return hasScriptContent(proj);
    if (id === "produce") return shots.length > 0;
    return Boolean(fullDescription.trim());
  };

  const copyDescription = async () => {
    try {
      await navigator.clipboard.writeText(fullDescription);
      setCopyError(false);
      setCopiedDesc(true);
      setTimeout(() => setCopiedDesc(false), 1800);
    } catch {
      setCopyError(true);
    }
  };

  const exportPack = () => {
    if (!proj) return;
    const md = `# ${currentTitle || proj.title}

Topic: ${proj.topic}
Language: ${proj.language || "English"}
Audience: ${prefs.audience || "General"}
Takeaway: ${wf.takeaway || "(not set)"}

Angle: ${proj.research?.angle || "(not set)"}
Thumbnail text: ${proj.packaging?.overlayText || "(not set)"}

## Script
${formatScriptMarkdown(proj)}

## Shot List
${shots.length ? shots.map((s, i) => `${i + 1}. **${s.sectionHeading}** (${s.estimatedSeconds ? `${s.estimatedSeconds}s` : "timing TBD"}) — ${s.framing} | B-roll: ${s.bRoll}`).join("\n") : "(Not generated yet)"}

## Description
${fullDescription || "(Empty)"}

## Upload checklist
${CHECKLIST_ITEMS.map((item) => "- [" + (wf.checklist?.[item.id] ? "x" : " ") + "] " + item.label).join("\n")}
`;
    const blob = new Blob([md], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(proj.title || "video-plan").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, "-")}-plan.md`;
    document.body.appendChild(a);
    a.click();
    report("plan_export_clicked");
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="page-enter work-page plan-work video-plan">
      <header className="plan-row" id="plan-start" tabIndex={-1}>
        <div className="plan-identity">
          <span className="work-art" aria-hidden="true" />
          <div>
          <h1>Idea to Video</h1>
          <p title={currentTitle || currentTopic}>{currentTitle || currentTopic}</p>
          </div>
        </div>
        <button className="btn btn-secondary btn-sm" onClick={onNew}>
          <Plus size={15} /> New plan
        </button>
        <button className="btn btn-ghost btn-sm" onClick={exportPack}>
          <Download size={15} /> Export plan
        </button>
      </header>
      <nav aria-label="Video plan stages">
        {stages.map((s, i) => (
          <button key={s.id} aria-current={step === s.id ? "step" : undefined} onClick={() => go(s.id)}>
            <span>{approved.includes(s.id) && hasStageContent(s.id) ? <Check size={15} aria-label="Approved" /> : i + 1}</span>
            <strong>{s.label}<small>{steps[s.id].task}</small></strong>
          </button>
        ))}
      </nav>
      {affectedLater.length > 0 && (
        <div className="plan-row card" role="status">
          Your idea or title changed. Review {affectedLater.join(", ")}.
          <button
            className="btn btn-secondary btn-sm"
            onClick={() =>
              updateWf({ lastTitleForDownstream: currentTitle.trim(), lastTopicForDownstream: currentTopic.trim() })
            }
          >
            Reviewed
          </button>
        </div>
      )}
      <section className="card plan-desk">
        <div className="plan-question" key={step}>
          <small>Step {currentIdx + 1} of {stages.length} · {steps[step].task}</small>
          <h2>{stage.question}</h2>
          <p>{steps[step].hint}</p>
        </div>
        {step === "discover" ? (
          <>
            <label>
              Video idea
              <input
                className="input"
                maxLength={300}
                value={currentTopic}
                onChange={(e) =>
                  update({
                    topic: e.target.value,
                    ...(proj.title === currentTopic && !proj.packaging?.selectedTitle ? { title: e.target.value } : {}),
                  })
                }
              />
            </label>
            <div className="plan-pair">
              <label>
                Audience
                <input
                  className="input"
                  value={proj.targetAudience ?? ""}
                  placeholder={user?.target_audience || "e.g. First-year students"}
                  maxLength={200}
                  onChange={(e) => update({ targetAudience: e.target.value })}
                />
              </label>
              <label>
                Language
                <select
                  className="input"
                  value={proj.language || "English"}
                  onChange={(e) => update({ language: e.target.value as OutputLanguage })}
                >
                  {LANGUAGE_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <small>
              {profile ? `Creator profile · ${profile}` :
                "Add your niche and tone in Creator Profile for more personal suggestions."}
            </small>
          </>
        ) : (
          <p className="plan-context">
            {[proj.research?.angle || currentTopic, prefs.audience, proj.language].filter(Boolean).join(" · ")}
          </p>
        )}
        {step !== "produce" && (
          <PlanAssistant
            key={`${proj.id}:${step}`}
            project={proj}
            stage={step}
            action={stage.action}
            disabled={topicMissing}
            onPick={pick}
          />
        )}
        {step === "discover" && (
          <details className="plan-details" open={Boolean(proj.research?.angle || wf.takeaway)}>
            <summary>Angle & viewer takeaway (optional)</summary>
            <label>
              Angle
              <input
                className="input"
                placeholder="Your point of view"
                value={proj.research?.angle || ""}
                onChange={(e) => update({ research: { ...proj.research, topic: proj.topic, angle: e.target.value } })}
              />
            </label>
            <label>
              What should viewers learn? (optional)
              <textarea
                className="writing-textarea"
                rows={2}
                placeholder="One thing they can do after watching…"
                value={wf.takeaway || ""}
                onChange={(e) => updateWf({ takeaway: e.target.value })}
              />
            </label>
            {studio("/research", "Explore research")}
          </details>
        )}
        {step === "package" && (
          <>
            <label>
              Video title
              <input
                className="input"
                value={currentTitle}
                onChange={(e) =>
                  update({ title: e.target.value, packaging: { ...proj.packaging, selectedTitle: e.target.value } })
                }
              />
            </label>
            <label>
              Thumbnail text
              <input
                className="input"
                placeholder="A short visual hook"
                value={proj.packaging?.overlayText || ""}
                onChange={(e) => update({ packaging: { ...proj.packaging, overlayText: e.target.value } })}
              />
            </label>
            <div className="plan-row">
              {studio("/packaging", "Compare titles")}
              {studio("/packaging#design", "Design thumbnail")}
            </div>
          </>
        )}
        {step === "write" && (
          <>
            <label style={{ maxWidth: 260 }}>
              Target video length
              <select
                className="input"
                aria-label="Target video length in minutes"
                value={wf.targetMinutes ? String(wf.targetMinutes) : ""}
                onChange={(e) =>
                  updateWf({
                    targetMinutes: e.target.value ? Number(e.target.value) : undefined,
                  })
                }
              >
                <option value="">Default pacing</option>
                {[1, 2, 3, 5, 8, 10, 12, 15, 20, 30].map((m) => (
                  <option key={m} value={m}>
                    {m} min (~{(m * 140).toLocaleString()} words)
                  </option>
                ))}
              </select>
            </label>
            {short && !script && (
              <details>
                <summary>Saved Short script</summary>
                <p>{scriptText(proj)}</p>
              </details>
            )}
            <label>
              Opening hook
              <textarea
                className="writing-textarea"
                rows={2}
                placeholder="Start with the viewer’s question…"
                value={script?.hook || ""}
                onChange={(e) => editScript({ hook: e.target.value })}
              />
            </label>
            <label>
              Intro
              <textarea
                className="writing-textarea"
                rows={2}
                value={script?.intro || ""}
                onChange={(e) => editScript({ intro: e.target.value })}
              />
            </label>
            {script?.sections.map((section, i) => (
              <label key={section.id}>
                {section.heading}
                <textarea
                  className="writing-textarea"
                  rows={4}
                  value={section.spokenVoiceover}
                  onChange={(e) =>
                    editScript({
                      sections: script.sections.map((s, j) =>
                        i === j ? { ...s, spokenVoiceover: e.target.value } : s
                      ),
                    })
                  }
                />
              </label>
            ))}
            <button
              className="btn btn-secondary btn-sm"
              onClick={() =>
                editScript({
                  sections: [
                    ...(script?.sections || []),
                    {
                      id: crypto.randomUUID(),
                      heading: "Scene " + ((script?.sections.length || 0) + 1),
                      goal: "",
                      spokenVoiceover: "",
                      visualCue: "",
                    },
                  ],
                })
              }
            >
              + Add scene
            </button>
            <label>
              Closing line
              <input
                className="input"
                value={script?.cta || ""}
                onChange={(e) => editScript({ cta: e.target.value })}
              />
            </label>
            <div className="plan-row">
              {studio("/script", "Open Script Studio")}
              {proj.contentType === "Short" && studio("/shorts", "Edit Short")}
            </div>
          </>
        )}
        {step === "produce" && (
          <>
            <div className="plan-row">
              <button
                className="btn btn-secondary"
                disabled={!script?.sections.length && !script?.hook && !short?.timeline?.length}
                onClick={buildShots}
              >
                {stage.action}
              </button>
              <button
                className="btn btn-ghost btn-sm"
                onClick={() =>
                  updateWf({
                    shotList: [
                      ...shots,
                      { id: crypto.randomUUID(), sectionHeading: "Shot " + (shots.length + 1), framing: "", bRoll: "" },
                    ],
                  })
                }
              >
                + Add shot
              </button>
            </div>
            {shots.length === 0 ? (
              <p style={{ margin: 0, fontSize: 13.5, color: "var(--text-secondary)" }}>
                Build from a saved script or add your first shot manually.
              </p>
            ) : (
              <div style={{ display: "grid", gap: 10 }}>
                {shots.map((shot, i) => (
                  <div
                    key={shot.id}
                    style={{
                      padding: 12,
                      borderRadius: 10,
                      background: "var(--surface-2)",
                      border: "1px solid var(--border)",
                      display: "grid",
                      gap: 8,
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 13 }}>
                      <label style={{ flex: 1, minWidth: 0 }}>
                        Shot {i + 1}
                        <input
                          className="input"
                          aria-label={"Shot name " + (i + 1)}
                          value={shot.sectionHeading}
                          onChange={(e) =>
                            updateWf({
                              shotList: shots.map((s, j) => (i === j ? { ...s, sectionHeading: e.target.value } : s)),
                            })
                          }
                        />
                      </label>
                      <label style={{ maxWidth: 100 }}>
                        Seconds
                        <input
                          className="input"
                          type="number"
                          min="1"
                          max="86400"
                          value={shot.estimatedSeconds ?? ""}
                          onChange={(e) => {
                            const value = e.target.valueAsNumber;
                            if (e.target.value && (!Number.isInteger(value) || value < 1 || value > 86400)) return;
                            updateWf({
                              shotList: shots.map((s, j) =>
                                i === j ? { ...s, estimatedSeconds: value || undefined } : s
                              ),
                            });
                          }}
                        />
                      </label>
                    </div>
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 200px), 1fr))",
                        gap: 8,
                      }}
                    >
                      <input
                        className="input"
                        aria-label={`Framing for shot ${i + 1}`}
                        value={shot.framing}
                        placeholder="Camera framing"
                        onChange={(e) =>
                          updateWf({
                            shotList: shots.map((s, idx) => (idx === i ? { ...s, framing: e.target.value } : s)),
                          })
                        }
                      />
                      <input
                        className="input"
                        aria-label={`B-roll for shot ${i + 1}`}
                        value={shot.bRoll}
                        placeholder="B-roll / visual note"
                        onChange={(e) =>
                          updateWf({
                            shotList: shots.map((s, idx) => (idx === i ? { ...s, bRoll: e.target.value } : s)),
                          })
                        }
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
        {step === "publish" && (
          <>
            <label style={{ display: "grid", gap: 6, fontSize: 13, fontWeight: 600 }}>
              Video summary
              <textarea
                className="writing-textarea"
                rows={3}
                value={wf.descriptionDraft || ""}
                placeholder="Short, honest summary of what this video covers…"
                onChange={(e) => updateWf({ descriptionDraft: e.target.value })}
              />
            </label>
            <label style={{ display: "grid", gap: 6, fontSize: 13, fontWeight: 600 }}>
              Creator-provided links (optional)
              <textarea
                className="writing-textarea"
                rows={2}
                value={wf.descriptionLinks || ""}
                placeholder="Add only links you want included…"
                onChange={(e) => updateWf({ descriptionLinks: e.target.value })}
              />
            </label>
            {chapters ? (
              <div
                style={{
                  fontSize: 12.5,
                  padding: 10,
                  borderRadius: 8,
                  background: "var(--surface-2)",
                  border: "1px solid var(--border)",
                  whiteSpace: "pre-line",
                  fontFamily: "var(--font-mono)",
                }}
              >
                {chapters}
              </div>
            ) : (
              <small style={{ color: "var(--text-muted)" }}>
                Chapters appear automatically only once every shot has a known timing.
              </small>
            )}
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              style={{ justifySelf: "start", gap: 6 }}
              disabled={!fullDescription}
              onClick={() => void copyDescription()}
            >
              {copiedDesc ? <Check size={14} color="var(--accent-mint)" /> : <Copy size={14} />}
              {copiedDesc ? "Copied description" : "Copy description"}
            </button>
            {copyError && <small role="alert">Copy unavailable. Select the text above to copy manually.</small>}
            <h3>Upload checklist</h3>
            <p style={{ margin: 0, fontSize: 13, color: "var(--text-secondary)" }}>
              Wavelength never auto-publishes. Use this final check before uploading to YouTube Studio.
            </p>
            <div style={{ display: "grid", gap: 8 }}>
              {CHECKLIST_ITEMS.map((item) => (
                <label
                  key={item.id}
                  style={{ display: "flex", gap: 10, alignItems: "flex-start", fontSize: 13.5, cursor: "pointer" }}
                >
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
          </>
        )}
        {next && !hasStageContent(step) && <small role="status">{steps[step].missing} You can also skip this step.</small>}
        <footer className="plan-row">
          {currentIdx > 0 && (
            <button className="btn btn-ghost btn-sm" onClick={() => go(stages[currentIdx - 1].id)}>
              <ArrowLeft size={14} /> Back
            </button>
          )}
          {next ? (
            <>
              <button className="btn btn-ghost btn-sm" onClick={() => go(next.id)}>
                Skip
              </button>
              <button
                className="btn btn-primary"
                disabled={!hasStageContent(step)}
                onClick={() => go(next.id, true)}
              >
                Approve &amp; continue · {steps[next.id].task} <ArrowRight size={15} />
              </button>
            </>
          ) : (
            <button className="btn btn-primary" onClick={exportPack}>
              <Download size={15} /> Export video plan (.md)
            </button>
          )}
        </footer>
      </section>
    </div>
  );
}
