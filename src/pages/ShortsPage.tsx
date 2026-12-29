import { useState, useEffect, useRef } from "react";

import { useLocation, useNavigate } from "react-router-dom";
import { isPlaceholderTopic } from "../lib/project";
import {
  Clapperboard,
  Sparkles,
  Copy,
  Check,
  Video,
  ListChecks,
  RefreshCw,
  FileText,
  Smartphone,
  Layers,
  Save,
  Download,
  Flame,
  X,
  Play,
  Pause,
  RotateCcw,
  Volume2,
  Music,
  Scissors,
  Eye,
  EyeOff,
  ChevronLeft,
  ChevronRight,
  Clock,
  ThumbsUp,
  ThumbsDown,
  MessageSquare,
  Share2,
  Disc3,
  Search as SearchIcon,
  Camera,
  Zap,
  CheckSquare,
  Square,
} from "lucide-react";
import { useTask } from "../lib/hooks";
import { api } from "../lib/client";
import { useStore } from "../lib/store";
import { projectPreferences } from "../lib/creator";
import CreatorNote from "../components/CreatorNote";
import { defaultLanguage, LANGUAGE_OPTIONS } from "../lib/language";
import { ErrorBanner } from "../components/SharedUI";
import ProjectWorkflowBar from "../components/ProjectWorkflowBar";
import VersionHistoryDrawer from "../components/VersionHistoryDrawer";
import { appendSnapshot, createProjectSnapshot } from "../lib/project";
import type {
  ShortsBlueprintOutput,
  ShortsCreatorMode,
  ShortsDuration,
  ShortsProductionMethod,
  ShortsScene,
} from "../types";

const CREATOR_MODES: Array<{ mode: ShortsCreatorMode; label: string; desc: string }> = [
  { mode: "Educator", label: "Educator", desc: "Explains concepts naturally with clear real-world examples" },
  { mode: "Personal Creator", label: "Personal Creator", desc: "Conversational direct address, authentic first-person" },
  { mode: "Storyteller", label: "Storyteller", desc: "Curiosity progression, tension, and narrative stakes" },
  { mode: "Explainer", label: "Explainer", desc: "Concise, step-by-step breakdown of how something works" },
  { mode: "Commentary", label: "Commentary", desc: "Observation and opinion driven teardown" },
  { mode: "Experiment", label: "Experiment", desc: "Case study, live test results, and findings" },
  { mode: "Faceless Creator", label: "Faceless Creator", desc: "Optimized for screen recordings, B-roll, and graphics" },
  { mode: "Tutorial", label: "Tutorial", desc: "Actionable hands-on demonstration" },
];

const DURATIONS: Array<{ duration: ShortsDuration; label: string; words: string; seconds: number }> = [
  { duration: "15s", label: "15 Seconds", words: "~35-45 words", seconds: 15 },
  { duration: "30s", label: "30 Seconds", words: "~70-85 words", seconds: 30 },
  { duration: "45s", label: "45 Seconds", words: "~105-125 words", seconds: 45 },
  { duration: "60s", label: "60 Seconds", words: "~140-165 words", seconds: 60 },
  { duration: "90s", label: "90 Seconds", words: "~200-255 words", seconds: 90 },
  { duration: "120s", label: "2 Minutes", words: "~265-340 words", seconds: 120 },
  { duration: "180s", label: "3 Minutes", words: "~400-505 words", seconds: 180 },
];

interface QuickTemplate {
  title: string;
  topic: string;
  creatorMode: ShortsCreatorMode;
  duration: ShortsDuration;
  language: "English" | "Hindi" | "Hinglish";
  tag: string;
}

const QUICK_TEMPLATES: QuickTemplate[] = [
  {
    title: "Pehli salary se teen basic galtiyan jo maine avoid ki",
    topic: "Three beginner budgeting habits for students starting their first job in India",
    creatorMode: "Educator",
    duration: "45s",
    language: "Hinglish",
    tag: "Money basics",
  },
  {
    title: "Python vs Java: semester 1 mein kaunsa choose karein?",
    topic: "Comparing Python and Java for first-year college beginners choosing their first language",
    creatorMode: "Explainer",
    duration: "45s",
    language: "Hinglish",
    tag: "Coding",
  },
  {
    title: "Raat mein bina tripod phone se smooth footage kaise lein",
    topic: "Practical handheld shooting and exposure tips for filming night streets on a budget phone",
    creatorMode: "Tutorial",
    duration: "30s",
    language: "Hinglish",
    tag: "Filmmaking",
  },
  {
    title: "तवे पर पहला डोसा चिपकता क्यों है?",
    topic: "Simple pan temperature and water-drop test that prevents crispy dosa from sticking at home",
    creatorMode: "Tutorial",
    duration: "30s",
    language: "Hindi",
    tag: "Cooking",
  },
];

export default function ShortsPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, activeProject, updateProject, createProject, setCurrentProject } = useStore();
  const { audience, tone } = projectPreferences(user, activeProject);
  const state = (location.state || {}) as { topic?: string; title?: string; angle?: string; projectId?: string };

  const [topic, setTopic] = useState(state.topic || state.title || activeProject?.topic || activeProject?.title || "");
  const [creatorMode, setCreatorMode] = useState<ShortsCreatorMode>(activeProject?.creatorMode || "Educator");
  const [duration, setDuration] = useState<ShortsDuration>("45s");
  const [researchMode, setResearchMode] = useState(false);
  const [language, setLanguage] = useState<"English" | "Hindi" | "Hinglish">(
    activeProject?.language || defaultLanguage()
  );

  const [blueprint, setBlueprint] = useState<ShortsBlueprintOutput | null>(() => {
    if (activeProject?.shorts && activeProject.shorts.length > 0) {
      return activeProject.shorts[0];
    }
    return null;
  });

  const [editingPlan, setEditingPlan] = useState(Boolean(state.topic || state.title));
  const planning = !blueprint || editingPlan;
  const [activeTab, setActiveTab] = useState<"timeline" | "script" | "editing" | "checklist">("timeline");
  const [selectedHookId, setSelectedHookId] = useState<string>("");
  const [activeSceneIndex, setActiveSceneIndex] = useState<number>(0);
  const previewRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<HTMLDivElement>(null);
  function jumpToPanel(panel: HTMLDivElement | null) {
    panel?.focus({preventScroll: true});
    panel?.scrollIntoView({block: "start"});
  }
  const [safeZoneVisible, setSafeZoneVisible] = useState<boolean>(true);
  const [copiedSection, setCopiedSection] = useState<string | null>(null);
  const [savedSuccess, setSavedSuccess] = useState(false);

  // Teleprompter state
  const [showTeleprompter, setShowTeleprompter] = useState(false);
  const [prompterPlaying, setPrompterPlaying] = useState(false);
  const [prompterSpeed, setPrompterSpeed] = useState<number>(1);
  const [prompterFontSize, setPrompterFontSize] = useState<"sm" | "md" | "lg">("md");
  const [prompterElapsed, setPrompterElapsed] = useState<number>(0);
  const prompterBodyRef = useRef<HTMLDivElement>(null);
  const prompterRafRef = useRef<number | null>(null);
  const prompterTimerInterval = useRef<number | null>(null);


  // Filming checklist check marks
  const [checklistChecks, setChecklistChecks] = useState<Record<number, boolean>>({});
  const [retryingSceneIdx, setRetryingSceneIdx] = useState<number | null>(null);
  const [sceneError, setSceneError] = useState<{ idx: number; message: string } | null>(null);
  const activeProjectIdRef = useRef<string | null>(activeProject?.id ?? null);
  const sceneRetrySeqRef = useRef(0);
  const sceneRetryAbortRef = useRef<AbortController | null>(null);
  const genAbortRef = useRef<AbortController | null>(null);

  const { loading, error, errorDetail, run, clearError } = useTask();

  useEffect(() => {
    activeProjectIdRef.current = activeProject?.id ?? null;
  }, [activeProject?.id]);

  useEffect(() => () => {
    genAbortRef.current?.abort();
    sceneRetryAbortRef.current?.abort();
    sceneRetrySeqRef.current += 1;
  }, []);

  // Cancel in-flight retries and load the switched project's Shorts blueprint cleanly.
  useEffect(() => {
    genAbortRef.current?.abort();
    sceneRetryAbortRef.current?.abort();
    sceneRetrySeqRef.current += 1;
    setRetryingSceneIdx(null);
    setSceneError(null);
    setBlueprint(activeProject?.shorts?.[0] ?? null);
    setSelectedHookId(activeProject?.shorts?.[0]?.hooks.selectedHookId ?? "");
    setTopic(state.topic || state.title || activeProject?.topic || activeProject?.title || "");
    if (activeProject?.language) setLanguage(activeProject.language);
    if (activeProject?.creatorMode) setCreatorMode(activeProject.creatorMode);
    setActiveSceneIndex(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeProject?.id]);

  const updateScene = (idx: number, patch: Partial<ShortsScene>, expectedSceneNumber?: number, hookId = "") => {
    setBlueprint((prev) => {
      if (!prev) return prev;
      const targetIdx =
        expectedSceneNumber !== undefined
          ? prev.timeline.findIndex((s, i) => s.sceneNumber === expectedSceneNumber && i === idx)
          : idx;
      if (targetIdx < 0 || targetIdx >= prev.timeline.length) return prev;
      const nextTimeline = prev.timeline.map((s, i) => (i === targetIdx ? { ...s, ...patch } : s));
      const combined = nextTimeline.map((s) => s.voiceover).filter(Boolean).join(" ");
      const words = combined.trim() ? combined.trim().split(/\s+/).length : 0;
      return {
        ...prev,
        hooks:
          targetIdx === 0 && patch.voiceover !== undefined
            ? { ...prev.hooks, selectedHookId: hookId, selectedHookText: patch.voiceover }
            : prev.hooks,
        timeline: nextTimeline,
        script: {
          ...prev.script,
          fullVoiceover: combined,
          wordCount: words,
          estimatedSeconds: Math.max(1, Math.round(words / 2.7)),
        },
      };
    });
    if (idx === 0 && patch.voiceover !== undefined) {
      setSelectedHookId(hookId);
    }
  };

  const retrySingleScene = async (idx: number, scene: ShortsScene) => {
    if (!blueprint || retryingSceneIdx !== null) return;
    const startedProjectId = activeProject?.id ?? null;
    const seq = ++sceneRetrySeqRef.current;
    sceneRetryAbortRef.current?.abort();
    const controller = new AbortController();
    sceneRetryAbortRef.current = controller;
    setRetryingSceneIdx(idx);
    setSceneError(null);
    try {
      const res = await api.post<{ voiceover: string; visual: string; onScreenText?: string; editingNote?: string }>(
        "/api/generate/shorts-scene",
        {
          topic: blueprint.topic || topic,
          language,
          audience,
          tone,
          sceneNumber: scene.sceneNumber,
          timeRange: scene.timeRange,
          currentVoiceover: scene.voiceover,
          currentVisual: scene.visual,
        },
        controller.signal
      );
      // Ignore stale, cancelled, or cross-project replies; merge only into the matching scene.
      if (controller.signal.aborted || seq !== sceneRetrySeqRef.current || activeProjectIdRef.current !== startedProjectId) return;
      updateScene(
        idx,
        {
          voiceover: res.voiceover,
          visual: res.visual || scene.visual,
          editingNote: res.editingNote || scene.editingNote,
          onScreenText: res.onScreenText
            ? {
                text: res.onScreenText,
                style: scene.onScreenText?.style || "Keyword Badge",
                emphasisWords: scene.onScreenText?.emphasisWords || [],
              }
            : scene.onScreenText,
        },
        scene.sceneNumber
      );
    } catch (err) {
      if (controller.signal.aborted || seq !== sceneRetrySeqRef.current || activeProjectIdRef.current !== startedProjectId) return;
      setSceneError({
        idx,
        message: err instanceof Error ? err.message : "Couldn’t rewrite this scene. Other scenes are untouched.",
      });
    } finally {
      if (seq === sceneRetrySeqRef.current) setRetryingSceneIdx(null);
    }
  };

  const handleGenerate = async () => {
    const q = topic.trim();
    if (isPlaceholderTopic(q) || loading) return;

    const startedProjectId = activeProject?.id ?? null;
    genAbortRef.current?.abort();
    const controller = new AbortController();
    genAbortRef.current = controller;
    const selectedMode = creatorMode;
    const selectedLanguage = language;
    clearError();
    await run(async () => {
      const data = await api.post<ShortsBlueprintOutput>(
        "/api/generate/shorts-blueprint",
        {
          topic: q,
          creatorMode: selectedMode,
          duration,
          language: selectedLanguage,
          researchMode,
          targetAudience: audience,
          tone,
          platform: "YouTube Shorts",
        },
        controller.signal
      ).catch((err) => {
        if (controller.signal.aborted) return null;
        throw err;
      });
      if (!data || controller.signal.aborted || activeProjectIdRef.current !== startedProjectId) return;
      if (!Array.isArray(data?.hooks?.options) || !data.script || !data.timeline ||
          !data.strategy || !data.production || !data.editing) {
        throw new Error("The Shorts blueprint was incomplete. Please generate it again.");
      }
      setBlueprint(data);
      setEditingPlan(false);
      setActiveTab("timeline");
      setSelectedHookId(data.hooks.selectedHookId || data.hooks.options[0]?.id || "hook_1");
      setActiveSceneIndex(0);

      if (activeProject) {
        const snapshots = activeProject.shorts?.length
          ? appendSnapshot(activeProject, createProjectSnapshot(activeProject, "before-regenerate", "Before new Short"))
          : activeProject.snapshots;
        updateProject(activeProject.id, {
          topic: q,
          language: selectedLanguage,
          creatorMode: selectedMode,
          shorts: [data, ...(activeProject.shorts?.filter((s) => s.topic !== q) || [])],
          snapshots,
          progressPercent: Math.max(activeProject.progressPercent || 0, 75),
          status: "Ready to Record",
        });
      }
    });
  };

  const handleSelectTemplate = (tpl: QuickTemplate) => {
    setTopic(tpl.topic);
    setCreatorMode(tpl.creatorMode);
    setDuration(tpl.duration);
    setLanguage(tpl.language);
    document.getElementById("short-topic")?.focus();
  };

  const handleSaveToProject = () => {
    if (!blueprint) return;
    if (activeProject) {
      updateProject(activeProject.id, {
        shorts: [blueprint, ...(activeProject.shorts?.filter((s) => s.topic !== blueprint.topic) || [])],
        progressPercent: Math.max(activeProject.progressPercent || 0, 80),
        status: "Ready to Record",
      });
    } else {
      const proj = createProject({
        title: blueprint.topic || topic,
        topic: blueprint.topic || topic,
        contentType: "Short",
        language,
        creatorMode,
        shorts: [blueprint],
        progressPercent: 80,
        status: "Ready to Record",
      });
      setCurrentProject(proj.id);
    }
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 2500);
  };

  const handleExportMarkdown = () => {
    if (!blueprint) return;
    const pack = `# ${blueprint.topic} — 9:16 Vertical Short Blueprint
Platform: YouTube Shorts
Duration: ${blueprint.script.durationFormatted} (~${blueprint.script.wordCount} words)
Language: ${language}
Creator Style: ${creatorMode}
Pacing: ${blueprint.strategy.pacing}

---

## 1. Verbal Hook (0-3s)
${blueprint.hooks.options.map((h) => `- [${h.type}] "${h.hookText}" (Why: ${h.whyItWorks})`).join("\n")}

Active Hook: "${activeHookText}"

---

## 2. Full Spoken Script
${activeFullVoiceover}

---

## 3. Scene-by-Scene Timeline & B-Roll
${blueprint.timeline
  .map((sc, i) => {
    const vo = i === 0 ? activeHookText : sc.voiceover;
    return `
### Scene ${sc.sceneNumber} (${sc.timeRange}) · [${sc.productionMethod}]
- Shot Type: ${sc.shotType}
- Spoken Voiceover: "${vo}"
- Visual Direction: ${sc.visual}
- On-Screen Text: "${sc.onScreenText?.text || "None"}" (${sc.onScreenText?.style || "Standard"})
- Editing Cue: ${sc.editingNote}
- SFX / Music: ${sc.sfx} | ${sc.musicCue}
`;
  })
  .join("\n")}

---

## 4. Editing & Audio Direction
- Cut Rhythm: ${blueprint.editing.cutFrequency} (${blueprint.editing.pacing})
- Music: ${blueprint.editing.audioDirection.musicGenre} @ ${blueprint.editing.audioDirection.targetBpm} BPM (${blueprint.editing.audioDirection.musicMood})
- Captions: ${blueprint.editing.captionStrategy.style} with highlight words: ${blueprint.editing.captionStrategy.highlightKeywords.join(", ")}
- SFX Cues:
${blueprint.editing.audioDirection.sfxList.map((s) => `  * ${s.time}: ${s.sfx} (${s.purpose})`).join("\n")}

---

## 5. Production & Filming Checklist
${(blueprint.production?.beforeRecording || []).map((item) => `- [ ] ${item}`).join("\n")}
`;

    const blob = new Blob([pack], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(blueprint.topic || "shorts_blueprint").replace(/[^\p{L}\p{M}\p{N}]+/gu, "_").toLowerCase()}_9x16.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };



  const copyToClipboard = async (text: string, sectionKey: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedSection(sectionKey);
      setTimeout(() => setCopiedSection(null), 2000);
    } catch {
      // ignore
    }
  };

  // Smooth requestAnimationFrame teleprompter auto-scroll engine
  useEffect(() => {
    if (!showTeleprompter) {
      if (prompterRafRef.current !== null) cancelAnimationFrame(prompterRafRef.current);
      if (prompterTimerInterval.current) clearInterval(prompterTimerInterval.current);
      setPrompterPlaying(false);
      setPrompterElapsed(0);
      return;
    }

    if (prompterPlaying) {
      let lastTs = performance.now();
      const pxPerSec = Math.max(24, prompterSpeed * 52);
      const step = (ts: number) => {
        const dt = (ts - lastTs) / 1000;
        lastTs = ts;
        if (prompterBodyRef.current) {
          prompterBodyRef.current.scrollTop += pxPerSec * dt;
        }
        prompterRafRef.current = requestAnimationFrame(step);
      };
      prompterRafRef.current = requestAnimationFrame(step);

      prompterTimerInterval.current = window.setInterval(() => {
        setPrompterElapsed((s) => s + 1);
      }, 1000);
    }

    return () => {
      if (prompterRafRef.current !== null) cancelAnimationFrame(prompterRafRef.current);
      if (prompterTimerInterval.current) clearInterval(prompterTimerInterval.current);
    };
  }, [showTeleprompter, prompterPlaying, prompterSpeed]);

  // Keyboard shortcut listener for teleprompter (Space = play/pause, Esc = close)
  useEffect(() => {
    const handleKeyDown = (e: globalThis.KeyboardEvent) => {
      if (!showTeleprompter) return;
      const target = e.target as HTMLElement | null;
      const interactive = target && /^(BUTTON|INPUT|SELECT|TEXTAREA|A)$/.test(target.tagName);
      if (e.code === "Space" && !interactive) {
        e.preventDefault();
        setPrompterPlaying((p) => !p);
      } else if (e.code === "Escape") {
        e.preventDefault();
        setShowTeleprompter(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [showTeleprompter]);

  // Compute active hook text (manual/retried Scene 1 edit clears selectedHookId and updates selectedHookText).
  const activeHookText =
    (selectedHookId && blueprint?.hooks.options.find((h) => h.id === selectedHookId)?.hookText) ||
    blueprint?.hooks.selectedHookText ||
    blueprint?.timeline[0]?.voiceover ||
    blueprint?.hooks.options[0]?.hookText ||
    "";

  // Compute full voiceover incorporating the active selected hook
  const activeFullVoiceover = blueprint
    ? blueprint.timeline
        .map((sc, idx) => (idx === 0 && activeHookText ? activeHookText : sc.voiceover))
        .join(" ")
    : "";

  const activeScene: ShortsScene | null =
    blueprint && blueprint.timeline.length > 0
      ? blueprint.timeline[Math.min(activeSceneIndex, blueprint.timeline.length - 1)]
      : null;

  const activeSceneVoiceover =
    activeSceneIndex === 0 && activeHookText ? activeHookText : activeScene?.voiceover || "";

  const getMethodBadge = (method: ShortsProductionMethod) => {
    return (
      <span
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 4,
          padding: "2px 8px",
          borderRadius: 6,
          fontSize: 10.5,
          fontWeight: 700,
          background: "var(--surface-2)",
          color: "var(--text-secondary)",
          border: "1px solid var(--border)",
          fontFamily: "var(--font-mono)",
        }}
      >
        {method}
      </span>
    );
  };

  const formatTimer = (totalSeconds: number) => {
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  return (
    <div
      className="page-enter work-page short-work"
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 24,
        maxWidth: 1320,
        margin: "0 auto",
        paddingBottom: 120,
      }}
    >
      {/* ── 1. Top Workflow Bar ────────────────────────────────────── */}
      <ProjectWorkflowBar
        currentPhase="script"
        onNextPhase={() => {
          handleSaveToProject();
          navigate("/packaging", {
            state: {
              projectId: activeProject?.id,
              topic: blueprint?.topic || topic,
              title: blueprint?.topic || topic,
            },
          });
        }}
        nextPhaseLabel="Packaging & Thumbnail →"
      />

      {/* ── 2. Studio Title & Actions ──────────────────────────────── */}
      <header className="work-heading">
        <div className="work-intro">
          <span className="work-art" aria-hidden="true"><Clapperboard /></span>
          <div>
            <h1>Shorts Studio</h1>
            <p>{planning ? "Plan a vertical video with timed shots and a voiceover." : "Review each scene, then rehearse your Short."}</p>
          </div>
        </div>
        {blueprint && !planning && (
          <div className="work-actions">
            <VersionHistoryDrawer
              project={activeProject}
              onSaveSnapshot={(snapshots) => activeProject && updateProject(activeProject.id, { snapshots })}
              onRestore={(snapshot, patch) => {
                if (!activeProject) return;
                updateProject(activeProject.id, patch);
                if (snapshot.shorts?.[0]) {
                  setBlueprint(snapshot.shorts[0]);
                  setSelectedHookId(snapshot.shorts[0].hooks.selectedHookId || "");
                  setActiveSceneIndex(0);
                }
              }}
            />

            <button
              onClick={handleExportMarkdown}
              className="btn btn-secondary"
              style={{ fontSize: 13, gap: 6 }}
              title="Download production markdown"
            >
              <Download size={14} /> Export .md
            </button>

            <button
              type="button"
              onClick={() => navigate("/packaging", { state: { projectId: activeProject?.id, topic: blueprint.topic } })}
              className="btn btn-secondary"
              style={{ fontSize: 13, gap: 6 }}
            >
              <Layers size={14} aria-hidden="true" /> Title & cover
            </button>
            <button
              type="button"
              onClick={handleSaveToProject}
              className="btn btn-primary"
              style={{ fontSize: 13, gap: 6 }}
              title="Attaches this generated blueprint into your active project (workspace auto-save only stores draft state)."
            >
              {savedSuccess ? <Check size={14} color="var(--accent-mint)" aria-hidden="true" /> : <Save size={14} aria-hidden="true" />}
              {savedSuccess ? "Saved" : "Save to project"}
            </button>
          </div>
        )}
      </header>

      {error && <ErrorBanner detail={errorDetail} error={error} onRetry={() => handleGenerate()} onDismiss={clearError} />}

      <nav aria-label="Shorts steps" className="short-phases">
        <button type="button" disabled={loading} aria-current={planning ? "step" : undefined} onClick={()=>setEditingPlan(true)}><span>1</span>Topic</button>
        <button type="button" disabled={!blueprint || loading} aria-current={!planning ? "step" : undefined} onClick={()=>setEditingPlan(false)}><span>2</span>Shots</button>
        <button type="button" disabled={!blueprint || loading} onClick={()=>{setPrompterElapsed(0); setPrompterPlaying(false); setShowTeleprompter(true);}}><span>3</span>Rehearse</button>
      </nav>

      {/* ── 3. Configuration & Generation Card ─────────────────────── */}
      {planning && (
        <div className="brief-layout">
          <form className="work-brief" onSubmit={event => {
            event.preventDefault();
            if (!loading && !isPlaceholderTopic(topic)) void handleGenerate();
          }}>
            <label className="brief-question" htmlFor="short-topic">What’s your Short about?</label>
            <input id="short-topic" aria-label="Short topic" className="input" value={topic}
              onChange={e => setTopic(e.target.value)} placeholder="e.g. Street food under ₹100" />
            <fieldset className="short-duration">
              <legend>Length</legend>
              <div>{DURATIONS.map(d => (
                <button type="button" key={d.duration} aria-pressed={duration === d.duration}
                  onClick={() => setDuration(d.duration)}>{d.duration}</button>
              ))}</div>
              <small>{DURATIONS.find(d => d.duration === duration)?.words} of voiceover</small>
            </fieldset>
            <div className="brief-options">
              <label>Style
                <select id="shorts-mode" value={creatorMode} onChange={e=>setCreatorMode(e.target.value as ShortsCreatorMode)}>
                  {CREATOR_MODES.map(m=><option key={m.mode} value={m.mode}>{m.label}</option>)}
                </select>
              </label>
              <label>Language
                <select id="shorts-language" value={language} onChange={e=>setLanguage(e.target.value as typeof language)}>
                  {LANGUAGE_OPTIONS.map(({value,label})=><option key={value} value={value}>{label}</option>)}
                </select>
              </label>
            </div>
            <label className="brief-check"><input type="checkbox" checked={researchMode} onChange={e=>setResearchMode(e.target.checked)} />Search for supporting facts</label>
            <div className="brief-submit">
              <button type="submit" className="btn btn-primary" disabled={loading || isPlaceholderTopic(topic)}>
                {loading ? <RefreshCw size={16} className="spin"/> : <Sparkles size={16}/>}
                {loading ? "Planning shots…" : blueprint ? "Create new shot list" : "Create shot list"}
              </button>
              {blueprint && <button type="button" className="btn btn-secondary" disabled={loading} onClick={()=>setEditingPlan(false)}>Back to shots</button>}
            </div>
          </form>
          <aside className="brief-side">
            {!blueprint ? <section>
              <h2><Zap size={17} />Try a starting idea</h2>
              <p>Choose an example to fill in the topic and settings.</p>
              {QUICK_TEMPLATES.map(tpl=>(
                <button type="button" className="topic-preset" key={tpl.title} disabled={loading} onClick={()=>handleSelectTemplate(tpl)}>
                  <small>{tpl.tag} · {tpl.duration} · {tpl.language}</small>
                  {tpl.title}
                </button>
              ))}
            </section> : <section>
              <h2>Current shot list</h2>
              <p>{blueprint.topic}</p>
              <strong>{blueprint.script.wordCount} words · {blueprint.script.estimatedSeconds}s</strong>
              <button type="button" className="btn btn-secondary" onClick={handleExportMarkdown}><Download size={15}/> Export current draft</button>
            </section>}
            <CreatorNote />
          </aside>
        </div>
      )}

      {/* ── 4. Main Blueprint Studio: 2-Column Responsive Workspace ─── */}
      {blueprint && !planning && (
        <div className="shorts-studio-grid">
          {/* LEFT COLUMN: Blueprint Controls, Hook Variations, and Tabs */}
          <div ref={editorRef} tabIndex={-1} aria-label="Shot editor" role="region" style={{ display: "flex", flexDirection: "column", gap: 20, minWidth: 0 }}>
            <details className="hook-picker">
              <summary><Flame size={18} aria-hidden/><span><strong>Opening line · 0–3s</strong>{activeHookText}</span><span>Options</span></summary>
              <div className="hook-options">
                {blueprint.hooks.options.map((h) => {
                  const isSelected = selectedHookId ? h.id === selectedHookId : h.hookText === activeHookText;
                  return (
                    <button
                      type="button"
                      key={h.id}
                      aria-pressed={isSelected}
                      onClick={(event) => {
                        const picker = event.currentTarget.closest("details");
                        if (picker) {
                          picker.open = false;
                          picker.querySelector("summary")?.focus();
                        }
                        updateScene(0, { voiceover: h.hookText }, undefined, h.id);
                        setActiveSceneIndex(0);
                      }}
                      style={{
                        padding: "14px 16px",
                        borderRadius: "var(--radius-md)",
                        border: isSelected ? "1.5px solid var(--accent)" : "1px solid var(--border)",
                        background: isSelected ? "var(--select-dim)" : "var(--surface-2)",
                        cursor: "pointer",
                        display: "flex",
                        flexDirection: "column",
                        gap: 6,
                        textAlign: "left",
                        color: "inherit",
                        transition: "all 0.18s ease",
                      }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", width: "100%" }}>
                        <span style={{ fontSize: 10, fontWeight: 700, color: isSelected ? "var(--accent)" : "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.05em" }}>
                          {h.type}
                        </span>
                        {isSelected && (
                          <span style={{ display: "inline-flex", alignItems: "center", gap: 3, fontSize: 11, fontWeight: 700, color: "var(--accent)" }}>
                            <Check size={12} aria-hidden="true" /> Active Hook
                          </span>
                        )}
                      </div>

                      <div
                        className={language === "Hindi" || language === "Hinglish" ? "text-hindi" : ""}
                        style={{ fontSize: 13.5, fontWeight: 700, color: "var(--text)", lineHeight: 1.45 }}
                      >
                        "{h.hookText}"
                      </div>

                      <div style={{ fontSize: 11.5, color: "var(--text-muted)", lineHeight: 1.4 }}>
                        {h.whyItWorks}
                      </div>
                    </button>
                  );
                })}
              </div>
            </details>

            <div className="shot-controls"
              style={{
                padding: "12px 18px",
                borderRadius: "var(--radius-md)",
                background: "var(--surface-2)",
                border: "1px solid var(--border)",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                flexWrap: "wrap",
                gap: 12,
                fontSize: 12.5,
                color: "var(--text-secondary)",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap", fontFamily: "var(--font-mono)" }}>
                <span>
                  Words: <strong style={{ color: "var(--text)" }}>{blueprint.script.wordCount}</strong>
                </span>
                <span>
                  Target: <strong style={{ color: "var(--text)" }}>~{blueprint.script.estimatedSeconds}s</strong>
                </span>
                <span>
                  Pacing: <strong style={{ color: "var(--accent-mint)" }}>{blueprint.strategy.pacing}</strong>
                </span>
              </div>

              <button type="button" className="btn btn-secondary jump-preview" onClick={()=>jumpToPanel(previewRef.current)}>
                <Smartphone size={15} /> Open preview · Scene {activeSceneIndex + 1}
              </button>
              {/* Tab Pills */}
              <div role="tablist" aria-label="Shorts blueprint sections" style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {[
                  { id: "timeline", label: "Scenes", icon: Video },
                  { id: "script", label: "Voiceover", icon: FileText },
                  { id: "editing", label: "Editing", icon: Scissors },
                  { id: "checklist", label: "Checklist", icon: ListChecks },
                ].map((t) => {
                  const Icon = t.icon;
                  const isActive = activeTab === t.id;
                  return (
                    <button
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      key={t.id}
                      onClick={() => setActiveTab(t.id as "timeline" | "script" | "editing" | "checklist")}
                      style={{
                        padding: "6px 12px",
                        borderRadius: "var(--radius-full)",
                        border: "none",
                        background: isActive ? "var(--accent)" : "transparent",
                        color: isActive ? "var(--accent-foreground, #0B0B0F)" : "var(--text-muted)",
                        fontSize: 12,
                        fontWeight: 700,
                        cursor: "pointer",
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 5,
                        transition: "all 0.15s ease",
                      }}
                    >
                      <Icon size={12} aria-hidden="true" /> {t.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* TAB 1: Scene Timeline */}
            {activeTab === "timeline" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                {blueprint.timeline.map((scene, idx) => {
                  const isSceneActive = idx === activeSceneIndex;
                  const displayVoiceover = idx === 0 && activeHookText ? activeHookText : scene.voiceover;

                  return (
                    <div
                      key={scene.sceneNumber}
                      style={{
                        borderRadius: "var(--radius-md)",
                        padding: "16px 18px",
                        background: "var(--surface)",
                        border: isSceneActive ? "1.5px solid var(--accent)" : "1px solid var(--border)",
                        display: "flex",
                        flexDirection: "column",
                        gap: 10,
                        transition: "border-color 0.18s ease",
                      }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                        <button
                          type="button"
                          aria-pressed={isSceneActive}
                          onClick={() => setActiveSceneIndex(idx)}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 10,
                            flexWrap: "wrap",
                            background: "transparent",
                            border: "none",
                            padding: 0,
                            color: "inherit",
                            cursor: "pointer",
                            textAlign: "left",
                            flex: 1,
                          }}
                        >
                          <span
                            style={{
                              fontSize: 11,
                              fontWeight: 800,
                              fontFamily: "var(--font-mono)",
                              color: isSceneActive ? "var(--accent)" : "var(--text-primary)",
                            }}
                          >
                            SCENE {scene.sceneNumber} {idx === 0 ? "· HOOK" : ""}
                          </span>
                          <span style={{ fontSize: 11.5, color: "var(--text-muted)", display: "inline-flex", alignItems: "center", gap: 4, fontFamily: "var(--font-mono)" }}>
                            <Clock size={11} aria-hidden="true" /> {scene.timeRange}
                          </span>
                          {getMethodBadge(scene.productionMethod)}
                          {scene.shotType && (
                            <span style={{ fontSize: 11, color: "var(--text-muted)", background: "var(--surface-2)", padding: "2px 8px", borderRadius: 4, border: "1px solid var(--border)" }}>
                              {scene.shotType}
                            </span>
                          )}
                        </button>

                        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                          <button
                            type="button"
                            onClick={() => void retrySingleScene(idx, scene)}
                            disabled={retryingSceneIdx !== null}
                            className="btn btn-ghost btn-sm"
                            style={{ gap: 4, fontSize: 11.5 }}
                            aria-label={`Retry scene ${scene.sceneNumber}`}
                          >
                            <RefreshCw size={12} className={retryingSceneIdx === idx ? "spin" : undefined} aria-hidden="true" />
                            Retry
                          </button>
                          <button
                            type="button"
                            onClick={() => void copyToClipboard(displayVoiceover, `scene-${scene.sceneNumber}`)}
                            className="icon-btn"
                            style={{ width: 32, height: 32 }}
                            aria-label={`Copy spoken line for scene ${scene.sceneNumber}`}
                            title="Copy spoken line"
                          >
                            {copiedSection === `scene-${scene.sceneNumber}` ? <Check size={14} color="var(--accent-mint)" /> : <Copy size={14} />}
                          </button>
                        </div>
                      </div>

                      <textarea
                        className={`writing-textarea ${language === "Hindi" || language === "Hinglish" ? "text-hindi" : ""}`}
                        aria-label={`Spoken line for scene ${scene.sceneNumber}`}
                        rows={2}
                        value={displayVoiceover}
                        onChange={(e) => updateScene(idx, { voiceover: e.target.value })}
                        style={{ minHeight: 62, fontSize: 14.5 }}
                      />

                      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 10, fontSize: 12, color: "var(--text-muted)", paddingTop: 2 }}>
                        <label style={{ display: "grid", gap: 4 }}>
                          <strong style={{ color: "var(--text-secondary)", fontSize: 11.5 }}>Visual Cue</strong>
                          <input
                            className="input"
                            value={scene.visual || ""}
                            onChange={(e) => updateScene(idx, { visual: e.target.value })}
                            style={{ minHeight: 36, fontSize: 12.5 }}
                          />
                        </label>
                        <label style={{ display: "grid", gap: 4 }}>
                          <strong style={{ color: "var(--text-secondary)", fontSize: 11.5 }}>Safe-Zone Text</strong>
                          <input
                            className="input"
                            value={scene.onScreenText?.text || ""}
                            placeholder="Optional overlay text"
                            onChange={(e) =>
                              updateScene(idx, {
                                onScreenText: {
                                  text: e.target.value,
                                  style: scene.onScreenText?.style || "Keyword Badge",
                                  emphasisWords: scene.onScreenText?.emphasisWords || [],
                                },
                              })
                            }
                            style={{ minHeight: 36, fontSize: 12.5 }}
                          />
                        </label>
                      </div>
                      {sceneError?.idx === idx && (
                        <p role="alert" style={{ fontSize: 12.5, color: "var(--accent-red)", margin: 0 }}>
                          {sceneError.message}
                        </p>
                      )}

                      {(scene.sfx || scene.musicCue) && (
                        <div style={{ display: "flex", gap: 14, fontSize: 11.5, color: "var(--text-muted)", borderTop: "1px solid var(--border)", paddingTop: 8 }}>
                          {scene.sfx && (
                            <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                              <Volume2 size={12} color="var(--accent-amber)" /> SFX: {scene.sfx}
                            </span>
                          )}
                          {scene.musicCue && (
                            <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                              <Music size={12} color="var(--accent-mint)" /> Audio: {scene.musicCue}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* TAB 2: Full Spoken Voiceover */}
            {activeTab === "script" && (
              <div
                style={{
                  borderRadius: "var(--radius-lg)",
                  padding: "24px",
                  background: "var(--surface)",
                  border: "1px solid var(--border)",
                  display: "flex",
                  flexDirection: "column",
                  gap: 16,
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <div>
                    <span style={{ fontSize: 13, fontWeight: 700, color: "var(--text)" }}>
                      Full Continuous Script (~{blueprint.script.estimatedSeconds}s)
                    </span>
                    <div style={{ fontSize: 11.5, color: "var(--text-muted)", fontFamily: "var(--font-mono)" }}>
                      Word budget: {blueprint.script.wordCount} words · {blueprint.strategy.pacing}
                    </div>
                  </div>

                  <div style={{ display: "flex", gap: 8 }}>
                    <button
                      onClick={() => copyToClipboard(activeFullVoiceover, "full-voiceover")}
                      className="btn btn-secondary"
                      style={{ fontSize: 12, gap: 5 }}
                    >
                      {copiedSection === "full-voiceover" ? <Check size={13} color="var(--accent-mint)" /> : <Copy size={13} />}
                      Copy Script
                    </button>

                    <button
                      onClick={() => setShowTeleprompter(true)}
                      className="btn btn-secondary"
                      style={{ fontSize: 12, gap: 5 }}
                    >
                      <Smartphone size={13} /> Rehearse
                    </button>
                  </div>
                </div>

                <div
                  className={language === "Hindi" || language === "Hinglish" ? "text-hindi" : ""}
                  style={{
                    fontSize: 15,
                    lineHeight: 1.85,
                    color: "var(--text-primary)",
                    whiteSpace: "pre-wrap",
                    padding: "18px 20px",
                    borderRadius: "var(--radius-md)",
                    background: "var(--surface-2)",
                    border: "1px solid var(--border)",
                  }}
                >
                  {activeFullVoiceover}
                </div>
              </div>
            )}

            {/* TAB 3: Sound & Editing Direction */}
            {activeTab === "editing" && (
              <div
                style={{
                  borderRadius: "var(--radius-lg)",
                  padding: "24px",
                  background: "var(--surface)",
                  border: "1px solid var(--border)",
                  display: "flex",
                  flexDirection: "column",
                  gap: 18,
                }}
              >
                <h3 style={{ fontSize: 15, fontWeight: 700, margin: 0 }}>
                  Editing, Audio & Caption Direction
                </h3>

                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12 }}>
                  <div style={{ padding: "14px", borderRadius: "var(--radius-md)", background: "var(--surface-2)", border: "1px solid var(--border)" }}>
                    <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Cut Frequency</div>
                    <div style={{ fontSize: 14, fontWeight: 700, color: "var(--text)", marginTop: 4 }}>{blueprint.editing.cutFrequency}</div>
                    <div style={{ fontSize: 11.5, color: "var(--text-secondary)", marginTop: 2 }}>{blueprint.editing.pacing}</div>
                  </div>

                  <div style={{ padding: "14px", borderRadius: "var(--radius-md)", background: "var(--surface-2)", border: "1px solid var(--border)" }}>
                    <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Music Track</div>
                    <div style={{ fontSize: 14, fontWeight: 700, color: "var(--text)", marginTop: 4 }}>
                      {blueprint.editing.audioDirection.musicGenre}
                    </div>
                    <div style={{ fontSize: 11.5, color: "var(--text-secondary)", marginTop: 2, fontFamily: "var(--font-mono)" }}>
                      {blueprint.editing.audioDirection.targetBpm} BPM · {blueprint.editing.audioDirection.musicMood}
                    </div>
                  </div>

                  <div style={{ padding: "14px", borderRadius: "var(--radius-md)", background: "var(--surface-2)", border: "1px solid var(--border)" }}>
                    <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>Captions</div>
                    <div style={{ fontSize: 14, fontWeight: 700, color: "var(--text)", marginTop: 4 }}>
                      {blueprint.editing.captionStrategy.style}
                    </div>
                    <div style={{ fontSize: 11.5, color: "var(--text-secondary)", marginTop: 2 }}>
                      Highlight color: <span style={{ color: "var(--accent)", fontWeight: 700 }}>Apricot Accent</span>
                    </div>
                  </div>
                </div>

                {/* SFX Timeline Table */}
                <div>
                  <div style={{ fontSize: 12, fontWeight: 700, color: "var(--text-secondary)", marginBottom: 8 }}>
                    SFX Sound Design Timeline
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                    {blueprint.editing.audioDirection.sfxList.map((s, idx) => (
                      <div
                        key={idx}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          padding: "8px 12px",
                          borderRadius: "var(--radius-sm)",
                          background: "var(--surface-2)",
                          border: "1px solid var(--border)",
                          fontSize: 12,
                        }}
                      >
                        <span style={{ fontFamily: "var(--font-mono)", color: "var(--accent)", fontWeight: 700, minWidth: 50 }}>
                          {s.time}
                        </span>
                        <span style={{ color: "var(--text)", fontWeight: 600, flex: 1, padding: "0 10px" }}>
                          {s.sfx}
                        </span>
                        <span style={{ color: "var(--text-muted)" }}>{s.purpose}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* AI Video Editor Prompt */}
                {blueprint.finalAiEditorPrompt && (
                  <div style={{ borderTop: "1px solid var(--border)", paddingTop: 14 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                      <span style={{ fontSize: 11.5, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>
                        CapCut / Premiere / AI Video Editor Prompt
                      </span>
                      <button
                        onClick={() => copyToClipboard(blueprint.finalAiEditorPrompt, "editor-prompt")}
                        className="btn btn-secondary"
                        style={{ fontSize: 11, padding: "4px 8px" }}
                      >
                        {copiedSection === "editor-prompt" ? <Check size={12} color="var(--accent-mint)" /> : <Copy size={12} />}
                        Copy Prompt
                      </button>
                    </div>
                    <div
                      style={{
                        padding: "10px 14px",
                        borderRadius: "var(--radius-sm)",
                        background: "var(--surface-2)",
                        border: "1px solid var(--border)",
                        fontSize: 12,
                        fontFamily: "var(--font-mono)",
                        color: "var(--text-secondary)",
                        lineHeight: 1.5,
                      }}
                    >
                      {blueprint.finalAiEditorPrompt}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* TAB 4: Filming Checklist */}
            {activeTab === "checklist" && (
              <div
                style={{
                  borderRadius: "var(--radius-lg)",
                  padding: "24px",
                  background: "var(--surface)",
                  border: "1px solid var(--border)",
                  display: "flex",
                  flexDirection: "column",
                  gap: 14,
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <h3 style={{ fontSize: 15, fontWeight: 700, margin: 0 }}>
                    Pre-Recording & Production Checklist
                  </h3>
                  <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
                    Tap items as you prepare
                  </span>
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  {(blueprint.production?.beforeRecording || []).map((item: string, idx: number) => {
                    const isChecked = Boolean(checklistChecks[idx]);
                    return (
                      <button
                        type="button"
                        key={idx}
                        aria-pressed={isChecked}
                        onClick={() => setChecklistChecks((prev) => ({ ...prev, [idx]: !prev[idx] }))}
                        style={{
                          width: "100%",
                          display: "flex",
                          alignItems: "center",
                          gap: 12,
                          padding: "12px 14px",
                          borderRadius: "var(--radius-md)",
                          background: isChecked ? "var(--accent-mint-dim)" : "var(--surface-2)",
                          border: isChecked ? "1px solid var(--accent-mint-border)" : "1px solid var(--border)",
                          fontSize: 13,
                          color: isChecked ? "var(--accent-mint)" : "var(--text)",
                          cursor: "pointer",
                          userSelect: "none",
                          textAlign: "left",
                          transition: "all 0.15s ease",
                        }}
                      >
                        {isChecked ? (
                          <CheckSquare size={16} color="var(--accent-mint)" aria-hidden="true" />
                        ) : (
                          <Square size={16} color="var(--text-muted)" aria-hidden="true" />
                        )}
                        <span style={{ textDecoration: isChecked ? "line-through" : "none" }}>{item}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* RIGHT COLUMN: 9:16 Vertical Phone Mockup with Safe-Zone Guide */}
          <div className="shorts-phone-col" ref={previewRef} tabIndex={-1} role="region" aria-label="Short preview">
            <button type="button" className="btn btn-secondary jump-preview" onClick={()=>jumpToPanel(editorRef.current)}>
              <ChevronLeft size={15}/> Back to editor
            </button>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                padding: "0 6px",
              }}
            >
              <div style={{ fontSize: 12, fontWeight: 700, color: "var(--text)", display: "flex", alignItems: "center", gap: 6 }}>
                <Smartphone size={14} color="var(--accent)" /> 9:16 Shorts Preview
              </div>

              <button
                onClick={() => setSafeZoneVisible((v) => !v)}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 4,
                  padding: "4px 8px",
                  borderRadius: "var(--radius-sm)",
                  background: safeZoneVisible ? "var(--select-dim)" : "var(--surface-2)",
                  border: safeZoneVisible ? "1px solid var(--accent)" : "1px solid var(--border)",
                  color: safeZoneVisible ? "var(--accent)" : "var(--text-muted)",
                  fontSize: 11,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
                title="Toggle YouTube Shorts UI safe zones"
              >
                {safeZoneVisible ? <Eye size={12} /> : <EyeOff size={12} />}
                Safe Zones
              </button>
            </div>

            {/* Phone Frame */}
            <div className="shorts-phone-frame">
              {/* Dynamic Island */}
              <div className="shorts-phone-island" />

              {/* YouTube UI: Top Header */}
              <div className="shorts-yt-header">
                <ChevronLeft size={18} />
                <div
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    background: "rgba(0,0,0,0.5)",
                    padding: "3px 8px",
                    borderRadius: 12,
                    border: "1px solid rgba(255,255,255,0.15)",
                  }}
                >
                  Use sound
                </div>
                <div style={{ display: "flex", gap: 10 }}>
                  <SearchIcon size={16} />
                  <Camera size={16} />
                </div>
              </div>

              {/* Safe Zone Guide Overlay */}
              {safeZoneVisible && (
                <div className="shorts-safe-zone-box">
                  <div className="shorts-safe-zone-badge">Safe Framing Zone</div>
                  <div className="shorts-safe-zone-badge" style={{ alignSelf: "flex-end" }}>
                    Text Safe
                  </div>
                </div>
              )}

              {/* Scene Content inside the Phone */}
              <div className="shorts-scene-layer">
                <div
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                    padding: "3px 10px",
                    borderRadius: "var(--radius-full)",
                    background: "var(--surface-2)",
                    border: "1px solid var(--border)",
                    fontSize: 11,
                    fontFamily: "var(--font-mono)",
                    color: "var(--accent)",
                    fontWeight: 700,
                  }}
                >
                  SCENE {(activeScene?.sceneNumber || 1)} / {blueprint.timeline.length}
                </div>

                {activeScene?.shotType && (
                  <span style={{ fontSize: 10.5, color: "var(--text-secondary)", background: "rgba(0,0,0,0.6)", padding: "2px 8px", borderRadius: 4 }}>
                    {activeScene.shotType}
                  </span>
                )}

                {/* On-Screen Text Overlay */}
                {activeScene?.onScreenText?.text ? (
                  <div
                    style={{
                      background: "rgba(0,0,0,0.8)",
                      border: "1.5px solid var(--accent)",
                      padding: "8px 12px",
                      borderRadius: 8,
                      fontSize: 13,
                      fontWeight: 800,
                      color: "#ffffff",
                      textTransform: "uppercase",
                      letterSpacing: "0.04em",
                      maxWidth: "85%",
                      lineHeight: 1.3,
                    }}
                  >
                    {activeScene.onScreenText.text}
                  </div>
                ) : (
                  <div
                    style={{
                      fontSize: 12,
                      color: "var(--text-muted)",
                      maxWidth: "85%",
                    }}
                  >
                    [Visual: {activeScene?.visual?.slice(0, 70)}...]
                  </div>
                )}

                {/* Dialogue Subtitle */}
                <div
                  className={language === "Hindi" || language === "Hinglish" ? "text-hindi" : ""}
                  style={{
                    fontSize: 12.5,
                    fontWeight: 600,
                    color: "#ffffff",
                    background: "rgba(0,0,0,0.75)",
                    padding: "6px 10px",
                    borderRadius: 6,
                    maxWidth: "92%",
                    lineHeight: 1.4,
                  }}
                >
                  "{activeSceneVoiceover.slice(0, 90)}{activeSceneVoiceover.length > 90 ? "..." : ""}"
                </div>
              </div>

              {/* YouTube UI: Right Rail Action Buttons */}
              <div className="shorts-yt-actions">
                <div className="shorts-yt-action-btn">
                  <ThumbsUp size={18} />
                  <span className="shorts-yt-action-count">84.2K</span>
                </div>
                <div className="shorts-yt-action-btn">
                  <ThumbsDown size={18} />
                  <span className="shorts-yt-action-count">Dislike</span>
                </div>
                <div className="shorts-yt-action-btn">
                  <MessageSquare size={18} />
                  <span className="shorts-yt-action-count">1,420</span>
                </div>
                <div className="shorts-yt-action-btn">
                  <Share2 size={18} />
                  <span className="shorts-yt-action-count">Share</span>
                </div>
                <div className="shorts-yt-action-btn">
                  <Disc3 size={20} color="var(--accent)" />
                </div>
              </div>

              {/* YouTube UI: Bottom Footer */}
              <div className="shorts-yt-footer">
                <div className="shorts-yt-channel">
                  <div className="shorts-yt-avatar">W</div>
                  <span className="shorts-yt-handle">@wavelength</span>
                  <span className="shorts-yt-subscribe">Subscribe</span>
                </div>

                <div className="shorts-yt-title">
                  {blueprint.topic} #Shorts #Viral
                </div>

                <div className="shorts-yt-audio">
                  <Music size={11} /> Original Sound · Wavelength Audio
                </div>
              </div>
            </div>

            {/* Scene Scrubber Controls */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "8px 12px",
                borderRadius: "var(--radius-md)",
                background: "var(--surface)",
                border: "1px solid var(--border)",
              }}
            >
              <button
                type="button"
                onClick={() => setActiveSceneIndex((i) => Math.max(0, i - 1))}
                disabled={activeSceneIndex === 0}
                className="icon-btn"
                style={{ width: 30, height: 30, opacity: activeSceneIndex === 0 ? 0.4 : 1 }}
                aria-label="Previous Scene"
                title="Previous Scene"
              >
                <ChevronLeft size={16} />
              </button>

              <div style={{ display: "flex", gap: 5 }}>
                {blueprint.timeline.map((_, idx) => (
                  <button
                    type="button"
                    key={idx}
                    aria-label={`Preview scene ${idx + 1}`}
                    aria-pressed={idx === activeSceneIndex}
                    onClick={() => setActiveSceneIndex(idx)}
                    style={{
                      width: 24,
                      height: 24,
                      borderRadius: "var(--radius-full)",
                      border: "none",
                      background: idx === activeSceneIndex ? "var(--accent)" : "var(--surface-2)",
                      color: idx === activeSceneIndex ? "var(--accent-foreground, #0B0B0F)" : "var(--text-muted)",
                      fontSize: 10.5,
                      fontWeight: 700,
                      cursor: "pointer",
                      fontFamily: "var(--font-mono)",
                    }}
                  >
                    {idx + 1}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setActiveSceneIndex((i) => Math.min(blueprint.timeline.length - 1, i + 1))}
                disabled={activeSceneIndex === blueprint.timeline.length - 1}
                className="icon-btn"
                style={{ width: 30, height: 30, opacity: activeSceneIndex === blueprint.timeline.length - 1 ? 0.4 : 1 }}
                aria-label="Next Scene"
                title="Next Scene"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── 5. Fullscreen Rehearsal Teleprompter ─────────────────────── */}
      {showTeleprompter && blueprint && (
        <div
          className="teleprompter-modal"
          role="dialog"
          aria-modal="true"
          aria-label="Shorts rehearsal teleprompter"
        >
          {/* Header */}
          <div className="teleprompter-header">
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <div
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 8,
                  background: "var(--accent-dim)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "var(--accent)",
                }}
              >
                <Smartphone size={16} />
              </div>
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", color: "var(--accent)", letterSpacing: "0.08em" }}>
                  Shorts Teleprompter · 9:16 Rehearsal Mode
                </div>
                <div style={{ fontSize: 15, fontWeight: 700, color: "var(--text-primary)" }}>
                  {blueprint.topic}
                </div>
              </div>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  padding: "4px 12px",
                  borderRadius: "var(--radius-sm)",
                  background: "var(--surface-2)",
                  border: "1px solid var(--border)",
                  fontFamily: "var(--font-mono)",
                  fontSize: 13,
                  fontWeight: 700,
                  color: "var(--accent)",
                }}
              >
                <Clock size={13} />
                {formatTimer(prompterElapsed)} / {formatTimer(blueprint.script.estimatedSeconds)}
              </div>

              <button
                type="button"
                onClick={() => setShowTeleprompter(false)}
                className="icon-btn"
                style={{ width: 34, height: 34 }}
                aria-label="Exit rehearsal teleprompter"
                title="Exit Rehearsal (Esc)"
              >
                <X size={18} />
              </button>
            </div>
          </div>

          {/* Eyeline Level Indicator */}
          <div className="teleprompter-eyeline">
            <span className="teleprompter-eyeline-label">EYE LEVEL · LOOK AT CAMERA LENS</span>
          </div>

          {/* Prompter Body (Auto-scrolling) */}
          <div ref={prompterBodyRef} className="teleprompter-body">
            <div
              className={`teleprompter-text prompter-font-${prompterFontSize} ${
                language === "Hindi" || language === "Hinglish" ? "text-hindi" : ""
              }`}
            >
              {activeFullVoiceover}
            </div>
          </div>

          {/* Footer Controls */}
          <div className="teleprompter-footer">
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <button
                onClick={() => setPrompterPlaying((p) => !p)}
                className="btn btn-primary"
                style={{ gap: 6, minWidth: 100 }}
              >
                {prompterPlaying ? <Pause size={15} /> : <Play size={15} />}
                {prompterPlaying ? "Pause (Space)" : "Scroll (Space)"}
              </button>

              <button
                onClick={() => {
                  setPrompterElapsed(0);
                  if (prompterBodyRef.current) prompterBodyRef.current.scrollTop = 0;
                }}
                className="btn btn-secondary"
                style={{ gap: 5 }}
                title="Reset to start"
              >
                <RotateCcw size={14} /> Reset
              </button>
            </div>

            {/* Speed Selector */}
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <span style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>
                Speed:
              </span>
              {[0.75, 1, 1.25, 1.5, 2].map((spd) => (
                <button
                  type="button"
                  key={spd}
                  aria-pressed={prompterSpeed === spd}
                  onClick={() => setPrompterSpeed(spd)}
                  style={{
                    padding: "4px 8px",
                    borderRadius: "var(--radius-sm)",
                    border: "1px solid var(--border)",
                    background: prompterSpeed === spd ? "var(--accent)" : "var(--surface-2)",
                    color: prompterSpeed === spd ? "var(--accent-foreground, #0B0B0F)" : "var(--text-muted)",
                    fontSize: 11,
                    fontWeight: 700,
                    cursor: "pointer",
                    fontFamily: "var(--font-mono)",
                  }}
                >
                  {spd}x
                </button>
              ))}
            </div>

            {/* Font Size Selector */}
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <span style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>
                Text Size:
              </span>
              {(["sm", "md", "lg"] as const).map((sz) => (
                <button
                  type="button"
                  key={sz}
                  aria-pressed={prompterFontSize === sz}
                  onClick={() => setPrompterFontSize(sz)}
                  style={{
                    padding: "4px 10px",
                    borderRadius: "var(--radius-sm)",
                    border: "1px solid var(--border)",
                    background: prompterFontSize === sz ? "var(--accent)" : "var(--surface-2)",
                    color: prompterFontSize === sz ? "var(--accent-foreground, #0B0B0F)" : "var(--text-muted)",
                    fontSize: sz === "sm" ? 11 : sz === "md" ? 13 : 15,
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  {sz === "sm" ? "A-" : sz === "md" ? "A" : "A+"}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

