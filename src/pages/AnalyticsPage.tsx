import CreatorLearning from "../components/CreatorLearning";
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
  background: "#14141A",
  border: "1px solid #2A2A35",
  borderRadius: 8,
  fontSize: 12,
  color: "#F5F5F7",
};

function formatNumber(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
  return String(n);
}

export default function AnalyticsPage() {
  const navigate = useNavigate();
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

  return (
    <div className="page-enter" style={{ display: "flex", flexDirection: "column", gap: 22, maxWidth: 1200, margin: "0 auto" }}>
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
          Channel Analytics
        </div>
        <h1 style={{ fontFamily: "var(--font-display)", fontSize: "clamp(24px, 3vw, 31px)", fontWeight: 700, margin: 0 }}>
          Recent Uploads Performance
        </h1>
        <p style={{ fontSize: 14, color: "var(--text-secondary)", marginTop: 4 }}>
          {hasLiveData && channelId
            ? `Live lifetime view counts from YouTube Data API for channel ${channelId}.`
            : "Connect a YouTube channel ID in Creator Profile with YOUTUBE_API_KEY configured on the server to view real upload stats."}
        </p>
      </div>

      <CreatorLearning />
      {error && <ErrorBanner message={error} />}

      {loading && <Spinner label="Fetching YouTube channel analytics…" />}

      {!loading && !hasLiveData && (
        <div className="card" style={{ padding: 28 }}>
          <EmptyState
            text={
              configured
                ? "Connected channel returned zero public uploads."
                : "No live YouTube analytics data yet. Set YOUTUBE_API_KEY on the server and add your YouTube channel ID (starts with UC…) in Creator Profile."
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
                <Bar dataKey="views" fill="#FF6B4A" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </>
      )}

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
