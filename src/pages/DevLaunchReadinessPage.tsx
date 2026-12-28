import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Loader2,
  RefreshCw,
  Save,
  Search,
  ShieldAlert,
  XCircle,
} from "lucide-react";

type ReadinessStatus = "PASS" | "PARTIAL" | "FAIL" | "BLOCKED" | "PENDING";

interface ReadinessItem {
  id: string;
  category: string;
  title: string;
  status: ReadinessStatus;
  evidence: string;
  notes: string;
  owner: string;
  updatedAt: string;
}

interface ReadinessDocument {
  project: string;
  updatedAt: string;
  auditScope: string;
  categories: string[];
  items: ReadinessItem[];
}

interface CategoryProgress {
  category: string;
  total: number;
  passed: number;
  partial: number;
  failed: number;
  blocked: number;
  pending: number;
  percent: number;
}

interface ReadinessSummary {
  total: number;
  passed: number;
  partial: number;
  failed: number;
  blocked: number;
  pending: number;
  overallPercent: number;
  verdict: "GO" | "NO-GO";
  verdictReason: string;
  categories: CategoryProgress[];
}

interface ApiResponse {
  doc: ReadinessDocument;
  summary: ReadinessSummary;
}

const STATUS_OPTIONS: ReadinessStatus[] = ["PASS", "PARTIAL", "FAIL", "BLOCKED", "PENDING"];

const STATUS_META: Record<ReadinessStatus, { color: string; bg: string; border: string; label: string }> = {
  PASS: {
    color: "var(--accent-mint)",
    bg: "var(--accent-mint-dim)",
    border: "rgba(52, 211, 153, 0.4)",
    label: "PASS",
  },
  PARTIAL: {
    color: "var(--accent-amber)",
    bg: "var(--accent-amber-dim)",
    border: "rgba(251, 191, 36, 0.4)",
    label: "PARTIAL",
  },
  FAIL: {
    color: "var(--accent-red)",
    bg: "var(--accent-red-dim)",
    border: "rgba(248, 113, 113, 0.45)",
    label: "FAIL",
  },
  BLOCKED: {
    color: "var(--accent-purple)",
    bg: "var(--accent-purple-dim)",
    border: "rgba(192, 132, 252, 0.4)",
    label: "BLOCKED",
  },
  PENDING: {
    color: "var(--text-muted)",
    bg: "var(--surface-2)",
    border: "var(--border-light)",
    label: "PENDING",
  },
};

export default function DevLaunchReadinessPage() {
  const [data, setData] = useState<ApiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("ALL");
  const [selectedStatus, setSelectedStatus] = useState<string>("ALL");
  const [query, setQuery] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, { status: ReadinessStatus; evidence: string; notes: string; owner: string }>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [saveMessage, setSaveMessage] = useState<string>("");

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/dev/launch-readiness");
      const json = (await res.json().catch(() => ({}))) as ApiResponse & { error?: string };
      if (!res.ok) throw new Error(json.error || `Request failed (${res.status})`);
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load readiness data.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const openEditor = (item: ReadinessItem) => {
    if (expandedId === item.id) {
      setExpandedId(null);
      return;
    }
    setDrafts((prev) => ({
      ...prev,
      [item.id]: prev[item.id] || {
        status: item.status,
        evidence: item.evidence,
        notes: item.notes,
        owner: item.owner,
      },
    }));
    setExpandedId(item.id);
  };

  const updateDraft = (id: string, patch: Partial<{ status: ReadinessStatus; evidence: string; notes: string; owner: string }>) => {
    setDrafts((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } }));
  };

  const saveItem = async (id: string) => {
    const draft = drafts[id];
    if (!draft) return;
    setSavingId(id);
    setError("");
    setSaveMessage("");
    try {
      const res = await fetch(`/api/dev/launch-readiness/items/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draft),
      });
      const json = (await res.json().catch(() => ({}))) as ApiResponse & { error?: string };
      if (!res.ok) throw new Error(json.error || `Save failed (${res.status})`);
      setData({ doc: json.doc, summary: json.summary });
      setSaveMessage("Saved to docs/launch-readiness.json and LAUNCH_READINESS.md.");
      window.setTimeout(() => setSaveMessage(""), 3200);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to persist update.");
    } finally {
      setSavingId(null);
    }
  };

  const filteredItems = useMemo(() => {
    if (!data) return [];
    const q = query.trim().toLowerCase();
    return data.doc.items.filter((item) => {
      if (selectedCategory !== "ALL" && item.category !== selectedCategory) return false;
      if (selectedStatus !== "ALL" && item.status !== selectedStatus) return false;
      if (
        q &&
        !`${item.title} ${item.category} ${item.evidence} ${item.notes} ${item.owner}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [data, query, selectedCategory, selectedStatus]);

  const summary = data?.summary;
  const isGo = summary?.verdict === "GO";

  return (
    <div
      style={{
        minHeight: "100vh",
        background: "var(--bg)",
        color: "var(--text-primary)",
        padding: "clamp(18px, 4vw, 40px) clamp(14px, 3vw, 28px) 64px",
      }}
    >
      <div style={{ maxWidth: 1220, margin: "0 auto", display: "flex", flexDirection: "column", gap: 22 }}>
        {/* Header */}
        <header style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 16 }}>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8, flexWrap: "wrap" }}>
              <Link
                to="/"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  fontSize: 13,
                  color: "var(--text-secondary)",
                  textDecoration: "none",
                }}
              >
                <ArrowLeft size={14} aria-hidden="true" /> Back to studio
              </Link>
              <span
                style={{
                  fontFamily: "var(--font-mono)",
                  fontSize: 11,
                  fontWeight: 700,
                  padding: "2px 8px",
                  borderRadius: "var(--radius-full)",
                  background: "var(--accent-amber-dim)",
                  color: "var(--accent-amber)",
                  border: "1px solid rgba(251, 191, 36, 0.4)",
                }}
              >
                DEV-ONLY · LOOPBACK
              </span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <ClipboardCheck size={24} color="var(--accent)" aria-hidden="true" />
              <h1 style={{ fontFamily: "var(--font-display)", fontSize: "clamp(24px, 3vw, 34px)", fontWeight: 700, margin: 0 }}>
                Launch Readiness Dashboard
              </h1>
            </div>
            <p style={{ margin: "6px 0 0", fontSize: 14, color: "var(--text-secondary)", maxWidth: 720 }}>
              Persistent status synced directly to <code>docs/launch-readiness.json</code> and{" "}
              <code>LAUNCH_READINESS.md</code>. Excluded from production builds. Untested items remain non-PASS.
            </p>
          </div>

          <button type="button" className="btn btn-secondary" onClick={() => void load()} disabled={loading} style={{ gap: 6 }}>
            {loading ? <Loader2 size={14} className="spin" aria-hidden="true" /> : <RefreshCw size={14} aria-hidden="true" />}
            Refresh
          </button>
        </header>

        {error && (
          <div
            role="alert"
            style={{
              padding: "12px 16px",
              borderRadius: "var(--radius-md)",
              background: "var(--accent-red-dim)",
              border: "1px solid rgba(248, 113, 113, 0.45)",
              color: "var(--accent-red)",
              fontSize: 13.5,
              display: "flex",
              alignItems: "center",
              gap: 10,
            }}
          >
            <AlertTriangle size={16} aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {saveMessage && (
          <div
            role="status"
            style={{
              padding: "10px 14px",
              borderRadius: "var(--radius-md)",
              background: "var(--accent-mint-dim)",
              border: "1px solid rgba(52, 211, 153, 0.4)",
              color: "var(--accent-mint)",
              fontSize: 13,
              display: "flex",
              alignItems: "center",
              gap: 8,
            }}
          >
            <CheckCircle2 size={15} aria-hidden="true" />
            <span>{saveMessage}</span>
          </div>
        )}

        {loading && !data && (
          <div className="card" style={{ padding: 48, display: "grid", placeItems: "center", gap: 10 }}>
            <Loader2 size={22} className="spin" color="var(--accent)" aria-hidden="true" />
            <span style={{ fontSize: 14, color: "var(--text-secondary)" }}>Loading launch checklist…</span>
          </div>
        )}

        {summary && data && (
          <>
            {/* GO / NO-GO Banner */}
            <section
              aria-label="Launch gate indicator"
              className="card"
              style={{
                padding: "clamp(18px, 3vw, 28px)",
                border: `1.5px solid ${isGo ? "rgba(52, 211, 153, 0.55)" : "rgba(248, 113, 113, 0.55)"}`,
                background: isGo
                  ? "linear-gradient(120deg, rgba(52, 211, 153, 0.14), var(--surface-1) 62%)"
                  : "linear-gradient(120deg, rgba(248, 113, 113, 0.14), var(--surface-1) 62%)",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: 20,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
                <div
                  style={{
                    width: 60,
                    height: 60,
                    borderRadius: 16,
                    display: "grid",
                    placeItems: "center",
                    background: isGo ? "var(--accent-mint-dim)" : "var(--accent-red-dim)",
                    border: `1px solid ${isGo ? "rgba(52, 211, 153, 0.5)" : "rgba(248, 113, 113, 0.5)"}`,
                    color: isGo ? "var(--accent-mint)" : "var(--accent-red)",
                    flexShrink: 0,
                  }}
                >
                  {isGo ? <CheckCircle2 size={30} aria-hidden="true" /> : <ShieldAlert size={30} aria-hidden="true" />}
                </div>
                <div>
                  <div style={{ fontFamily: "var(--font-mono)", fontSize: 11.5, textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--text-secondary)" }}>
                    Production Launch Gate
                  </div>
                  <div
                    style={{
                      fontSize: "clamp(28px, 4vw, 40px)",
                      fontWeight: 800,
                      letterSpacing: "-0.03em",
                      lineHeight: 1.05,
                      color: isGo ? "var(--accent-mint)" : "var(--accent-red)",
                    }}
                  >
                    {summary.verdict}
                  </div>
                  <p style={{ margin: "6px 0 0", fontSize: 13.5, color: "var(--text-secondary)" }}>
                    {summary.verdictReason}
                  </p>
                </div>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: 10, minWidth: "min(100%, 320px)" }}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, fontFamily: "var(--font-mono)" }}>
                  <span>Verified PASS</span>
                  <strong>
                    {summary.passed}/{summary.total} ({summary.overallPercent}%)
                  </strong>
                </div>
                <div
                  role="progressbar"
                  aria-valuenow={summary.overallPercent}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label="Overall verified pass rate"
                  style={{ height: 10, borderRadius: 999, background: "var(--surface-3)", overflow: "hidden" }}
                >
                  <div
                    style={{
                      height: "100%",
                      width: `${summary.overallPercent}%`,
                      background: isGo ? "var(--accent-mint)" : "var(--accent)",
                      transition: "width 240ms ease",
                    }}
                  />
                </div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", fontFamily: "var(--font-mono)", fontSize: 11.5 }}>
                  <span style={{ color: "var(--accent-mint)" }}>PASS {summary.passed}</span>
                  <span style={{ color: "var(--accent-amber)" }}>PARTIAL {summary.partial}</span>
                  <span style={{ color: "var(--accent-red)" }}>FAIL {summary.failed}</span>
                  <span style={{ color: "var(--accent-purple)" }}>BLOCKED {summary.blocked}</span>
                  <span style={{ color: "var(--text-muted)" }}>PENDING {summary.pending}</span>
                </div>
              </div>
            </section>

            {/* Category Progress Grid */}
            <section aria-label="Category progress">
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 260px), 1fr))", gap: 12 }}>
                {summary.categories.map((cat) => {
                  const active = selectedCategory === cat.category;
                  return (
                    <button
                      type="button"
                      key={cat.category}
                      aria-pressed={active}
                      onClick={() => setSelectedCategory(active ? "ALL" : cat.category)}
                      className="card"
                      style={{
                        padding: 16,
                        textAlign: "left",
                        cursor: "pointer",
                        border: active ? "1.5px solid var(--select)" : "1px solid var(--border)",
                        background: active ? "var(--select-dim)" : "var(--surface-1)",
                        display: "flex",
                        flexDirection: "column",
                        gap: 10,
                      }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                        <span style={{ fontSize: 14.5, fontWeight: 700, color: "var(--text-primary)" }}>{cat.category}</span>
                        <span style={{ fontFamily: "var(--font-mono)", fontSize: 12, fontWeight: 700, color: cat.percent === 100 ? "var(--accent-mint)" : "var(--text-secondary)" }}>
                          {cat.passed}/{cat.total}
                        </span>
                      </div>
                      <div style={{ height: 7, borderRadius: 999, background: "var(--surface-3)", overflow: "hidden", display: "flex" }}>
                        <div style={{ width: `${(cat.passed / Math.max(1, cat.total)) * 100}%`, background: "var(--accent-mint)" }} />
                        <div style={{ width: `${(cat.partial / Math.max(1, cat.total)) * 100}%`, background: "var(--accent-amber)" }} />
                        <div style={{ width: `${(cat.blocked / Math.max(1, cat.total)) * 100}%`, background: "var(--accent-purple)" }} />
                        <div style={{ width: `${(cat.failed / Math.max(1, cat.total)) * 100}%`, background: "var(--accent-red)" }} />
                      </div>
                      <div style={{ fontSize: 11.5, color: "var(--text-muted)", fontFamily: "var(--font-mono)" }}>
                        {cat.percent}% pass · {cat.partial} partial · {cat.blocked} blocked · {cat.failed} fail
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Filters */}
            <section className="card" style={{ padding: 14, display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
              <div style={{ position: "relative", flex: 1, minWidth: "min(100%, 240px)" }}>
                <Search size={15} color="var(--text-muted)" aria-hidden="true" style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)" }} />
                <input
                  type="search"
                  className="input"
                  aria-label="Search checklist items"
                  placeholder="Search items, evidence, or notes…"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  style={{ width: "100%", paddingLeft: 36 }}
                />
              </div>
              <div role="group" aria-label="Filter by status" style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {(["ALL", ...STATUS_OPTIONS] as const).map((st) => (
                  <button
                    type="button"
                    key={st}
                    aria-pressed={selectedStatus === st}
                    className={`btn btn-sm ${selectedStatus === st ? "btn-select" : "btn-secondary"}`}
                    onClick={() => setSelectedStatus(st)}
                  >
                    {st}
                  </button>
                ))}
              </div>
              {selectedCategory !== "ALL" && (
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSelectedCategory("ALL")}>
                  Clear category ({selectedCategory})
                </button>
              )}
            </section>

            {/* Checklist Items */}
            <section aria-label="Checklist items" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {filteredItems.length === 0 && (
                <div className="card" style={{ padding: 32, textAlign: "center", color: "var(--text-secondary)" }}>
                  No checklist items match your current filter.
                </div>
              )}

              {filteredItems.map((item) => {
                const meta = STATUS_META[item.status];
                const isOpen = expandedId === item.id;
                const draft = drafts[item.id];
                const StatusIcon =
                  item.status === "PASS"
                    ? CheckCircle2
                    : item.status === "FAIL"
                      ? XCircle
                      : item.status === "BLOCKED"
                        ? ShieldAlert
                        : item.status === "PARTIAL"
                          ? AlertTriangle
                          : Clock;

                return (
                  <article key={item.id} className="card" style={{ overflow: "hidden" }}>
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => openEditor(item)}
                      style={{
                        width: "100%",
                        padding: "14px 18px",
                        background: "transparent",
                        border: "none",
                        color: "inherit",
                        cursor: "pointer",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 12,
                        textAlign: "left",
                        flexWrap: "wrap",
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: 12, flex: 1, minWidth: "min(100%, 260px)" }}>
                        <StatusIcon size={17} color={meta.color} aria-hidden="true" style={{ flexShrink: 0 }} />
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: 15, fontWeight: 700, color: "var(--text-primary)" }}>{item.title}</div>
                          <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 2 }}>
                            {item.category} · Updated {item.updatedAt.slice(0, 10)} · {item.owner}
                          </div>
                        </div>
                      </div>

                      <span
                        style={{
                          fontFamily: "var(--font-mono)",
                          fontSize: 11,
                          fontWeight: 700,
                          padding: "4px 10px",
                          borderRadius: "var(--radius-full)",
                          color: meta.color,
                          background: meta.bg,
                          border: `1px solid ${meta.border}`,
                        }}
                      >
                        {meta.label}
                      </span>
                    </button>

                    {!isOpen && item.evidence && (
                      <div style={{ padding: "0 18px 14px 47px", fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.55 }}>
                        {item.evidence}
                      </div>
                    )}

                    {isOpen && draft && (
                      <div
                        style={{
                          borderTop: "1px solid var(--border)",
                          background: "var(--surface-2)",
                          padding: 18,
                          display: "flex",
                          flexDirection: "column",
                          gap: 12,
                        }}
                      >
                        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 200px), 1fr))", gap: 12 }}>
                          <label style={{ display: "grid", gap: 5, fontSize: 12, fontWeight: 600 }}>
                            Status
                            <select
                              className="input"
                              value={draft.status}
                              onChange={(e) => updateDraft(item.id, { status: e.target.value as ReadinessStatus })}
                            >
                              {STATUS_OPTIONS.map((st) => (
                                <option key={st} value={st}>
                                  {st}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label style={{ display: "grid", gap: 5, fontSize: 12, fontWeight: 600 }}>
                            Owner
                            <input
                              className="input"
                              value={draft.owner}
                              maxLength={80}
                              onChange={(e) => updateDraft(item.id, { owner: e.target.value })}
                            />
                          </label>
                        </div>

                        <label style={{ display: "grid", gap: 5, fontSize: 12, fontWeight: 600 }}>
                          Evidence (observed output, files, tests, browser check)
                          <textarea
                            className="input"
                            rows={3}
                            maxLength={2000}
                            value={draft.evidence}
                            onChange={(e) => updateDraft(item.id, { evidence: e.target.value })}
                            style={{ paddingBlock: 10 }}
                          />
                        </label>

                        <label style={{ display: "grid", gap: 5, fontSize: 12, fontWeight: 600 }}>
                          Notes / Remaining Work
                          <textarea
                            className="input"
                            rows={2}
                            maxLength={2000}
                            value={draft.notes}
                            onChange={(e) => updateDraft(item.id, { notes: e.target.value })}
                            style={{ paddingBlock: 10 }}
                          />
                        </label>

                        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setExpandedId(null)}>
                            Close
                          </button>
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            disabled={savingId === item.id}
                            onClick={() => void saveItem(item.id)}
                            style={{ gap: 6 }}
                          >
                            {savingId === item.id ? <Loader2 size={13} className="spin" aria-hidden="true" /> : <Save size={13} aria-hidden="true" />}
                            Save & Sync Markdown
                          </button>
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </section>

            <footer style={{ fontSize: 12.5, color: "var(--text-muted)", display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 10, paddingTop: 10, borderTop: "1px solid var(--border)" }}>
              <span>Last persisted: {new Date(data.doc.updatedAt).toLocaleString()}</span>
              <span>Coordinate edits with the other coding agent via <code>AGENTS.md</code>.</span>
            </footer>
          </>
        )}
      </div>
    </div>
  );
}
