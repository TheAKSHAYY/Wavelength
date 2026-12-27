import { useState } from "react";
import type { ReactNode } from "react";
import {
  ArrowUpRight,
  Loader2,
  RefreshCw,
  AlertTriangle,
  Copy,
  Check,
  Sparkles,
  type LucideIcon,
} from "lucide-react";

export function SignalMeter({ value, tone = "amber" }: { value: number; tone?: "amber" | "mint" | "violet" }) {
  const bars = 10;
  const filled = Math.round(((value || 0) / 100) * bars);
  const colors: Record<string, string> = {
    amber: "var(--accent-amber)",
    mint: "var(--accent-mint)",
    violet: "var(--accent-light)",
  };
  return (
    <div style={{ display: "flex", alignItems: "flex-end", gap: 2, height: 20 }}>
      {Array.from({ length: bars }).map((_, index) => (
        <div
          key={index}
          style={{
            width: 3,
            height: 4 + index * 1.6,
            borderRadius: 1,
            background: index < filled ? colors[tone] : "var(--border)",
          }}
        />
      ))}
    </div>
  );
}

export function StatCard({
  label,
  value,
  delta,
  icon: Icon,
}: {
  label: string;
  value: number | string;
  delta?: string;
  icon: LucideIcon;
}) {
  return (
    <div className="kpi-card">
      <div className="kpi-card-icon">
        <Icon size={18} />
      </div>
      <div className="kpi-card-label">{label}</div>
      <div className="kpi-card-value">{value}</div>
      {delta && (
        <div className="kpi-card-change up">
          <ArrowUpRight size={12} /> {delta}
        </div>
      )}
    </div>
  );
}

export function SectionHeader({
  eyebrow,
  title,
  action,
  onAction,
  loading,
}: {
  eyebrow?: string;
  title: string;
  action?: string;
  onAction?: () => void;
  loading?: boolean;
}) {
  return (
    <div className="section-header">
      <div>
        {eyebrow && <div className="section-header-label">{eyebrow}</div>}
        <h2 className="section-header-title">{title}</h2>
      </div>
      {action && (
        <button className="btn btn-ghost btn-sm" onClick={onAction} disabled={loading}>
          {loading ? <Loader2 size={12} className="spin" /> : <RefreshCw size={12} />} {action}
        </button>
      )}
    </div>
  );
}

export function EmptyState({ text, action }: { text: string; action?: ReactNode }) {
  return (
    <div className="empty-state">
      <div className="empty-state-icon">
        <Sparkles size={20} />
      </div>
      <div className="empty-state-title">Nothing yet</div>
      <div className="empty-state-desc">{text}</div>
      {action && <div className="empty-state-action">{action}</div>}
    </div>
  );
}

import { ApiError } from "../lib/client";

export function ErrorBanner({
  message,
  error,
  detail,
  onRetry,
  onDismiss,
}: {
  message?: string;
  error?: string;
  detail?: ApiError | Error | null;
  onRetry?: () => void;
  onDismiss?: () => void;
}) {
  const [showDetails, setShowDetails] = useState(false);
  const text = message || error || detail?.message;
  if (!text) return null;

  const apiErr = detail instanceof ApiError ? detail : null;
  const recovery = apiErr?.recovery;
  const code = apiErr?.code;
  const provider = apiErr?.provider;
  const details = apiErr?.details || [];
  const canRetry = Boolean(onRetry) && (apiErr?.retryable !== false);

  return (
    <div
      className="error-banner"
      role="alert"
      style={{ display: "flex", flexDirection: "column", gap: 8, padding: "12px 14px" }}
    >
      <div style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
        <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
        <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 4 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <span style={{ fontWeight: 700, fontSize: 13.5 }}>{text}</span>
            {provider && (
              <span
                style={{
                  fontFamily: "var(--font-mono)",
                  fontSize: 10.5,
                  padding: "2px 6px",
                  borderRadius: 4,
                  background: "rgba(248, 113, 113, 0.16)",
                  border: "1px solid rgba(248, 113, 113, 0.35)",
                }}
              >
                {provider}{code ? ` · ${code}` : ""}
              </span>
            )}
          </div>
          {recovery && (
            <div style={{ fontSize: 12.5, color: "var(--text-primary)", opacity: 0.9, lineHeight: 1.45 }}>
              <strong>How to fix:</strong> {recovery}
            </div>
          )}
          {details.length > 1 && (
            <button
              type="button"
              onClick={() => setShowDetails((v) => !v)}
              style={{
                alignSelf: "flex-start",
                background: "none",
                border: "none",
                padding: 0,
                fontSize: 11.5,
                color: "var(--text-muted)",
                textDecoration: "underline",
                cursor: "pointer",
                marginTop: 2,
              }}
            >
              {showDetails ? "Hide provider attempts" : `Show all ${details.length} provider attempts`}
            </button>
          )}
          {showDetails && details.length > 0 && (
            <ul style={{ margin: "4px 0 0 16px", padding: 0, fontSize: 12, color: "var(--text-secondary)", lineHeight: 1.5 }}>
              {details.map((d, i) => (
                <li key={`${d.provider}-${i}`}>
                  <strong>{d.provider}</strong> ({d.code}{d.httpStatus ? ` HTTP ${d.httpStatus}` : ""}): {d.reason}
                </li>
              ))}
            </ul>
          )}
        </div>
        <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
          {canRetry && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={onRetry}>
              Retry
            </button>
          )}
          {onDismiss && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={onDismiss}
              style={{ color: "var(--text-muted)", padding: "2px 8px" }}
            >
              Dismiss
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function Spinner({ label }: { label?: string }) {
  return (
    <div className="spinner">
      <div className="typing-indicator">
        <span />
        <span />
        <span />
      </div>
      {label && <span>{label}</span>}
    </div>
  );
}

export function PanelCard({
  title,
  eyebrow,
  children,
  actions,
}: {
  title: string;
  eyebrow?: string;
  children: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="card" style={{ padding: 24 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 20, gap: 12, flexWrap: "wrap" }}>
        <div>
          {eyebrow && <div className="section-header-label">{eyebrow}</div>}
          <h2 style={{ fontFamily: "var(--font-display)", fontSize: 18, fontWeight: 600, margin: 0, color: "var(--text)" }}>{title}</h2>
        </div>
        {actions}
      </div>
      {children}
    </div>
  );
}

export function Pill({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "mint" | "amber" | "red" | "violet" | "blue" }) {
  return <span className={`pill pill-${tone}`}>{children}</span>;
}

export function CopyButton({ text, label }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      className="btn btn-ghost btn-sm"
      onClick={() => {
        navigator.clipboard?.writeText(text).catch(() => {});
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
      aria-label={label || "Copy"}
      style={{ display: "inline-flex", alignItems: "center", gap: 5 }}
    >
      {copied ? <Check size={12} color="var(--accent-mint)" /> : <Copy size={12} />}
      {label && <span>{copied ? "Copied!" : label}</span>}
    </button>
  );
}