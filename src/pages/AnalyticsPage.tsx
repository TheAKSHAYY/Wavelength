import CreatorLearning from "../components/CreatorLearning";
import { useStore } from "../lib/store";
import { buildAnalyticsEvidence } from "../lib/evidenceTools";
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  ResponsiveContainer,
  Tooltip,
  CartesianGrid,
} from "recharts";
import { ArrowRight, BarChart3, Eye, TrendingUp, Video, Youtube } from "lucide-react";
import { EmptyState, ErrorBanner, Spinner } from "../components/SharedUI";
import { api } from "../lib/client";
import type { VideoStat } from "../types";

const tooltipStyle = {
  background: "var(--surface-2)",
  border: "1px solid var(--border-light)",
  borderRadius: 8,
  fontSize: 12.5,
  color: "var(--text-primary)",
};

function formatNumber(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
  return String(n);
}

export default function AnalyticsPage() {
  const navigate = useNavigate();
  const { state } = useStore();
  const [stats, setStats] = useState<VideoStat[] | null>(null);
  const [channelId, setChannelId] = useState<string | null>(null);
  const [configured, setConfigured] = useState<boolean>(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await api.get<{
          configured: boolean;
          data: VideoStat[] | null;
          channelId: string | null;
        }>("/api/youtube/analytics");
        if (!active) return;
        setConfigured(Boolean(res.configured));
        setChannelId(res.channelId || null);
        setStats(Array.isArray(res.data) ? res.data : null);
      } catch (e) {
        if (!active) return;
        setConfigured(false);
        setError(e instanceof Error ? e.message : "Couldn't load YouTube analytics.");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const chartData = useMemo(() => {
    if (!stats) return [];
    return stats.map((v) => ({
      shortTitle: v.title.length > 22 ? `${v.title.slice(0, 20)}…` : v.title,
      title: v.title,
      views: v.views,
      date: v.publishedAt
        ? new Date(v.publishedAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })
        : "",
    }));
  }, [stats]);

  const summary = useMemo(() => {
    if (!stats || stats.length === 0) return null;
    const totalViews = stats.reduce((sum, v) => sum + v.views, 0);
    const avgViews = Math.round(totalViews / stats.length);
    const topVideo = stats.reduce((best, v) => (v.views > best.views ? v : best), stats[0]);
    return { totalViews, avgViews, topVideo };
  }, [stats]);

  const hasLiveData = configured && chartData.length > 0;
  const evidence = useMemo(() => buildAnalyticsEvidence(state.projects || [], hasLiveData ? stats : null), [hasLiveData, state.projects, stats]);

  return (
    <div className="page-enter work-page analytics-work" style={{ display: "flex", flexDirection: "column", gap: 22, maxWidth: 1200, margin: "0 auto" }}>
      <div>
        <div
          style={{
            fontSize: 12,
            fontFamily: "var(--font-mono)",
            color: "var(--accent)",
            letterSpacing: "0.06em",
            textTransform: "uppercase",
            fontWeight: 600,
            marginBottom: 4,
          }}
        >
          YouTube · Recent uploads
        </div>
        <h1 style={{ fontFamily: "var(--font-display)", fontSize: "clamp(24px, 3vw, 31px)", fontWeight: 700, margin: 0 }}>
          Channel analytics
        </h1>
        <p style={{ fontSize: 14, color: "var(--text-secondary)", marginTop: 4 }}>
          {hasLiveData && channelId
            ? `Public lifetime views for connected channel ${channelId}.`
            : "Public YouTube views appear here once your channel is connected and stats are available."}
        </p>
      </div>

      <details className="analytics-key">
        <summary>How views and click-through rates are measured</summary>
      <div
        className="card"
        style={{
          padding: "14px 18px",
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))",
          gap: 14,
          background: "var(--surface-2)",
        }}
      >
        <div>
          <strong style={{ fontSize: 13, color: "var(--text-primary)" }}>Public views</strong>
          <p style={{ fontSize: 13, color: "var(--text-secondary)", margin: "4px 0 0" }}>
            Lifetime counts from YouTube for recent uploads. Views alone never tell us click-through rate.
          </p>
        </div>
        <div>
          <strong style={{ fontSize: 13, color: "var(--text-primary)" }}>Creator-entered CTR</strong>
          <p style={{ fontSize: 13, color: "var(--text-secondary)", margin: "4px 0 0" }}>
            Optional first-week impressions and CTR you copy from YouTube Studio. Used only when history learning is on.
          </p>
        </div>
      </div>

      </details>
      {error && <ErrorBanner message={error} />}

      {loading && <Spinner label="Fetching YouTube channel analytics…" />}

      {!loading && !hasLiveData && (
        <div className="card" style={{ padding: 28 }}>
          <EmptyState
            text={
              configured
                ? "Your connected channel has no public uploads yet."
                : "Public upload stats aren’t connected yet. Add your YouTube channel ID in Creator Profile to view recent uploads once analytics is enabled for this workspace."
            }
            action={
              <button type="button" className="btn btn-primary" onClick={() => navigate("/profile")} style={{ gap: 6 }}>
                <Youtube size={15} aria-hidden="true" />
                Open Creator Profile
              </button>
            }
          />
        </div>
      )}

      {!loading && hasLiveData && summary && (
        <>
          {/* Real KPI Summary */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 14 }}>
            <div className="card" style={{ padding: 18 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, color: "var(--text-secondary)", fontSize: 12, fontFamily: "var(--font-mono)", textTransform: "uppercase" }}>
                <Eye size={14} color="var(--accent)" aria-hidden="true" />
                Total Views ({stats!.length} uploads)
              </div>
              <div style={{ fontFamily: "var(--font-display)", fontSize: 28, fontWeight: 700, marginTop: 6, color: "var(--text-primary)" }}>
                {formatNumber(summary.totalViews)}
              </div>
            </div>

            <div className="card" style={{ padding: 18 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, color: "var(--text-secondary)", fontSize: 12, fontFamily: "var(--font-mono)", textTransform: "uppercase" }}>
                <BarChart3 size={14} color="var(--accent-mint)" aria-hidden="true" />
                Average / Upload
              </div>
              <div style={{ fontFamily: "var(--font-display)", fontSize: 28, fontWeight: 700, marginTop: 6, color: "var(--text-primary)" }}>
                {formatNumber(summary.avgViews)}
              </div>
            </div>

            <div className="card" style={{ padding: 18 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, color: "var(--text-secondary)", fontSize: 12, fontFamily: "var(--font-mono)", textTransform: "uppercase" }}>
                <TrendingUp size={14} color="var(--accent-amber)" aria-hidden="true" />
                Top Upload
              </div>
              <div style={{ fontSize: 14, fontWeight: 600, marginTop: 6, color: "var(--text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={summary.topVideo.title}>
                {summary.topVideo.title}
              </div>
              <div style={{ fontSize: 12, fontFamily: "var(--font-mono)", color: "var(--text-secondary)", marginTop: 2 }}>
                {formatNumber(summary.topVideo.views)} views
              </div>
            </div>
          </div>

          {/* Real Chart backed by `stats` */}
          <div className="card" style={{ padding: "clamp(18px, 3vw, 24px)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16, flexWrap: "wrap", gap: 8 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <Video size={18} color="var(--accent)" aria-hidden="true" />
                <h2 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>Views per Recent Video</h2>
              </div>
              <span style={{ fontSize: 11.5, color: "var(--accent-mint)", fontFamily: "var(--font-mono)", fontWeight: 700 }}>
                LIVE DATA
              </span>
            </div>

            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
                <CartesianGrid stroke="var(--border)" vertical={false} />
                <XAxis dataKey="date" stroke="var(--text-secondary)" fontSize={12} tickLine={false} axisLine={false} />
                <YAxis stroke="var(--text-secondary)" fontSize={12} tickLine={false} axisLine={false} width={50} tickFormatter={formatNumber} />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(value: number) => [`${value.toLocaleString()} views`, "Views"]}
                  labelFormatter={(_label, payload) => payload?.[0]?.payload?.title || ""}
                />
                <Bar dataKey="views" fill="var(--accent)" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </>
      )}

      <CreatorLearning />

      {/* P3: Evidence Breakdown, Missing-Data Integrity & Experiment */}
      <section className="card" style={{ padding: 20, display: "grid", gap: 14 }}>
        <h2 style={{ fontSize: 17, margin: 0 }}>What your data shows</h2>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 190px), 1fr))", gap: 10 }}>
          <div style={{ padding: 12, borderRadius: 10, background: "var(--surface-2)", border: "1px solid var(--border)" }}>
            <small style={{ color: "var(--text-muted)", fontFamily: "var(--font-mono)", textTransform: "uppercase", fontSize: 10.5 }}>Public views</small>
            <div style={{ fontSize: 20, fontWeight: 700, marginTop: 4 }}>
              {evidence.publicTotalViews !== null ? formatNumber(evidence.publicTotalViews) : "—"}
            </div>
            <small style={{ color: "var(--text-secondary)", fontSize: 11.5 }}>
              {evidence.publicUploadCount !== null ? `n=${evidence.publicUploadCount} uploads` : "Not connected"}
            </small>
          </div>
          <div style={{ padding: 12, borderRadius: 10, background: "var(--surface-2)", border: "1px solid var(--border)" }}>
            <small style={{ color: "var(--text-muted)", fontFamily: "var(--font-mono)", textTransform: "uppercase", fontSize: 10.5 }}>Watch time &amp; retention</small>
            <div style={{ fontSize: 14, fontWeight: 600, marginTop: 6, color: "var(--text-secondary)" }}>Unavailable</div>
            <small style={{ color: "var(--text-muted)", fontSize: 11.5 }}>Requires YouTube Analytics OAuth</small>
          </div>
          {evidence.ctrByFormat.map((row) => (
            <div key={row.format} style={{ padding: 12, borderRadius: 10, background: "var(--surface-2)", border: "1px solid var(--border)" }}>
              <small style={{ color: "var(--text-muted)", fontFamily: "var(--font-mono)", textTransform: "uppercase", fontSize: 10.5 }}>
                {row.format} · 7-day CTR
              </small>
              <div style={{ fontSize: 20, fontWeight: 700, marginTop: 4 }}>
                {row.medianCtr !== null ? `${row.medianCtr}%` : "—"}
              </div>
              <small style={{ color: "var(--text-secondary)", fontSize: 11.5 }}>
                {row.sampleSize > 0 ? `Creator-entered · n=${row.sampleSize}` : "No entries yet"}
              </small>
            </div>
          ))}
        </div>
        <div style={{ padding: 12, borderRadius: 10, background: "var(--surface-2)", border: "1px solid var(--select-border)", display: "grid", gap: 4, fontSize: 13 }}>
          <strong style={{ fontSize: 12, fontFamily: "var(--font-mono)", color: "var(--select-ink)", textTransform: "uppercase" }}>
            Suggested experiment · Review {evidence.experiment.reviewDate}
          </strong>
          <span>{evidence.experiment.hypothesis}</span>
          <small style={{ color: "var(--text-secondary)" }}><strong>Metric:</strong> {evidence.experiment.metric}</small>
          <small style={{ color: "var(--text-muted)" }}>{evidence.experiment.caveat}</small>
        </div>
        <ul style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 4, fontSize: 12.5, color: "var(--text-secondary)" }}>
          {evidence.sampleCaveats.map((c) => <li key={c}>{c}</li>)}
        </ul>
      </section>
      {/* Next action */}
      <div
        className="card"
        style={{
          padding: "16px 20px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 12,
        }}
      >
        <div>
          <div style={{ fontSize: 14, fontWeight: 700, color: "var(--text-primary)" }}>
            Plan your next upload
          </div>
          <div style={{ fontSize: 13, color: "var(--text-secondary)", marginTop: 2 }}>
            Turn your top-performing angles into new researched topics and Shorts blueprints.
          </div>
        </div>
        <button
          type="button"
          onClick={() => navigate("/research")}
          className="btn btn-primary"
          style={{ gap: 6 }}
        >
          Open Topic Research <ArrowRight size={14} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
