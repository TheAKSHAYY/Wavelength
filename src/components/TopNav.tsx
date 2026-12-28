import { useTheme, setTheme } from "../lib/theme";
import StudioDialog from "./StudioDialog";
import { useState, useEffect, useRef, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { useStore } from "../lib/store";
import CreatorAvatar from "./CreatorAvatar";
import {
  Search,
  Bell,
  Menu,
  LogOut,
  Loader2,
  Sun,
  Moon,
  Settings,
  User,
  Check,
  AlertTriangle,
  WifiOff,
} from "lucide-react";

import { allNavItems } from "../lib/nav";
import CreateProjectModal from "./CreateProjectModal";
import { pathForStartStep } from "../lib/project";

interface NotificationItem {
  id: string;
  title: string;
  message: string;
  time: string;
  read: boolean;
  type: "system" | "youtube" | "ai";
}

const INITIAL_NOTIFICATIONS: NotificationItem[] = [
  {
    id: "notif-1",
    title: "Welcome to Wavelength",
    message: "Set your channel niche in Creator Profile to personalize research, titles, and scripts.",
    time: "Just now",
    read: false,
    type: "system",
  },
  {
    id: "notif-2",
    title: "Title & Thumbnail Studio",
    message: "Pair 6 distinct title angles with live feed previews and baked thumbnail exports.",
    time: "Ready",
    read: false,
    type: "ai",
  },
];

function loadSavedNotifications(): NotificationItem[] {
  try {
    const raw = localStorage.getItem("wavelength_notifications");
    if (!raw) return INITIAL_NOTIFICATIONS;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as NotificationItem[]) : INITIAL_NOTIFICATIONS;
  } catch {
    return INITIAL_NOTIFICATIONS;
  }
}

function saveNotifications(items: NotificationItem[]) {
  try {
    localStorage.setItem("wavelength_notifications", JSON.stringify(items));
  } catch {
    // Storage may be disabled in private browsing contexts.
  }
}

const cmdItems = allNavItems;

export default function TopNav({
  onMenuClick,
  createOpen: controlledCreateOpen,
  onCreateOpenChange,
  online = true,
}: {
  onMenuClick: () => void;
  createOpen?: boolean;
  onCreateOpenChange?: (open: boolean) => void;
  online?: boolean;
}) {
  const navigate = useNavigate();
  const { user, logout, createProject, setCurrentProject, saveStatus, saveConflict, retrySave } = useStore();
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState("");
  const [localCreateOpen, setLocalCreateOpen] = useState(false);
  const createModalOpen = controlledCreateOpen ?? localCreateOpen;
  const setCreateModalOpen = useCallback((next: boolean) => {
    setLocalCreateOpen(next);
    onCreateOpenChange?.(next);
  }, [onCreateOpenChange]);
  const theme = useTheme();
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>(loadSavedNotifications);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  const handleCreateProject = (payload: {
    topic: string;
    contentType: "Short" | "Full Video" | "Thumbnail";
    language: "English" | "Hindi" | "Hinglish";
    tone: string;
    startStep: "research" | "packaging" | "shorts" | "script";
  }) => {
    const proj = createProject({
      title: payload.topic,
      topic: payload.topic,
      contentType: payload.contentType,
      language: payload.language,
      tone: payload.tone,
    });
    setCurrentProject(proj.id);
    navigate(pathForStartStep(payload.startStep), {
      state: { projectId: proj.id, topic: proj.topic, title: proj.title },
    });
  };

  // Close dropdowns on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    if (cmdOpen && inputRef.current) {
      inputRef.current.focus();
    }
  }, [cmdOpen]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (document.querySelector("dialog[open]") && !cmdOpen) return;
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setCmdOpen((v) => !v);
      }
      if (e.key === "Escape") {
        setCmdOpen(false);
        setNotifOpen(false);
        setProfileOpen(false);
        setCreateModalOpen(false);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [cmdOpen, setCreateModalOpen]);

  const toggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
  };

  const handleLogout = async () => {
    setLogoutError(false);
    setLoggingOut(true);
    try {
      await logout();
    } catch {
      setProfileOpen(true);
      setLogoutError(true);
    } finally {
      setLoggingOut(false);
    }
  };

  const markAllRead = () => {
    const updated = notifications.map((n) => ({ ...n, read: true }));
    setNotifications(updated);
    saveNotifications(updated);
  };

  const clearNotifications = () => {
    setNotifications([]);
    saveNotifications([]);
  };

  const unreadCount = notifications.filter((n) => !n.read).length;

  const filtered = cmdItems.filter(
    (item) =>
      item.label.toLowerCase().includes(cmdQuery.toLowerCase()) ||
      (item.group || "").toLowerCase().includes(cmdQuery.toLowerCase())
  );

  const handleCmdSelect = (path: string) => {
    setCmdOpen(false);
    setCmdQuery("");
    navigate(path);
  };

  return (
    <>
      <header className="topbar">
        <button
          className="icon-btn show-on-mobile"
          onClick={onMenuClick}
          aria-label="Open menu"
          title="Open menu"
        >
          <Menu size={18} />
        </button>

        <button type="button" className="topbar-search" onClick={() => setCmdOpen(true)} style={{ cursor: "pointer" }}>
          <Search size={14} color="var(--text-dim)" />
          <span>Search studio tools</span>
          <kbd>Ctrl K</kbd>
        </button>

        <div className="topbar-actions" style={{ position: "relative" }}>
          {/* Honest live workspace save & connection indicator */}
          {(!online || saveStatus !== "idle") && (
            <div
              className="hide-on-mobile topbar-save-pill"
              data-status={!online ? "offline" : saveStatus}
              role="status"
              aria-live="polite"
              title={
                !online
                  ? "You are offline. Changes stay in this tab until connection returns."
                  : saveStatus === "error"
                    ? "Workspace sync failed — check the alert banner above."
                    : "Your workspace syncs automatically to your account."
              }
            >
              {!online ? (
                <>
                  <WifiOff size={12} aria-hidden="true" /> Offline
                </>
              ) : saveStatus === "saving" ? (
                <>
                  <Loader2 size={12} className="spin" aria-hidden="true" /> Saving…
                </>
              ) : saveStatus === "saved" ? (
                <>
                  <Check size={12} aria-hidden="true" /> Saved
                </>
              ) : saveConflict ? (
                <>
                  <AlertTriangle size={12} aria-hidden="true" /> Review conflict
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => void retrySave()}
                  style={{ display: "inline-flex", alignItems: "center", gap: 4, background: "none", border: 0, color: "inherit", font: "inherit", padding: 0, cursor: "pointer" }}
                  title="Sync failed — click to retry saving your workspace"
                >
                  <AlertTriangle size={12} aria-hidden="true" /> Retry save
                </button>
              )}
            </div>
          )}

          {/* Mobile New Project trigger (desktop uses quiet sidebar button) */}
          <button
            type="button"
            onClick={() => setCreateModalOpen(true)}
            aria-label="New Project"
            className="btn btn-secondary topbar-create show-on-mobile"
            style={{
              padding: "6px 14px",
              fontSize: "var(--text-xs, 12px)",
              fontWeight: 600,
              gap: 6,
              borderRadius: "var(--radius-sm)",
            }}
          >
            <span aria-hidden="true">+</span><span>New Project</span>
          </button>

          {/* Mobile Search Icon */}
          <button
            className="icon-btn show-on-mobile"
            onClick={() => setCmdOpen(true)}
            aria-label="Search tools"
            title="Search tools & commands"
          >
            <Search size={16} />
          </button>

          {/* Theme Toggle */}
          <button className="icon-btn" onClick={toggleTheme} aria-label="Toggle theme" title={`Switch to ${theme === "dark" ? "Light" : "Dark"} mode`}>
            {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
          </button>

          {/* Notifications Dropdown */}
          <div ref={notifRef} style={{ position: "relative" }}>
            <button
              className="icon-btn"
              onClick={() => {
                setNotifOpen((v) => !v);
                setProfileOpen(false);
              }}
              aria-label="Notifications"
              aria-expanded={notifOpen}
              title="System Notifications"
              style={{ position: "relative" }}
            >
              <Bell size={16} />
              {unreadCount > 0 && <span className="badge" style={{ background: "var(--accent)" }} />}
            </button>

            {notifOpen && (
              <div
                className="dropdown-popover"
                style={{
                  width: 320,
                  padding: 16,
                  display: "flex",
                  flexDirection: "column",
                  gap: 10,
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span style={{ fontSize: 13, fontWeight: 700 }}>Notifications ({unreadCount})</span>
                  <div style={{ display: "flex", gap: 6 }}>
                    {unreadCount > 0 && (
                      <button
                        onClick={markAllRead}
                        style={{ fontSize: 11, background: "none", border: "none", color: "var(--accent)", cursor: "pointer", fontWeight: 600 }}
                      >
                        Mark all read
                      </button>
                    )}
                    {notifications.length > 0 && (
                      <button
                        onClick={clearNotifications}
                        style={{ fontSize: 11, background: "none", border: "none", color: "var(--text-dim)", cursor: "pointer" }}
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: 8, maxHeight: 280, overflowY: "auto" }}>
                  {notifications.length === 0 && (
                    <div style={{ padding: "16px 0", textAlign: "center", fontSize: 12.5, color: "var(--text-dim)" }}>
                      No new notifications
                    </div>
                  )}
                  {notifications.map((n) => (
                    <div
                      key={n.id}
                      className="notif-item"
                      data-unread={!n.read}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <span style={{ fontSize: 12, fontWeight: 700, color: "var(--text-primary)" }}>{n.title}</span>
                        <span style={{ fontSize: 10.5, color: "var(--text-dim)" }}>{n.time}</span>
                      </div>
                      <div style={{ fontSize: 11.5, color: "var(--text-secondary)", lineHeight: 1.4 }}>{n.message}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* User Profile Avatar & Dropdown */}
          <div ref={profileRef} style={{ position: "relative" }}>
            <button type="button" aria-label="Account menu" aria-expanded={profileOpen}
              className="avatar"
              onClick={() => {
                setProfileOpen((v) => !v);
                setNotifOpen(false);
              }}
              style={{
                cursor: "pointer",
                background: user?.avatar_color || "var(--accent)",
                color: "var(--accent-foreground)",
                fontWeight: 700,
              }}
              title={user?.email || "Creator Profile"}
            >
              <CreatorAvatar user={user} />
            </button>

            {profileOpen && (
              <div
                className="dropdown-popover"
                style={{
                  width: 280,
                  padding: 14,
                  display: "flex",
                  flexDirection: "column",
                  gap: 10,
                }}
              >
                <button
                  type="button"
                  style={{
                    width: "100%",
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                    padding: "4px 6px 10px 6px",
                    background: "transparent",
                    border: "none",
                    borderBottom: "1px solid var(--border)",
                    cursor: "pointer",
                    textAlign: "left",
                    color: "inherit",
                  }}
                  onClick={() => {
                    setProfileOpen(false);
                    navigate("/profile");
                  }}
                >
                  <div
                    className="avatar"
                    style={{
                      background: user?.avatar_color || undefined,
                      color: "#fff",
                      fontWeight: 700,
                      width: 36,
                      height: 36,
                      borderRadius: "var(--radius-md)",
                    }}
                  >
                    <CreatorAvatar user={user} />
                  </div>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontSize: 13, fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {user?.name || "Creator"}
                    </div>
                    <div style={{ fontSize: 11, color: "var(--text-dim)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {user?.handle ? `@${user.handle}` : user?.email || ""}
                    </div>
                  </div>
                </button>

                <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                  <button
                    onClick={() => {
                      setProfileOpen(false);
                      navigate("/profile");
                    }}
                    className="dropdown-menu-item"
                  >
                    <User size={15} color="var(--accent-primary)" /> Creator Profile
                  </button>

                  <button
                    onClick={() => {
                      setProfileOpen(false);
                      navigate("/settings");
                    }}
                    className="dropdown-menu-item"
                  >
                    <Settings size={15} /> Dashboard Settings
                  </button>

                  <button
                    onClick={() => {
                      setProfileOpen(false);
                      toggleTheme();
                    }}
                    className="dropdown-menu-item"
                  >
                    {theme === "dark" ? <Sun size={15} color="var(--accent-amber)" /> : <Moon size={15} color="var(--accent-primary)" />}{" "}
                    {theme === "dark" ? "Light Mode" : "Dark Mode"}
                  </button>

                  <button
                    onClick={handleLogout}
                    disabled={loggingOut}
                    className="dropdown-menu-item danger"
                  >
                    {loggingOut ? <Loader2 size={15} className="spin" /> : <LogOut size={15} />} Log Out
                  </button>
                  {logoutError && (
                    <p role="alert" style={{ padding: 12, fontSize: 13 }}>
                      Sign-out could not be confirmed. Check your connection and try again.
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      {cmdOpen && (
        <StudioDialog label="Search studio tools" onClose={() => setCmdOpen(false)}>
          <div className="cmd-palette" onClick={(e) => e.stopPropagation()}>
            <input
              ref={inputRef}
              className="cmd-input"
              aria-label="Search studio tools"
              placeholder="Search studio tools…"
              onKeyDown={event => {
                if (event.key === "Enter" && filtered[0]) { event.preventDefault(); handleCmdSelect(filtered[0].path); }
                if (event.key === "ArrowDown") event.currentTarget.parentElement?.querySelector<HTMLButtonElement>(".cmd-item")?.focus();
              }}
              value={cmdQuery}
              onChange={(e) => setCmdQuery(e.target.value)}
              autoFocus
            />
            <div className="cmd-results">
              {filtered.length === 0 && (
                <div style={{ padding: "12px 16px", color: "var(--text-dim)", fontSize: 13 }}>
                  No results found
                </div>
              )}
              {filtered.map((item) => {
                const Icon = item.icon;
                return (
                  <button type="button"
                    key={item.path}
                    className="cmd-item"
                    onClick={() => handleCmdSelect(item.path)}
                  >
                    <div className="cmd-item-icon">
                      <Icon size={14} />
                    </div>
                    <span className="cmd-item-label">{item.label}</span>
                    <span className="cmd-item-hint">{item.group}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </StudioDialog>
      )}

      {/* Unified New Video Project Modal */}
      <CreateProjectModal
        open={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        defaultTone={user?.tone || "Direct & Punchy"}
        onConfirm={handleCreateProject}
      />
    </>
  );
}
