import { useEffect, useRef, useState } from "react";
import { NavLink } from "react-router-dom";
import { ChevronLeft, ChevronRight, X, AudioLines, ClipboardCheck, Plus } from "lucide-react";
import { navGroups } from "../lib/nav";
import { useStore } from "../lib/store";
import CreatorAvatar from "./CreatorAvatar";

export default function Sidebar({
  mobileOpen,
  onMobileClose,
  onNewProject,
}: {
  mobileOpen: boolean;
  onMobileClose?: () => void;
  onNewProject?: () => void;
}) {
  const { user } = useStore();
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem("wavelength_sidebar_collapsed") === "1";
    } catch {
      return false;
    }
  });
  const navRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      localStorage.setItem("wavelength_sidebar_collapsed", collapsed ? "1" : "0");
    } catch {
      // Storage may be unavailable in restricted browsing contexts.
    }
  }, [collapsed]);

  return (
    <aside
      className={`sidebar ${collapsed ? "collapsed" : ""} ${mobileOpen ? "open" : ""}`}
      aria-label="Main navigation"
    >
      {/* Brand */}
      <div className="sidebar-brand">
        <div
          className="sidebar-brand-logo"
          style={{ flexShrink: 0 }}
          aria-hidden="true"
        >
          {collapsed ? "W" : <AudioLines size={17} strokeWidth={2.5} />}
        </div>

        {!collapsed && (
          <div className="min-w-0 flex-1">
            <div className="sidebar-brand-text">Wavelength</div>
            <div className="sidebar-brand-sub">Creator Studio</div>
          </div>
        )}

        <button
          className="icon-btn hide-on-mobile"
          style={{ width: 28, height: 28, marginLeft: "auto", flexShrink: 0 }}
          onClick={() => setCollapsed(!collapsed)}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {collapsed ? <ChevronRight size={15} /> : <ChevronLeft size={15} />}
        </button>

        <button
          className="icon-btn show-on-mobile"
          style={{ width: 32, height: 32, marginLeft: "auto" }}
          onClick={onMobileClose}
          aria-label="Close sidebar"
        >
          <X size={16} />
        </button>
      </div>

      {/* Navigation */}
      <nav ref={navRef} className="sidebar-nav" aria-label="Studio navigation">
        {onNewProject && (
          <button
            type="button"
            className="sidebar-new-btn"
            onClick={() => {
              onMobileClose?.();
              onNewProject();
            }}
            aria-label="New Project"
            title={collapsed ? "New Project" : undefined}
          >
            <Plus size={16} strokeWidth={2.2} aria-hidden="true" />
            {!collapsed && <span>New Project</span>}
          </button>
        )}
        {navGroups.map((group) => (
          <div key={group.label} className="nav-group">
            <div className="nav-group-label">{group.label}</div>
            {group.items.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.path}
                  to={item.path}
                  className={({ isActive }) =>
                    `nav-item ${isActive ? "active" : ""}`
                  }
                  aria-label={item.label}
                  title={collapsed ? `${item.label} — ${item.desc || ""}` : undefined}
                  onClick={() => onMobileClose?.()}
                  style={
                    collapsed
                      ? {
                          flexDirection: "column",
                          alignItems: "center",
                          justifyContent: "center",
                          gap: 3,
                          padding: "8px 4px",
                        }
                      : undefined
                  }
                >
                  <span className="nav-item-icon" aria-hidden="true">
                    <Icon size={16} strokeWidth={2} />
                  </span>
                  {collapsed ? (
                    <span
                      style={{
                        fontSize: 9.5,
                        fontWeight: 600,
                        lineHeight: 1.1,
                        letterSpacing: "0.01em",
                        maxWidth: "100%",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {item.shortLabel || item.label}
                    </span>
                  ) : (
                    <>
                      <span className="nav-item-label">{item.label}</span>
                      {item.badge && (
                        <span
                          className="pill pill-coral"
                          style={{ marginLeft: "auto", fontSize: 9, padding: "2px 7px" }}
                        >
                          {item.badge}
                        </span>
                      )}
                    </>
                  )}
                </NavLink>
              );
            })}
          </div>
        ))}
        {import.meta.env.DEV && (
          <div className="nav-group">
            <div className="nav-group-label">Developer</div>
            <NavLink
              to="/dev/readiness"
              className={({ isActive }) => `nav-item ${isActive ? "active" : ""}`}
              aria-label="Launch readiness dashboard"
              title={collapsed ? "Launch Audit (dev only)" : undefined}
              onClick={() => onMobileClose?.()}
              style={
                collapsed
                  ? {
                      flexDirection: "column",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: 3,
                      padding: "8px 4px",
                    }
                  : undefined
              }
            >
              <span className="nav-item-icon" aria-hidden="true">
                <ClipboardCheck size={16} strokeWidth={2} />
              </span>
              {collapsed ? (
                <span style={{ fontSize: 9.5, fontWeight: 600, lineHeight: 1.1 }}>Audit</span>
              ) : (
                <span className="nav-item-label">Launch Audit</span>
              )}
            </NavLink>
          </div>
        )}
      </nav>

      {/* User Footer */}
      <div className="sidebar-footer">
        <NavLink
          to="/profile"
          className="nav-item"
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            width: "100%",
            padding: "8px 10px",
            textDecoration: "none",
          }}
          title={collapsed ? "Creator Profile" : undefined}
          onClick={() => onMobileClose?.()}
        >
          <div
            className="avatar"
            style={{
              width: 30,
              height: 30,
              fontSize: 10,
              flexShrink: 0,
              background:
                user?.avatar_color ||
                "linear-gradient(135deg, var(--grad-a), var(--grad-b))",
            }}
            aria-hidden="true"
          >
            <CreatorAvatar user={user} />
          </div>

          {!collapsed && (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                minWidth: 0,
                overflow: "hidden",
                textAlign: "left",
                gap: 1,
              }}
            >
              <span
                style={{
                  fontSize: "var(--text-sm)",
                  fontWeight: 600,
                  color: "var(--text)",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                  letterSpacing: "-0.01em",
                }}
              >
                {user?.name || "Creator"}
              </span>
              <span
                style={{
                  fontSize: 10.5,
                  color: "var(--text-dim)",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                  fontFamily: "var(--font-mono)",
                }}
              >
                {user?.handle ? `@${user.handle}` : "View Profile"}
              </span>
            </div>
          )}
        </NavLink>
      </div>
    </aside>
  );
}