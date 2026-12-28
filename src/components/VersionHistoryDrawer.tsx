import { useState } from "react";
import { History, RotateCcw, Save, X } from "lucide-react";
import StudioDialog from "./StudioDialog";
import type { Project, ProjectSnapshot } from "../types";
import { MAX_PROJECT_SNAPSHOTS, appendSnapshot, createProjectSnapshot, restoreSnapshotIntoProject } from "../lib/project";

const REASON_LABELS: Record<ProjectSnapshot["reason"], string> = {
  manual: "Manual save",
  "before-regenerate": "Before regenerate",
  "before-restore": "Before restore",
};

export default function VersionHistoryDrawer({
  project,
  onSaveSnapshot,
  onRestore,
}: {
  project: Project | null;
  onSaveSnapshot: (snapshots: ProjectSnapshot[]) => void;
  onRestore: (snapshot: ProjectSnapshot, patch: Partial<Project>) => void;
}) {
  const [open, setOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string>("");
  const [label, setLabel] = useState("");
  const [feedback, setFeedback] = useState("");

  if (!project) return null;
  const snapshots = project.snapshots || [];
  const selected = snapshots.find((s) => s.id === selectedId) ?? snapshots[0] ?? null;

  const handleSaveNow = (e: React.FormEvent) => {
    e.preventDefault();
    const snap = createProjectSnapshot(project, "manual", label.trim() || undefined);
    const next = appendSnapshot(project, snap);
    onSaveSnapshot(next);
    setSelectedId(snap.id);
    setLabel("");
    setFeedback(`Saved "${snap.label}". Up to ${MAX_PROJECT_SNAPSHOTS} snapshots kept per project (inline photos excluded).`);
  };

  const handleRestore = () => {
    if (!selected) return;
    const patch = restoreSnapshotIntoProject(project, selected);
    onRestore(selected, patch);
    setFeedback(`Restored "${selected.label}". Your previous draft was saved as "Before restore" so you can undo.`);
  };

  return (
    <>
      <button
        type="button"
        className="btn btn-secondary btn-sm"
        onClick={() => {
          setFeedback("");
          setOpen(true);
        }}
        style={{ minHeight: 38, paddingInline: 12 }}
      >
        <History size={14} aria-hidden="true" />
        History{snapshots.length > 0 ? ` (${snapshots.length})` : ""}
      </button>

      {open && (
        <StudioDialog label="Project version history" onClose={() => setOpen(false)}>
          <div style={{ display: "grid", gap: 16, width: "min(92vw, 680px)", maxHeight: "82vh", overflowY: "auto", padding: 20 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
              <div>
                <h2 style={{ margin: 0, fontSize: 18 }}>Version history</h2>
                <p style={{ margin: "4px 0 0", fontSize: 13, color: "var(--text-secondary)" }}>
                  Preview any snapshot before restoring. Restoring automatically saves your current version first.
                </p>
              </div>
              <button type="button" className="icon-btn" aria-label="Close version history" onClick={() => setOpen(false)}>
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSaveNow} style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              <input
                className="input"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                maxLength={60}
                placeholder="Snapshot name (optional, e.g. Before Hindi rewrite)"
                aria-label="Snapshot name"
                style={{ flex: "1 1 220px", minHeight: 40 }}
              />
              <button type="submit" className="btn btn-primary btn-sm" style={{ minHeight: 40, gap: 6 }}>
                <Save size={14} aria-hidden="true" /> Save snapshot
              </button>
            </form>

            {feedback && (
              <p role="status" style={{ margin: 0, fontSize: 12.5, color: "var(--accent-mint)" }}>
                {feedback}
              </p>
            )}

            {snapshots.length === 0 ? (
              <p style={{ margin: 0, fontSize: 13.5, color: "var(--text-secondary)", padding: "18px 14px", borderRadius: 10, border: "1px dashed var(--border)" }}>
                No snapshots yet. Snapshots are created automatically before regeneration, or save one above anytime.
              </p>
            ) : (
              <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 0.95fr) minmax(0, 1.25fr)", gap: 14 }}>
                <div style={{ display: "grid", gap: 6, alignContent: "start" }}>
                  {snapshots.map((snap) => {
                    const active = selected?.id === snap.id;
                    return (
                      <button
                        key={snap.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setSelectedId(snap.id)}
                        style={{
                          textAlign: "left",
                          padding: "10px 12px",
                          borderRadius: 10,
                          border: `1px solid ${active ? "var(--select-border)" : "var(--border)"}`,
                          background: active ? "var(--select-dim)" : "var(--surface-2)",
                          color: "var(--text-primary)",
                          cursor: "pointer",
                          display: "grid",
                          gap: 3,
                        }}
                      >
                        <strong style={{ fontSize: 13 }}>{snap.label}</strong>
                        <small style={{ fontSize: 11.5, color: "var(--text-secondary)" }}>
                          {REASON_LABELS[snap.reason]} · {new Date(snap.createdAt).toLocaleString(undefined, { dateStyle: "short", timeStyle: "short" })}
                        </small>
                      </button>
                    );
                  })}
                </div>

                {selected && (
                  <div style={{ display: "grid", gap: 10, padding: 14, borderRadius: 10, border: "1px solid var(--border)", background: "var(--surface-2)", alignContent: "start" }}>
                    <div style={{ fontSize: 11, fontFamily: "var(--font-mono)", color: "var(--text-muted)", textTransform: "uppercase" }}>
                      Preview vs current
                    </div>
                    <div style={{ fontSize: 13 }}>
                      <strong style={{ color: "var(--text-secondary)" }}>Title: </strong>
                      <span>{selected.packaging?.selectedTitle || selected.title}</span>
                    </div>
                    {selected.packaging?.overlayText !== undefined && (
                      <div style={{ fontSize: 13 }}>
                        <strong style={{ color: "var(--text-secondary)" }}>Cover headline: </strong>
                        <span>{selected.packaging.overlayText || "(empty)"}</span>
                      </div>
                    )}
                    {selected.longFormScript && (
                      <div style={{ fontSize: 13 }}>
                        <strong style={{ color: "var(--text-secondary)" }}>Script: </strong>
                        <span>{selected.longFormScript.sections.length} section(s) · Hook: {selected.longFormScript.hook.slice(0, 90)}{selected.longFormScript.hook.length > 90 ? "…" : ""}</span>
                      </div>
                    )}
                    {selected.shorts?.[0] && (
                      <div style={{ fontSize: 13 }}>
                        <strong style={{ color: "var(--text-secondary)" }}>Short: </strong>
                        <span>{selected.shorts[0].timeline.length} scene(s) · {selected.shorts[0].script.wordCount} words</span>
                      </div>
                    )}
                    <button type="button" className="btn btn-primary btn-sm" style={{ justifySelf: "start", gap: 6, marginTop: 4 }} onClick={handleRestore}>
                      <RotateCcw size={13} aria-hidden="true" /> Restore this version
                    </button>
                    <small style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
                      Note: snapshots keep text and layout only — uploaded photos are never duplicated.
                    </small>
                  </div>
                )}
              </div>
            )}
          </div>
        </StudioDialog>
      )}
    </>
  );
}
