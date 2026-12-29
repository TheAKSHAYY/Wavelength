/* eslint-disable react-refresh/only-export-components */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { api, ApiError } from "./client";
import { clearUserLocalPhotos } from "./localPhotoCache";
import { migratePreferences, projectOverrides } from "./creator";
import { defaultLanguage } from "./language";
import type { AppState, Idea, Project, ProjectType, User } from "../types";

export const DEFAULT_STATE: AppState = {
  niche: "",
  currentProjectId: null,
  projects: [],
  savedIdeas: [],
  trends: [],
  ideas: [],
  competitors: [],
  recommendations: [],
  calendar: [],
  alerts: [],
  titles: [],
  script: null,
  pkg: null,
  keywords: [],
  research: null,
  videoPlan: [],
  planScripts: {},
};

export type SaveStatus = "idle" | "saving" | "saved" | "error";

export interface SaveConflict {
  serverVersion: number;
  serverState: AppState | null;
  message: string;
}

type StatePatch = Partial<AppState> | ((prev: AppState) => AppState);

export interface Store {
  user: User | null;
  booting: boolean;
  ready: boolean;
  saveStatus: SaveStatus;
  saveError: string | null;
  saveConflict: SaveConflict | null;
  state: AppState;
  activeProject: Project | null;
  setState: (patch: StatePatch) => void;
  resetWorkspaceState: () => Promise<void>;
  reloadState: () => Promise<void>;
  retrySave: () => Promise<void>;
  resolveConflictKeepLocal: () => Promise<void>;
  resolveConflictUseServer: () => void;
  createProject: (data: Partial<Project> & { title: string; contentType?: ProjectType }) => Project;
  updateProject: (id: string, patch: Partial<Project>) => void;
  deleteProject: (id: string) => void;
  duplicateProject: (id: string) => Project | null;
  setCurrentProject: (id: string | null) => void;
  saveIdea: (idea: Idea) => void;
  removeSavedIdea: (id: string) => void;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, name: string) => Promise<void>;
  logout: () => Promise<void>;
  updateProfile: (data: Partial<User>) => Promise<User>;
  updatePassword: (currentPassword: string, newPassword: string) => Promise<void>;
}

const StoreCtx = createContext<Store | null>(null);

function mergeState(stored: Partial<AppState> | undefined, user: User | null): AppState {
  const safe = stored && typeof stored === "object" ? stored : {};
  return {
    ...DEFAULT_STATE,
    ...safe,
    projects: Array.isArray(safe.projects) ? safe.projects.map((p) => migratePreferences(user, p)) : [],
    savedIdeas: Array.isArray(safe.savedIdeas) ? safe.savedIdeas : [],
    calendar: Array.isArray(safe.calendar) ? safe.calendar : [],
    ideas: Array.isArray(safe.ideas) ? safe.ideas : [],
    trends: Array.isArray(safe.trends) ? safe.trends : [],
    titles: Array.isArray(safe.titles) ? safe.titles : [],
    keywords: Array.isArray(safe.keywords) ? safe.keywords : [],
    competitors: Array.isArray(safe.competitors) ? safe.competitors : [],
  };
}

/**
 * Strips any oversized inline base64 data URLs from persisted state so a single
 * generated thumbnail never blows past the 2 MB /api/state cap.
 */
function stripOversizedInlineMedia(state: AppState): AppState {
  const isInlineDataUrl = (val: string | undefined) =>
    typeof val === "string" && val.startsWith("data:") && val.length > 50_000;

  let changed = false;
  const projects = state.projects.map((p) => {
    const pkg = p.packaging;
    if (!pkg) return p;
    const dropRendered = isInlineDataUrl(pkg.renderedImageUrl);
    const filteredVariants = Array.isArray(pkg.variants)
      ? pkg.variants.filter((v) => !isInlineDataUrl(v))
      : undefined;
    const dropVariants =
      Array.isArray(pkg.variants) && filteredVariants && filteredVariants.length !== pkg.variants.length;

    if (!dropRendered && !dropVariants) return p;
    changed = true;
    return {
      ...p,
      packaging: {
        ...pkg,
        renderedImageUrl: dropRendered ? undefined : pkg.renderedImageUrl,
        variants: dropVariants ? filteredVariants : pkg.variants,
      },
    };
  });

  return changed ? { ...state, projects } : state;
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [state, setStateState] = useState<AppState>(DEFAULT_STATE);
  const [booting, setBooting] = useState(true);
  const [ready, setReady] = useState(false);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("idle");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveConflict, setSaveConflict] = useState<SaveConflict | null>(null);

  const stateRef = useRef(state);
  const versionRef = useRef<number>(0);
  const editRevRef = useRef(0);
  const savedRevRef = useRef(0);
  const sessionEpochRef = useRef(0);
  const dirtyRef = useRef(false);
  const conflictRef = useRef<SaveConflict | null>(null);
  const inFlightSaveRef = useRef(false);
  const saveTimer = useRef<number | null>(null);
  const persistStateRef = useRef<((snapshot: AppState, versionOverride?: number) => Promise<void>) | null>(null);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    conflictRef.current = saveConflict;
  }, [saveConflict]);

  const persistState = useCallback(async (snapshot: AppState, versionOverride?: number) => {
    if (inFlightSaveRef.current) return;
    inFlightSaveRef.current = true;
    const epoch = sessionEpochRef.current;
    const sentRev = editRevRef.current;
    const payload = stripOversizedInlineMedia(snapshot);
    const attemptVersion = versionOverride ?? versionRef.current;
    let shouldFlushAgain = false;
    setSaveStatus("saving");
    setSaveError(null);
    try {
      const res = await api.put<{ ok: boolean; version: number }>("/api/state", {
        state: payload,
        version: attemptVersion,
      });
      if (epoch !== sessionEpochRef.current) return;
      versionRef.current = res.version;
      savedRevRef.current = Math.max(savedRevRef.current, sentRev);
      conflictRef.current = null;
      setSaveConflict(null);
      // If newer edits arrived while this request was in flight, keep dirty=true and flush them next.
      if (editRevRef.current > sentRev) {
        dirtyRef.current = true;
        shouldFlushAgain = true;
        setSaveStatus("saving");
      } else {
        dirtyRef.current = false;
        setSaveStatus("saved");
      }
    } catch (err) {
      if (epoch !== sessionEpochRef.current) return;
      setSaveStatus("error");
      if (err instanceof ApiError && err.status === 409) {
        // Fetch server draft without overwriting local state so BOTH drafts stay safe.
        let serverVersion = attemptVersion + 1;
        let serverState: AppState | null = null;
        try {
          const latest = await api.get<{ state: Partial<AppState>; version?: number }>("/api/state");
          if (epoch !== sessionEpochRef.current) return;
          if (typeof latest.version === "number") serverVersion = latest.version;
          serverState = mergeState(latest.state, user);
        } catch {
          /* Keep local draft and message even if reading the newer server copy fails. */
        }
        if (epoch !== sessionEpochRef.current) return;
        const message =
          "Another tab saved a newer version. Both your local draft and the server draft are kept safe.";
        const conflict: SaveConflict = { serverVersion, serverState, message };
        conflictRef.current = conflict;
        setSaveConflict(conflict);
        setSaveError(message);
      } else {
        setSaveError(
          err instanceof Error ? err.message : "Could not save your workspace changes. Your local edits stay safe in this tab."
        );
      }
    } finally {
      inFlightSaveRef.current = false;
      if (shouldFlushAgain && epoch === sessionEpochRef.current && !conflictRef.current) {
        void persistStateRef.current?.(stateRef.current);
      }
    }
  }, [user]);

  useEffect(() => {
    persistStateRef.current = persistState;
  }, [persistState]);

  useEffect(() => {
    if (!user || !ready || !dirtyRef.current || conflictRef.current) return;
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      if (!conflictRef.current) void persistState(stateRef.current);
    }, 500);
    return () => {
      if (saveTimer.current) window.clearTimeout(saveTimer.current);
    };
  }, [state, user, ready, persistState]);

  // Retry safe unsaved edits automatically when the browser reconnects (never overwrites an unresolved conflict).
  useEffect(() => {
    const onOnline = () => {
      if (!user || !ready || !dirtyRef.current || conflictRef.current || inFlightSaveRef.current) return;
      void persistState(stateRef.current);
    };
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [user, ready, persistState]);

  // Best-effort keepalive flush if user closes tab with unsaved changes.
  useEffect(() => {
    const onBeforeUnload = () => {
      if (!user || !ready || !dirtyRef.current) return;
      const body = JSON.stringify({
        state: stripOversizedInlineMedia(stateRef.current),
        version: versionRef.current,
      });
      if (body.length < 60_000) {
        void fetch("/api/state", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          keepalive: true,
          body,
        });
      }
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [user, ready]);

  const setState = useCallback((patch: StatePatch) => {
    editRevRef.current += 1;
    dirtyRef.current = true;
    setStateState((prev) =>
      typeof patch === "function" ? patch(prev) : { ...prev, ...patch }
    );
  }, []);

  const loadUserState = useCallback(async () => {
    sessionEpochRef.current += 1;
    const epoch = sessionEpochRef.current;
    const session = await api.get<{ authenticated: boolean; user: User | null }>("/api/auth/session");
    if (epoch !== sessionEpochRef.current) return;
    if (!session.authenticated || !session.user) {
      dirtyRef.current = false;
      editRevRef.current = 0;
      savedRevRef.current = 0;
      conflictRef.current = null;
      setSaveConflict(null);
      setUser(null);
      setReady(false);
      return;
    }
    const res = await api.get<{ state: Partial<AppState>; version?: number }>("/api/state");
    if (epoch !== sessionEpochRef.current) return;
    versionRef.current = typeof res.version === "number" ? res.version : 0;
    dirtyRef.current = false;
    editRevRef.current = 0;
    savedRevRef.current = 0;
    conflictRef.current = null;
    setSaveConflict(null);
    setUser(session.user);
    setStateState(mergeState(res.state, session.user));
    setSaveStatus("idle");
    setSaveError(null);
    setReady(true);
  }, []);

  const reloadState = useCallback(async () => {
    sessionEpochRef.current += 1;
    const res = await api.get<{ state: Partial<AppState>; version?: number }>("/api/state");
    versionRef.current = typeof res.version === "number" ? res.version : 0;
    dirtyRef.current = false;
    editRevRef.current = 0;
    savedRevRef.current = 0;
    conflictRef.current = null;
    setSaveConflict(null);
    setStateState(mergeState(res.state, user));
    setSaveStatus("saved");
    setSaveError(null);
  }, [user]);

  const retrySave = useCallback(async () => {
    if (!user || !ready) return;
    dirtyRef.current = true;
    await persistState(stateRef.current);
  }, [persistState, ready, user]);

  const resolveConflictKeepLocal = useCallback(async () => {
    const conflict = conflictRef.current;
    if (!conflict || !user || !ready) return;
    versionRef.current = conflict.serverVersion;
    dirtyRef.current = true;
    await persistState(stateRef.current, conflict.serverVersion);
  }, [persistState, ready, user]);

  const resolveConflictUseServer = useCallback(() => {
    const conflict = conflictRef.current;
    if (!conflict?.serverState) {
      void reloadState();
      return;
    }
    sessionEpochRef.current += 1;
    versionRef.current = conflict.serverVersion;
    dirtyRef.current = false;
    editRevRef.current = 0;
    savedRevRef.current = 0;
    conflictRef.current = null;
    setSaveConflict(null);
    setStateState(conflict.serverState);
    setSaveStatus("saved");
    setSaveError(null);
  }, [reloadState]);

  const resetWorkspaceState = useCallback(async () => {
    if (saveTimer.current) {
      window.clearTimeout(saveTimer.current);
      saveTimer.current = null;
    }
    const fresh: AppState = { ...DEFAULT_STATE, niche: user?.niche || "" };
    stateRef.current = fresh;
    editRevRef.current += 1;
    setStateState(fresh);
    dirtyRef.current = true;
    await persistState(fresh);
  }, [persistState, user?.niche]);

  useEffect(() => {
    (async () => {
      try {
        await loadUserState();
      } catch {
        setUser(null);
      } finally {
        setBooting(false);
      }
    })();
  }, [loadUserState]);

  useEffect(() => {
    const onExpired = () => {
      sessionEpochRef.current += 1;
      if (saveTimer.current) {
        window.clearTimeout(saveTimer.current);
        saveTimer.current = null;
      }
      dirtyRef.current = false;
      editRevRef.current = 0;
      savedRevRef.current = 0;
      setUser(null);
      setReady(false);
      setStateState(DEFAULT_STATE);
      setSaveStatus("idle");
      setSaveError(null);
      conflictRef.current = null;
      setSaveConflict(null);
    };
    window.addEventListener("auth:expired", onExpired);
    return () => window.removeEventListener("auth:expired", onExpired);
  }, []);

  const login = useCallback(
    async (email: string, password: string) => {
      await api.post<{ user: User }>("/api/auth/login", { email, password });
      await loadUserState();
    },
    [loadUserState]
  );

  const register = useCallback(
    async (email: string, password: string, name: string) => {
      await api.post<{ user: User }>("/api/auth/register", { email, password, name });
      await loadUserState();
    },
    [loadUserState]
  );

  const updateProfile = useCallback(
    async (data: Partial<User>) => {
      const res = await api.put<{ user: User }>("/api/auth/profile", data);
      setUser(res.user);
      if (data.niche !== undefined) {
        setState((prev) => ({ ...prev, niche: res.user.niche || "" }));
      }
      return res.user;
    },
    [setState]
  );

  const updatePassword = useCallback(
    async (currentPassword: string, newPassword: string) => {
      await api.put<{ ok: boolean; message: string }>("/api/auth/password", {
        currentPassword,
        newPassword,
      });
    },
    []
  );

  const logout = useCallback(async () => {
    if (saveTimer.current) {
      window.clearTimeout(saveTimer.current);
      saveTimer.current = null;
    }
    // Only flush directly if no save is already in flight and there is no unresolved conflict.
    if (dirtyRef.current && !conflictRef.current && !inFlightSaveRef.current) {
      try {
        await api.put("/api/state", {
          state: stripOversizedInlineMedia(stateRef.current),
          version: versionRef.current,
        });
      } catch {
        // best-effort flush before logout
      }
    }
    // Only the server can clear the HttpOnly session cookie; also clear account-scoped local photo cache.
    sessionEpochRef.current += 1;
    await clearUserLocalPhotos(user?.id);
    await api.post("/api/auth/logout");
    dirtyRef.current = false;
    editRevRef.current = 0;
    savedRevRef.current = 0;
    versionRef.current = 0;
    conflictRef.current = null;
    setSaveConflict(null);
    setUser(null);
    setReady(false);
    setSaveStatus("idle");
    setSaveError(null);
    setStateState(DEFAULT_STATE);
  }, [user?.id]);

  const createProject = useCallback(
    (data: Partial<Project> & { title: string; contentType?: ProjectType }): Project => {
      const now = new Date().toISOString();
      const newProj: Project = {
        contentType: "Short",
        status: "Draft",
        progressPercent: 15,
        language: defaultLanguage(),
        creatorMode: "Educator",
        visualStyle: "Cinematic & High-Contrast",
        ...data,
        ...projectOverrides(user, data),
        id: `proj_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        title: data.title.trim(),
        topic: data.topic?.trim() || data.title.trim(),
        createdAt: now,
        updatedAt: now,
      };
      setState((prev) => ({
        ...prev,
        projects: [newProj, ...(prev.projects || [])],
        currentProjectId: newProj.id,
      }));
      return newProj;
    },
    [setState, user]
  );

  const updateProject = useCallback(
    (id: string, patch: Partial<Project>) => {
      const now = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        projects: (prev.projects || []).map((p) =>
          p.id === id ? { ...p, ...patch, ...projectOverrides(user, patch), updatedAt: now } : p
        ),
      }));
    },
    [setState, user]
  );

  const deleteProject = useCallback(
    (id: string) => {
      setState((prev) => ({
        ...prev,
        projects: (prev.projects || []).filter((p) => p.id !== id),
        currentProjectId: prev.currentProjectId === id ? null : prev.currentProjectId,
      }));
    },
    [setState]
  );

  const duplicateProject = useCallback(
    (id: string): Project | null => {
      const target = (stateRef.current.projects || []).find((p) => p.id === id);
      if (!target) return null;
      const now = new Date().toISOString();
      const clone: Project = {
        ...target,
        firstWeek: undefined,
        id: `proj_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        title: `${target.title} (Copy)`,
        createdAt: now,
        updatedAt: now,
        status: "Draft",
      };
      setState((prev) => ({
        ...prev,
        projects: [clone, ...(prev.projects || [])],
        currentProjectId: clone.id,
      }));
      return clone;
    },
    [setState]
  );

  const setCurrentProject = useCallback(
    (id: string | null) => {
      setState((prev) => ({ ...prev, currentProjectId: id }));
    },
    [setState]
  );

  const saveIdea = useCallback(
    (idea: Idea) => {
      setState((prev) => {
        const exists = (prev.savedIdeas || []).some(
          (i) => i.id === idea.id || i.title.toLowerCase() === idea.title.toLowerCase()
        );
        if (exists) return prev;
        return { ...prev, savedIdeas: [idea, ...(prev.savedIdeas || [])] };
      });
    },
    [setState]
  );

  const removeSavedIdea = useCallback(
    (id: string) => {
      setState((prev) => ({
        ...prev,
        savedIdeas: (prev.savedIdeas || []).filter((i) => i.id !== id),
      }));
    },
    [setState]
  );

  const activeProject = useMemo(() => {
    if (!state.currentProjectId) return state.projects?.[0] || null;
    return state.projects?.find((p) => p.id === state.currentProjectId) || state.projects?.[0] || null;
  }, [state.currentProjectId, state.projects]);

  const value = useMemo<Store>(
    () => ({
      user,
      booting,
      ready,
      saveStatus,
      saveError,
      saveConflict,
      state,
      activeProject,
      setState,
      resetWorkspaceState,
      reloadState,
      retrySave,
      resolveConflictKeepLocal,
      resolveConflictUseServer,
      createProject,
      updateProject,
      deleteProject,
      duplicateProject,
      setCurrentProject,
      saveIdea,
      removeSavedIdea,
      login,
      register,
      logout,
      updateProfile,
      updatePassword,
    }),
    [
      user,
      booting,
      ready,
      saveStatus,
      saveError,
      saveConflict,
      state,
      activeProject,
      setState,
      resetWorkspaceState,
      reloadState,
      retrySave,
      resolveConflictKeepLocal,
      resolveConflictUseServer,
      createProject,
      updateProject,
      deleteProject,
      duplicateProject,
      setCurrentProject,
      saveIdea,
      removeSavedIdea,
      login,
      register,
      logout,
      updateProfile,
      updatePassword,
    ]
  );

  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>;
}

export function useStore(): Store {
  const ctx = useContext(StoreCtx);
  if (!ctx) throw new Error("useStore must be used within StoreProvider");
  return ctx;
}

export function useAppState<K extends keyof AppState>(
  key: K
): [AppState[K], (value: AppState[K] | ((prev: AppState[K]) => AppState[K])) => void] {
  const { state, setState } = useStore();
  const value = state[key];
  const set = useCallback(
    (next: AppState[K] | ((prev: AppState[K]) => AppState[K])) =>
      setState((prev) => ({
        ...prev,
        [key]: typeof next === "function" ? (next as (p: AppState[K]) => AppState[K])(prev[key]) : next,
      })),
    [key, setState]
  );
  return [value, set];
}
