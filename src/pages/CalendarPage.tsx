import { useState, useEffect } from "react";
import { useLocation } from "react-router-dom";
import { CalendarDays, Plus, X, FileText, Image as ImageIcon } from "lucide-react";
import { EmptyState } from "../components/SharedUI";
import { useAppState, useStore } from "../lib/store";
import { uid } from "../lib/ai";
import type { CalendarEntry } from "../types";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const TYPES = ["Tutorial", "Deep Dive", "Comparison", "Breakdown", "Short", "Review"];

type EntryStatus = NonNullable<CalendarEntry["status"]>;

export default function CalendarPage() {
  const location = useLocation();
  const routeState = (location.state || {}) as { newTitle?: string; newTopic?: string };
  const { state, user } = useStore();
  const [calendar, setCalendar] = useAppState("calendar");
  const [day, setDay] = useState("Fri");
  const [type, setType] = useState(user?.upload_goal === "Bi-weekly In-depth Project" ? "Deep Dive" : "Short");
  const [title, setTitle] = useState(routeState.newTitle || "");
  const [status, setStatus] = useState<EntryStatus>("Draft");

  useEffect(() => {
    if (routeState.newTitle) {
      setTitle(routeState.newTitle);
    }
  }, [routeState.newTitle]);

  const add = () => {
    const clean = title.trim();
    if (!clean) return;
    const matchedProject = state.projects.find(
      (p) => p.title.toLowerCase() === clean.toLowerCase()
    );
    const newItem: CalendarEntry = {
      id: uid(),
      title: clean,
      topic: routeState.newTopic || clean,
      day,
      type,
      status,
      hasThumbnail: Boolean(matchedProject?.packaging?.visualBlueprint),
      hasScript: Boolean(
        matchedProject?.longFormScript || (matchedProject?.shorts?.length || 0) > 0
      ),
      scheduledDate: `Next ${day}`,
    };
    setCalendar([newItem, ...calendar]);
    setTitle("");
  };

  const remove = (id: string) => setCalendar(calendar.filter((c) => c.id !== id));

  const toggleStatus = (id: string) => {
    const nextMap: Record<EntryStatus, EntryStatus> = {
      Draft: "Ready",
      Ready: "Scheduled",
      Scheduled: "Published",
      Published: "Draft",
    };
    setCalendar(
      calendar.map((c) =>
        c.id === id ? { ...c, status: nextMap[c.status || "Draft"] } : c
      )
    );
  };

  const statusColor = (s: EntryStatus) => {
    switch (s) {
      case "Published":
        return "var(--accent-mint)";
      case "Scheduled":
        return "var(--accent)";
      case "Ready":
        return "var(--accent-amber)";
      default:
        return "var(--text-secondary)";
    }
  };

  return (
    <div className="page-enter work-page calendar-work" style={{ display: "flex", flexDirection: "column", gap: 22, maxWidth: 1200, margin: "0 auto" }}>
      <div>
        <div style={{ fontSize: 12, fontFamily: "var(--font-mono)", color: "var(--accent)", letterSpacing: "0.06em", textTransform: "uppercase", fontWeight: 600, marginBottom: 4 }}>
          Publishing Schedule
        </div>
        <h1 style={{ fontFamily: "var(--font-display)", fontSize: "clamp(24px, 3vw, 31px)", fontWeight: 700, margin: 0 }}>
          Content Calendar
        </h1>
        <p style={{ fontSize: 14, color: "var(--text-secondary)", marginTop: 4 }}>
          {user?.upload_goal ? `Upload goal · ${user.upload_goal}` : "Track upcoming uploads and move each video from draft to published."}
        </p>
      </div>

      <section className="card schedule-card">
        <h2>Schedule a video</h2>
        <div className="schedule-fields">
          <label>Video title
          <input
            className="input"
            aria-label="Video title"
            style={{ flex: 1, minWidth: 0, fontSize: 14 }}
            placeholder="Video title to schedule…"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && add()}
          />
          </label>
          <label>Day
          <select className="input" aria-label="Publish day" value={day} onChange={(e) => setDay(e.target.value)} style={{ width: "auto", minWidth: 90 }}>
            {DAYS.map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
          </label>
          <label>Format
          <select className="input" aria-label="Video format" value={type} onChange={(e) => setType(e.target.value)} style={{ width: "auto", minWidth: 120 }}>
            {TYPES.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
          </label>
          <label>Status
          <select className="input" aria-label="Initial status" value={status} onChange={(e) => setStatus(e.target.value as EntryStatus)} style={{ width: "auto", minWidth: 110 }}>
            <option value="Draft">Draft</option>
            <option value="Ready">Ready</option>
            <option value="Scheduled">Scheduled</option>
            <option value="Published">Published</option>
          </select>
          </label>
          <button
            type="button"
            className="btn btn-primary"
            onClick={add}
            disabled={!title.trim()}
            style={{ gap: 6 }}
          >
            <Plus size={15} aria-hidden="true" /> Schedule Video
          </button>
        </div>
      </section>

      <div className="card" style={{ padding: "clamp(18px, 3vw, 24px)" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16, flexWrap: "wrap", gap: 8 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <CalendarDays size={18} color="var(--accent)" aria-hidden="true" />
            <h2 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>
              Publishing Pipeline ({calendar.length})
            </h2>
          </div>
          <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>
            Click a status pill to advance workflow
          </span>
        </div>

        {calendar.length === 0 && (
          <EmptyState text="No scheduled videos yet. Add a release above to build your upload schedule." />
        )}

        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {calendar.map((c) => {
            const currentStatus: EntryStatus = c.status || "Draft";
            const matched = state.projects.find(
              (p) => p.title.toLowerCase() === c.title.toLowerCase()
            );
            const hasThumb = Boolean(
              matched?.packaging?.visualBlueprint || c.hasThumbnail
            );
            const hasScript = Boolean(
              matched?.longFormScript || (matched?.shorts?.length || 0) > 0 || c.hasScript
            );
            return (
              <div
                key={c.id}
                style={{
                  padding: "14px 16px",
                  borderRadius: "var(--radius-sm)",
                  background: "var(--surface-2)",
                  border: "1px solid var(--border)",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 12,
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 14, minWidth: 220, flex: 1 }}>
                  <div
                    style={{
                      fontFamily: "var(--font-mono)",
                      fontSize: 12,
                      fontWeight: 700,
                      color: "var(--accent)",
                      background: "var(--accent-dim)",
                      padding: "4px 10px",
                      borderRadius: "var(--radius-xs)",
                    }}
                  >
                    {c.day}
                  </div>
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 600, color: "var(--text-primary)" }}>
                      {c.title}
                    </div>
                    <div style={{ display: "flex", gap: 10, alignItems: "center", marginTop: 4, fontSize: 12, color: "var(--text-secondary)", flexWrap: "wrap" }}>
                      <span>Format: <strong>{c.type}</strong></span>
                      <span>·</span>
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 4, color: hasThumb ? "var(--accent-mint)" : "var(--text-tertiary)" }}>
                        <ImageIcon size={12} aria-hidden="true" />
                        {hasThumb ? "Thumbnail ready" : "No thumbnail"}
                      </span>
                      <span>·</span>
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 4, color: hasScript ? "var(--accent-mint)" : "var(--text-tertiary)" }}>
                        <FileText size={12} aria-hidden="true" />
                        {hasScript ? "Script ready" : "No script"}
                      </span>
                    </div>
                  </div>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <button
                    type="button"
                    onClick={() => toggleStatus(c.id)}
                    style={{
                      fontSize: 12,
                      fontWeight: 700,
                      padding: "4px 12px",
                      borderRadius: "var(--radius-full)",
                      background: "var(--surface-1)",
                      border: `1px solid ${statusColor(currentStatus)}`,
                      color: statusColor(currentStatus),
                      cursor: "pointer",
                    }}
                  >
                    ● {currentStatus}
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    style={{ width: 32, height: 32 }}
                    onClick={() => remove(c.id)}
                    aria-label={`Remove ${c.title}`}
                  >
                    <X size={14} aria-hidden="true" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
