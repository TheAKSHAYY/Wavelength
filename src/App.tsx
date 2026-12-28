import { lazy, Suspense, useEffect, useState } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { AlertTriangle, Loader2, RotateCcw, AudioLines } from "lucide-react";
import { StoreProvider, useStore } from "./lib/store";
import { ErrorBoundary } from "./components/ErrorBoundary";
import ChannelSetup from "./components/ChannelSetup";
import { missingQuestions } from "./lib/channelSetup";
import Sidebar from "./components/Sidebar";
import TopNav from "./components/TopNav";
import BottomNav from "./components/BottomNav";
import { ToastProvider } from "./components/ui";

const LandingPage = lazy(() => import("./pages/LandingPage"));
const AuthPage = lazy(() => import("./pages/AuthPage"));
const LegalPage = lazy(() => import("./pages/LegalPage"));
const DashboardPage = lazy(() => import("./pages/DashboardPage"));
const ProjectsPage = lazy(() => import("./pages/ProjectsPage"));
const ResearchPage = lazy(() => import("./pages/ResearchPage"));
const PackagingPage = lazy(() => import("./pages/PackagingPage"));
const ScriptPage = lazy(() => import("./pages/ScriptPage"));
const ShortsPage = lazy(() => import("./pages/ShortsPage"));
const CalendarPage = lazy(() => import("./pages/CalendarPage"));
const AnalyticsPage = lazy(() => import("./pages/AnalyticsPage"));
const SettingsPage = lazy(() => import("./pages/SettingsPage"));
const ProfilePage = lazy(() => import("./pages/ProfilePage"));
const Chat = lazy(() => import("./components/Chat"));

function Splash() {
  return (
    <div
      style={{
        display: "grid",
        placeItems: "center",
        minHeight: "100vh",
        padding: 24,
        background: "var(--bg)",
      }}
    >
      <div
        className="card scale-in"
        style={{
          padding: "24px 32px",
          display: "flex",
          alignItems: "center",
          gap: 16,
          background: "var(--surface)",
          border: "1px solid var(--border)",
          borderRadius: "var(--radius-md)",
        }}
      >
        <div
          style={{
            width: 44,
            height: 44,
            borderRadius: 8,
            background: "var(--accent)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: "#0B0B0F",
            flexShrink: 0,
          }}
        >
          <AudioLines size={22} strokeWidth={2.5} aria-hidden="true" />
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
          <div
            style={{
              fontFamily: "var(--font-display)",
              fontSize: 20,
              fontWeight: 700,
              letterSpacing: "-0.025em",
              color: "var(--text-primary)",
            }}
          >
            Wavelength
          </div>
          <div
            style={{
              color: "var(--text-muted)",
              fontSize: 12,
              fontFamily: "var(--font-mono)",
              letterSpacing: "0.06em",
            }}
          >
            Initializing studio…
          </div>
        </div>
        <Loader2 size={16} className="spin" color="var(--accent)" aria-hidden="true" />
      </div>
    </div>
  );
}

function PageFallback() {
  return (
    <div style={{ padding: 40, display: "grid", placeItems: "center", minHeight: "60vh" }}>
      <div className="card scale-in" style={{ padding: "14px 20px", display: "flex", alignItems: "center", gap: 10 }}>
        <Loader2 size={16} className="spin" color="var(--accent)" aria-hidden="true" />
        <span style={{ color: "var(--text-muted)", fontSize: "var(--text-sm)", fontFamily: "var(--font-mono)" }}>
          Loading…
        </span>
      </div>
    </div>
  );
}

function SaveErrorBanner() {
  const { saveStatus, saveError, reloadState } = useStore();
  if (saveStatus !== "error" || !saveError) return null;
  return (
    <div
      role="alert"
      style={{
        display: "flex",
        alignItems: "center",
        gap: 10,
        padding: "10px 20px",
        background: "rgba(248, 113, 113, 0.12)",
        borderBottom: "1px solid rgba(248, 113, 113, 0.35)",
        color: "var(--text-primary)",
        fontSize: 13,
      }}
    >
      <AlertTriangle size={15} color="var(--accent-red)" aria-hidden="true" />
      <span style={{ flex: 1 }}>{saveError}</span>
      <button
        type="button"
        className="btn btn-secondary btn-sm"
        onClick={() => void reloadState()}
        style={{ gap: 6 }}
      >
        <RotateCcw size={12} aria-hidden="true" />
        Reload
      </button>
    </div>
  );
}

function AppLayout() {
  const { user, booting, ready, state } = useStore();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    window.scrollTo(0, 0);
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    document.body.classList.toggle("sidebar-open", mobileOpen);
    return () => document.body.classList.remove("sidebar-open");
  }, [mobileOpen]);

  // A UI hint only. Private routes still wait for the server session and workspace.
  const [returning] = useState(() => {
    try { return localStorage.getItem("wl:studio-visit") === "1"; }
    catch { return false; }
  });
  useEffect(() => {
    if (booting) return;
    try {
      if (user) localStorage.setItem("wl:studio-visit", "1");
      else localStorage.removeItem("wl:studio-visit");
    } catch { /* Storage is optional. */ }
  }, [booting, user]);

  if (booting && (returning || location.pathname !== "/")) return <Splash />;

  if (booting || !user) {
    return (
      <Suspense fallback={<Splash />}>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/auth" element={<AuthPage />} />
          <Route path="/privacy" element={<LegalPage kind="privacy" />} />
          <Route path="/terms" element={<LegalPage kind="terms" />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    );
  }

  if (!ready) return <Splash />;
  if (!state.channelSetupDone && !["/privacy", "/terms", "/profile", "/settings"].includes(location.pathname)
      && missingQuestions(user).length > 0) {
    return <ChannelSetup key={user.id} user={user} />;
  }

  return (
    <div className="app-layout">
      <Sidebar mobileOpen={mobileOpen} onMobileClose={() => setMobileOpen(false)} />
      {mobileOpen && (
        <div
          className="overlay"
          aria-hidden="true"
          onClick={() => setMobileOpen(false)}
        />
      )}
      <div className="app-main">
        <TopNav onMenuClick={() => setMobileOpen((o) => !o)} />
        <SaveErrorBanner />
        <main className="app-content page-enter">
          <Suspense fallback={<PageFallback />}>
            <Routes>
              <Route path="/" element={<DashboardPage />} />
              <Route path="/shorts" element={<ShortsPage />} />
              <Route path="/packaging" element={<PackagingPage />} />
              <Route path="/script" element={<ScriptPage />} />
              <Route path="/projects" element={<ProjectsPage />} />
              <Route path="/research" element={<ResearchPage />} />
              <Route path="/calendar" element={<CalendarPage />} />
              <Route path="/analytics" element={<AnalyticsPage />} />
              <Route path="/chat" element={<Chat />} />
              <Route path="/profile" element={<ProfilePage />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="/privacy" element={<LegalPage kind="privacy" />} />
              <Route path="/terms" element={<LegalPage kind="terms" />} />

              {/* Minimal legacy redirects */}
              <Route path="/app" element={<Navigate to="/" replace />} />
              <Route path="/shorts-studio" element={<Navigate to="/shorts" replace />} />
              <Route path="/titles" element={<Navigate to="/packaging" replace />} />
              <Route path="/thumbnails" element={<Navigate to="/packaging" replace />} />
              <Route path="/longform" element={<Navigate to="/script" replace />} />
              <Route path="/auth" element={<Navigate to="/" replace />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </main>
        <BottomNav />
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <StoreProvider>
        <ToastProvider>
          <AppLayout />
        </ToastProvider>
      </StoreProvider>
    </ErrorBoundary>
  );
}
