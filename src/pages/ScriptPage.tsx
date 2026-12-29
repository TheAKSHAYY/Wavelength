import { useState, useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  FileText,
  Loader2,
  Copy,
  Check,
  Download,
  Sparkles,
  Save,
  Eye,
  X,
  BookOpen,
  RotateCw,
  Plus,
  Maximize2,
  Minimize2,
  Wand2,
} from "lucide-react";
import { ErrorBanner } from "../components/SharedUI";
import { api } from "../lib/client";
import { useAppState, useStore } from "../lib/store";
import { projectPreferences } from "../lib/creator";
import CreatorNote from "../components/CreatorNote";
import { defaultLanguage, LANGUAGE_OPTIONS } from "../lib/language";
import { useTask } from "../lib/hooks";
import ProjectWorkflowBar from "../components/ProjectWorkflowBar";
import VersionHistoryDrawer from "../components/VersionHistoryDrawer";
import { appendSnapshot, createProjectSnapshot } from "../lib/project";
import { applyQuickTextAction, humanizeSpokenText, type QuickActionKind } from "../lib/creativeTools";
import type { Script } from "../types";

export default function ScriptPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, state, saveStatus, activeProject, updateProject, createProject, setCurrentProject } = useStore();
  const passedTitle = (location.state as { topic?: string; title?: string })?.title || (location.state as { topic?: string })?.topic || "";
  const passedBaseTopic = (location.state as { baseTopic?: string })?.baseTopic || "";
  const passedAudience = (location.state as { audience?: string })?.audience || "";
  const passedAngle = (location.state as { angle?: string })?.angle || "";

  const [script, setScript] = useAppState("script");
  const [title, setTitle] = useState(passedTitle || activeProject?.title || "");
  const [topic, setTopic] = useState(passedBaseTopic || passedTitle || activeProject?.topic || "");
  const preferences = projectPreferences(user, activeProject);
  const [audienceDraft, setAudienceDraft] = useState<string>();
  const audience = audienceDraft ?? (passedAudience || preferences.audience || "");
  const targetAudience = audience.trim() || undefined;
  const [language, setLanguage] = useState<"English" | "Hindi" | "Hinglish">(
    activeProject?.language || defaultLanguage()
  );
  const [durationPreset, setDurationPreset] = useState<string>("8-12 minutes");
  const [customMinutes, setCustomMinutes] = useState<string>("10");
  const parsedCustomMin = Math.max(1, Math.min(60, Math.round(Number(customMinutes) || 1)));
  const duration = durationPreset === "custom" ? `${parsedCustomMin} minutes` : durationPreset;
  const durationWordHint = (() => {
    const range = duration.match(/^(\d{1,2})\s*-\s*(\d{1,2})/);
    if (range) {
      const a = Number(range[1]) * 140;
      const b = Number(range[2]) * 140;
      return `~${a.toLocaleString()}–${b.toLocaleString()} words`;
    }
    const exact = Number(duration.match(/^\d{1,2}/)?.[0] || 10);
    return `~${(exact * 140).toLocaleString()} words${exact > 20 ? " (expand sections individually if long)" : ""}`;
  })();
  const [mode, setMode] = useState<"outline" | "full">("full");
  const [copied, setCopied] = useState(false);
  const [copiedPart, setCopiedPart] = useState<string | null>(null);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [showTeleprompter, setShowTeleprompter] = useState(false);
  const [focusMode, setFocusMode] = useState(false);
  const [retryingPart, setRetryingPart] = useState<string | null>(null);
  const [sectionError, setSectionError] = useState<{ part: string; message: string } | null>(null);
  const [activeField, setActiveField] = useState<{
    key: "hook" | "intro" | "cta" | `sec-${number}`;
    start: number;
    end: number;
  }>({ key: "hook", start: 0, end: 0 });
  const [textProposal, setTextProposal] = useState<{
    key: "hook" | "intro" | "cta" | `sec-${number}`;
    start: number;
    end: number;
    original: string;
    proposed: string;
    note: string;
    kind: string;
  } | null>(null);
  const [lastUndo, setLastUndo] = useState<{
    key: "hook" | "intro" | "cta" | `sec-${number}`;
    previousFull: string;
  } | null>(null);
  const focusReturnRef = useRef<{ scrollY: number; id?: string; start?: number; end?: number }>({ scrollY: 0 });
  const abortRef = useRef<AbortController | null>(null);
  const retryAbortRef = useRef<AbortController | null>(null);
  const retrySeqRef = useRef(0);
  const activeProjectIdRef = useRef<string | null>(activeProject?.id ?? null);

  const { loading, error, errorDetail, clearError, run } = useTask();

  useEffect(() => {
    activeProjectIdRef.current = activeProject?.id ?? null;
  }, [activeProject?.id]);

  useEffect(() => () => {
    abortRef.current?.abort();
    retryAbortRef.current?.abort();
    retrySeqRef.current += 1;
  }, []);

  // Load the active project's saved script when switching projects so drafts never leak across projects.
  useEffect(() => {
    abortRef.current?.abort();
    retryAbortRef.current?.abort();
    retrySeqRef.current += 1;
    setRetryingPart(null);
    setSectionError(null);
    if (!activeProject) return;
    setTitle(passedTitle || activeProject.packaging?.selectedTitle || activeProject.title || "");
    setTopic(passedBaseTopic || activeProject.topic || activeProject.title || "");
    if (activeProject.language) setLanguage(activeProject.language);
    if (activeProject.longFormScript) {
      const saved = activeProject.longFormScript;
      setScript({
        mode: "full",
        title: saved.title || activeProject.title,
        topic: activeProject.topic || activeProject.title,
        audience: activeProject.targetAudience || preferences.audience,
        language: activeProject.language || language,
        duration,
        hook: saved.hook || "",
        intro: saved.intro || "",
        sections: (saved.sections || []).map((s) => ({
          heading: s.heading,
          purpose: s.goal || undefined,
          content: s.spokenVoiceover,
          retentionOpportunity: s.visualCue || undefined,
        })),
        cta: saved.cta || "",
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeProject?.id]);

  const startManualScript = () => {
    setScript({
      mode: "full",
      title: title.trim() || topic.trim() || "Untitled video",
      topic: topic.trim() || title.trim(),
      audience: targetAudience,
      language,
      duration,
      hook: "",
      intro: "",
      sections: [{ heading: "Main point 1", content: "" }],
      cta: "",
    });
  };

  const retryPart = async (
    partKey: string,
    part: "hook" | "intro" | "section" | "cta",
    sectionIndex?: number
  ) => {
    if (!script || retryingPart) return;
    const baseTopic = topic.trim() || script.topic || title.trim() || script.title || "";
    if (!baseTopic) return;
    const startedProjectId = activeProject?.id ?? null;
    const seq = ++retrySeqRef.current;
    retryAbortRef.current?.abort();
    const controller = new AbortController();
    retryAbortRef.current = controller;
    setRetryingPart(partKey);
    setSectionError(null);
    const sec = sectionIndex !== undefined ? script.sections[sectionIndex] : undefined;
    try {
      const res = await api.post<{ heading?: string; purpose?: string; content: string; retentionOpportunity?: string }>(
        "/api/generate/script-section",
        {
          topic: baseTopic,
          title: title.trim() || script.title || baseTopic,
          audience: targetAudience,
          tone: preferences.tone,
          language,
          part,
          heading: sec?.heading,
          purpose: sec?.purpose,
          currentText:
            part === "hook"
              ? script.hook
              : part === "intro"
                ? script.intro
                : part === "cta"
                  ? script.cta
                  : sec?.content,
        },
        controller.signal
      );
      // Ignore stale, cancelled, or cross-project replies; merge only the matching part into latest state.
      if (controller.signal.aborted || seq !== retrySeqRef.current || activeProjectIdRef.current !== startedProjectId) return;
      setScript((prev) => {
        if (!prev) return prev;
        if (part === "hook") return { ...prev, hook: res.content };
        if (part === "intro") return { ...prev, intro: res.content };
        if (part === "cta") return { ...prev, cta: res.content };
        if (part === "section" && sectionIndex !== undefined) {
          return {
            ...prev,
            sections: prev.sections.map((s, i) =>
              i === sectionIndex
                ? {
                    ...s,
                    heading: res.heading || s.heading,
                    purpose: res.purpose ?? s.purpose,
                    content: res.content,
                    retentionOpportunity: res.retentionOpportunity ?? s.retentionOpportunity,
                  }
                : s
            ),
          };
        }
        return prev;
      });
    } catch (err) {
      if (controller.signal.aborted || seq !== retrySeqRef.current || activeProjectIdRef.current !== startedProjectId) return;
      setSectionError({
        part: partKey,
        message: err instanceof Error ? err.message : "Couldn’t rewrite this part. Your draft is still safe.",
      });
    } finally {
      if (seq === retrySeqRef.current) setRetryingPart(null);
    }
  };

  const enterFocusMode = () => {
    const active = document.activeElement as HTMLTextAreaElement | null;
    focusReturnRef.current = {
      scrollY: window.scrollY,
      id: active?.id || undefined,
      start: active?.selectionStart ?? undefined,
      end: active?.selectionEnd ?? undefined,
    };
    setFocusMode(true);
  };

  const exitFocusMode = () => {
    setFocusMode(false);
    const saved = focusReturnRef.current;
    requestAnimationFrame(() => {
      window.scrollTo(0, saved.scrollY);
      if (saved.id) {
        const el = document.getElementById(saved.id) as HTMLTextAreaElement | null;
        if (el) {
          el.focus();
          if (typeof saved.start === "number" && typeof saved.end === "number") {
            el.setSelectionRange(saved.start, saved.end);
          }
        }
      }
    });
  };

  useEffect(() => {
    document.body.classList.toggle("script-focus-mode", focusMode);
    if (!focusMode) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setFocusMode(false);
        const saved = focusReturnRef.current;
        requestAnimationFrame(() => {
          window.scrollTo(0, saved.scrollY);
          if (saved.id) {
            const el = document.getElementById(saved.id) as HTMLTextAreaElement | null;
            if (el) {
              el.focus();
              if (typeof saved.start === "number" && typeof saved.end === "number") {
                el.setSelectionRange(saved.start, saved.end);
              }
            }
          }
        });
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.body.classList.remove("script-focus-mode");
    };
  }, [focusMode]);

  const getFieldText = (key: "hook" | "intro" | "cta" | `sec-${number}`): string => {
    if (!script) return "";
    if (key === "hook") return script.hook || "";
    if (key === "intro") return script.intro || "";
    if (key === "cta") return script.cta || "";
    const idx = Number(key.replace("sec-", ""));
    return script.sections[idx]?.content || "";
  };

  const setFieldText = (key: "hook" | "intro" | "cta" | `sec-${number}`, nextText: string) => {
    setScript((prev) => {
      if (!prev) return prev;
      if (key === "hook") return { ...prev, hook: nextText };
      if (key === "intro") return { ...prev, intro: nextText };
      if (key === "cta") return { ...prev, cta: nextText };
      const idx = Number(key.replace("sec-", ""));
      return {
        ...prev,
        sections: prev.sections.map((s, i) => (i === idx ? { ...s, content: nextText } : s)),
      };
    });
  };

  const trackSelection = (key: "hook" | "intro" | "cta" | `sec-${number}`, el: HTMLTextAreaElement) => {
    setActiveField({ key, start: el.selectionStart ?? 0, end: el.selectionEnd ?? 0 });
  };

  const runLocalAction = (action: QuickActionKind | "humanize") => {
    if (!script) return;
    const full = getFieldText(activeField.key);
    const hasSelection = activeField.end > activeField.start && activeField.end <= full.length;
    const start = hasSelection ? activeField.start : 0;
    const end = hasSelection ? activeField.end : full.length;
    const slice = full.slice(start, end);
    if (!slice.trim()) return;
    if (action === "humanize") {
      const h = humanizeSpokenText(slice, state.creatorDna);
      setTextProposal({
        key: activeField.key,
        start,
        end,
        original: slice,
        proposed: h.revised,
        note: h.unchanged
          ? "Local check (no AI call): spoken rhythm already looks clean — no filler removed."
          : `Local check (no AI call): removed ${h.removals.length ? h.removals.join(", ") : "long run-on pause"} while preserving facts and wording.`,
        kind: "Humanizer",
      });
      return;
    }
    const r = applyQuickTextAction(slice, action, state.creatorDna);
    setTextProposal({
      key: activeField.key,
      start,
      end,
      original: slice,
      proposed: r.proposed,
      note: r.note,
      kind: action === "shorten" ? "Shorten" : action === "catchy" ? "Make catchy" : action === "tone" ? "Change tone" : "Rewrite",
    });
  };

  const acceptProposal = () => {
    if (!textProposal || !script) return;
    const full = getFieldText(textProposal.key);
    setLastUndo({ key: textProposal.key, previousFull: full });
    const next = full.slice(0, textProposal.start) + textProposal.proposed + full.slice(textProposal.end);
    setFieldText(textProposal.key, next);
    setTextProposal(null);
  };

  const undoLastLocalEdit = () => {
    if (!lastUndo) return;
    setFieldText(lastUndo.key, lastUndo.previousFull);
    setLastUndo(null);
  };

  useEffect(() => {
    if (!showTeleprompter) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowTeleprompter(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showTeleprompter]);

  const copySnippet = async (text: string, key: string) => {
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(text);
      setCopiedPart(key);
      setTimeout(() => setCopiedPart((cur) => (cur === key ? null : cur)), 1800);
    } catch {
      // Clipboard blocked; leave state unchanged instead of showing false success.
    }
  };

  useEffect(() => {
    if (passedTitle) setTitle(passedTitle);
    if (passedBaseTopic) setTopic(passedBaseTopic);
  }, [passedTitle, passedBaseTopic]);

  useEffect(() => {
    setAudienceDraft(undefined);
  }, [activeProject?.id, passedAudience]);

  const generate = async (customMode?: "outline" | "full") => {
    const targetMode = customMode || mode;
    if (!topic.trim() && !title.trim()) return;
    const startedProjectId = activeProject?.id ?? null;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    clearError();
    await run(async () => {
      const parsed = await api
        .post<Script>(
          "/api/generate/script",
          {
            topic: topic.trim() || title.trim(),
            title: title.trim() || topic.trim(),
            audience: targetAudience,
            tone: preferences.tone,
            angle: passedAngle,
            language,
            duration,
            mode: targetMode,
          },
          controller.signal
        )
        .catch((err) => {
          if (controller.signal.aborted) return null;
          throw err;
        });
      if (!parsed || controller.signal.aborted || activeProjectIdRef.current !== startedProjectId) return;
      setScript(parsed);

      if (activeProject) {
        const snapshots = activeProject.longFormScript
          ? appendSnapshot(activeProject, createProjectSnapshot(activeProject, "before-regenerate", "Before new script"))
          : activeProject.snapshots;
        updateProject(activeProject.id, {
          title: parsed.title || title || topic,
          targetAudience,
          language,
          status: "Writing",
          progressPercent: Math.max(activeProject.progressPercent || 0, 85),
          snapshots,
          longFormScript: {
            title: parsed.title || title || topic,
            hook: parsed.hook,
            intro: parsed.intro,
            sections: (parsed.sections || []).map((s, idx) => ({
              id: `sec_${idx + 1}`,
              heading: s.heading,
              goal: s.purpose || "",
              spokenVoiceover: s.content,
              visualCue: s.retentionOpportunity || "",
            })),
            cta: parsed.cta,
            estimatedMinutes: Math.max(
              1,
              Math.round(
                `${parsed.hook} ${parsed.intro} ${(parsed.sections || []).map((s) => s.content).join(" ")} ${parsed.cta}`
                  .trim()
                  .split(/\s+/)
                  .filter(Boolean).length / 140
              )
            ),
          },
        });
      }
    });
  };

  const handleSaveToProject = () => {
    if (!script) return;
    const longFormObj = {
      title: script.title || title || topic,
      hook: script.hook,
      intro: script.intro,
      sections: (script.sections || []).map((s, idx) => ({
        id: `sec_${idx + 1}`,
        heading: s.heading,
        goal: s.purpose || "",
        spokenVoiceover: s.content,
        visualCue: s.retentionOpportunity || "",
      })),
      cta: script.cta,
      estimatedMinutes: Number((totalWords / 140).toFixed(1)) || 8,
    };

    if (activeProject) {
      updateProject(activeProject.id, {
        longFormScript: longFormObj,
        targetAudience,
        language,
        title: script.title || title || activeProject.title,
        progressPercent: Math.max(activeProject.progressPercent || 0, 85),
        status: "Writing",
      });
    } else {
      const proj = createProject({
        title: script.title || title || topic,
        topic: topic || title,
        contentType: "Full Video",
        targetAudience,
        language,
        longFormScript: longFormObj,
        progressPercent: 85,
        status: "Writing",
      });
      setCurrentProject(proj.id);
    }
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 2500);
  };

  const copyFullScript = async () => {
    if (!script) return;
    const fullText = [
      `TITLE: ${script.title || title || topic}`,
      `CORE TOPIC: ${script.topic || topic}`,
      `TARGET AUDIENCE: ${script.audience || audience}`,
      `LANGUAGE: ${script.language || language}`,
      `\n--- HOOK (0:00 - 0:15) ---\n${script.hook}`,
      `\n--- INTRO & PREMISE (0:15 - 0:45) ---\n${script.intro}`,
      `\n--- MAIN CONTENT ---`,
      ...(script.sections || []).map((s, idx) => `\n[SECTION ${idx + 1}: ${s.heading}]\n${s.purpose ? `Purpose: ${s.purpose}\n` : ""}${s.content}`),
      `\n--- CALL TO ACTION ---\n${script.cta}`,
      script.chapters && script.chapters.length > 0 ? `\n--- CHAPTERS ---\n${script.chapters.join("\n")}` : "",
    ].join("\n");

    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(fullText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const downloadScript = () => {
    if (!script) return;
    const fullText = [
      `# ${script.title || title || topic}`,
      `**Core Topic:** ${script.topic || topic}`,
      `**Target Audience:** ${script.audience || audience} | **Language:** ${script.language || language}`,
      `\n## HOOK (0:00 - 0:15)\n${script.hook}`,
      `\n## INTRO & PREMISE (0:15 - 0:45)\n${script.intro}`,
      `\n## MAIN CONTENT`,
      ...(script.sections || []).map((s, idx) => `\n### Section ${idx + 1}: ${s.heading}\n${s.purpose ? `*Purpose: ${s.purpose}*\n\n` : ""}${s.content}`),
      `\n## CALL TO ACTION\n${script.cta}`,
      script.chapters && script.chapters.length > 0 ? `\n## CHAPTERS\n${script.chapters.join("\n")}` : "",
    ].join("\n");

    const blob = new Blob([fullText], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(script.title || title || topic).toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, "-")}-script.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // Approximate spoken reading words and duration
  const totalWords = script
    ? `${script.hook} ${script.intro} ${script.sections?.map((s) => s.content).join(" ") || ""} ${script.cta}`
        .trim()
        .split(/\s+/)
        .filter(Boolean).length
    : 0;
  const estimatedReadMinutes = Math.round((totalWords / 140) * 10) / 10;

  return (
    <div
      className="page-enter work-page script-work"
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 24,
        maxWidth: 1160,
        margin: "0 auto",
        paddingBottom: 60,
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
              topic: script?.topic || topic,
              title: script?.title || title,
            },
          });
        }}
        nextPhaseLabel="Packaging & Titles →"
      />

      {/* ── 2. Studio Title & Actions ──────────────────────────────── */}
      <header className="work-heading">
        <div className="work-intro">
          <span className="work-art" aria-hidden="true"><FileText /></span>
          <div><h1>Script Studio</h1>
          <p>{script ? "Edit your narration, then read it in the teleprompter." : "Start with a topic or write your own script."}</p></div>
        </div>

        {script && (
          <div className="work-actions">
            <button
              type="button"
              onClick={focusMode ? exitFocusMode : enterFocusMode}
              className="btn btn-secondary btn-sm"
              style={{ minHeight: 38, paddingInline: 12 }}
            >
              {focusMode ? <Minimize2 size={14} aria-hidden="true" /> : <Maximize2 size={14} aria-hidden="true" />}
              {focusMode ? "Exit focus" : "Focus mode"}
            </button>

            <button
              type="button"
              onClick={() => setShowTeleprompter(true)}
              className="btn btn-secondary btn-sm"
              style={{ minHeight: 38, paddingInline: 12 }}
            >
              <Eye size={14} aria-hidden="true" /> Teleprompter
            </button>

            <button
              type="button"
              onClick={copyFullScript}
              className="btn btn-secondary btn-sm"
              style={{ minHeight: 38, paddingInline: 12 }}
            >
              {copied ? <Check size={14} color="var(--accent-mint)" aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
              {copied ? "Copied!" : "Copy script"}
            </button>

            <button
              type="button"
              onClick={downloadScript}
              className="btn btn-secondary btn-sm"
              style={{ minHeight: 38, paddingInline: 12 }}
            >
              <Download size={14} aria-hidden="true" /> Download .md
            </button>

            <VersionHistoryDrawer
              project={activeProject}
              onSaveSnapshot={(snapshots) => activeProject && updateProject(activeProject.id, { snapshots })}
              onRestore={(snapshot, patch) => {
                if (!activeProject) return;
                updateProject(activeProject.id, patch);
                if (snapshot.longFormScript) {
                  const saved = snapshot.longFormScript;
                  setTitle(saved.title || snapshot.title);
                  setScript({
                    mode: "full",
                    title: saved.title || snapshot.title,
                    topic: snapshot.topic,
                    audience: targetAudience,
                    language,
                    duration,
                    hook: saved.hook,
                    intro: saved.intro,
                    sections: saved.sections.map((s) => ({
                      heading: s.heading,
                      purpose: s.goal || undefined,
                      content: s.spokenVoiceover,
                      retentionOpportunity: s.visualCue || undefined,
                    })),
                    cta: saved.cta,
                  });
                }
              }}
            />

            <button
              type="button"
              onClick={handleSaveToProject}
              className="btn btn-primary btn-sm"
              style={{ minHeight: 38, paddingInline: 14 }}
              title="Attaches this script to your active project blueprint."
            >
              {savedSuccess ? <Check size={14} aria-hidden="true" /> : <Save size={14} aria-hidden="true" />}
              {savedSuccess ? "Saved" : "Save to project"}
            </button>
          </div>
        )}
      </header>

      {error && <ErrorBanner detail={errorDetail} error={error} onRetry={() => generate()} onDismiss={clearError} />}

      {/* ── 3. Configuration & Generation Card ─────────────────────── */}
      <details key={script ? "draft" : "new"} open={!script} className="script-brief">
        <summary>Script settings <small>{language} · {duration} · {mode === "full" ? "Full script" : "Outline"}</small></summary>
        <div className="work-brief">
          <div style={{ flex: 1, minWidth: "min(100%, 280px)" }}>
            <label className="brief-question" htmlFor="script-topic">Video topic or working title</label>
            <input
              id="script-topic"
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !loading && topic.trim()) void generate();
              }}
              placeholder="e.g. Why Senior Developers Write Less Code..."
              style={{
                width: "100%",
                height: 44,
                padding: "0 14px",
                borderRadius: "var(--radius-md)",
                background: "var(--surface-2)",
                border: "1px solid var(--border)",
                color: "var(--text)",
                fontSize: 14,
                outline: "none",
              }}
            />
          </div>
          <div className="brief-options">
          <div>
            <label htmlFor="script-audience" style={{ display: "block", fontSize: 11, fontWeight: 700, color: "var(--text-muted)", marginBottom: 4, textTransform: "uppercase" }}>
              Target audience
            </label>
            <input
              id="script-audience"
              className="input"
              value={audience}
              onChange={(e) => setAudienceDraft(e.target.value)}
              maxLength={200}
              placeholder={user?.target_audience || "Who is this video for?"}
              style={{ width: "100%", height: 38, padding: "0 10px", fontSize: 13 }}
            />
          </div>
          <div>
            <label htmlFor="script-duration" style={{ display: "block", fontSize: 11, fontWeight: 700, color: "var(--text-muted)", marginBottom: 4 }}>
              Target Length
            </label>
            <select
              id="script-duration"
              value={durationPreset}
              onChange={(e) => setDurationPreset(e.target.value)}
              style={{
                width: "100%",
                height: 38,
                padding: "0 10px",
                borderRadius: "var(--radius-md)",
                background: "var(--surface-2)",
                border: "1px solid var(--border)",
                color: "var(--text)",
                fontSize: 13,
              }}
            >
              <option value="1-2 minutes">1–2 minutes</option>
              <option value="3-5 minutes">3–5 minutes</option>
              <option value="5-8 minutes">5–8 minutes</option>
              <option value="8-12 minutes">8–12 minutes</option>
              <option value="12-15 minutes">12–15 minutes</option>
              <option value="20 minutes">20 minutes</option>
              <option value="30 minutes">30 minutes</option>
              <option value="custom">Custom (1–60 min)…</option>
            </select>
            {durationPreset === "custom" && (
              <input
                type="number"
                min={1}
                max={60}
                value={customMinutes}
                onChange={(e) => setCustomMinutes(e.target.value)}
                aria-label="Custom script length in minutes"
                className="input"
                placeholder="Minutes (1–60)"
                style={{ width: "100%", height: 36, marginTop: 6, padding: "0 10px", fontSize: 13 }}
              />
            )}
            <small style={{ display: "block", marginTop: 4, fontSize: 11, color: "var(--text-muted)" }}>
              {durationWordHint} at ~140 wpm
            </small>
          </div>

          <div>
            <label htmlFor="script-language" style={{ display: "block", fontSize: 11, fontWeight: 700, color: "var(--text-muted)", marginBottom: 4 }}>
              Language
            </label>
            <select
              id="script-language"
              value={language}
              onChange={(e) => setLanguage(e.target.value as "English" | "Hindi" | "Hinglish")}
              style={{
                width: "100%",
                height: 38,
                padding: "0 10px",
                borderRadius: "var(--radius-md)",
                background: "var(--surface-2)",
                border: "1px solid var(--border)",
                color: "var(--text)",
                fontSize: 13,
              }}
            >
              {LANGUAGE_OPTIONS.map(({value, label}) => <option key={value} value={value}>{label}</option>)}
            </select>
          </div>

          <div>
            <label style={{ display: "block", fontSize: 11, fontWeight: 700, color: "var(--text-muted)", marginBottom: 4 }}>
              Draft format
            </label>
            <div style={{ display: "flex", gap: 6 }}>
              <button
                type="button"
                aria-pressed={mode === "full"}
                onClick={() => setMode("full")}
                className={`btn ${mode === "full" ? "btn-select" : "btn-secondary"}`}
                style={{ flex: 1, height: 38, fontSize: 12 }}
              >
                Full script
              </button>
              <button
                type="button"
                aria-pressed={mode === "outline"}
                onClick={() => setMode("outline")}
                className={`btn ${mode === "outline" ? "btn-select" : "btn-secondary"}`}
                style={{ flex: 1, height: 38, fontSize: 12 }}
              >
                Outline
              </button>
            </div>
          </div>
        </div>
          <CreatorNote audience={targetAudience ?? user?.target_audience ?? ""} />
          <div className="brief-submit">
          <button
            onClick={() => generate()}
            disabled={loading || !topic.trim()}
            className="btn btn-primary"
            style={{ height: 44, padding: "0 22px", fontSize: 13.5, gap: 6 }}
          >
            {loading ? <Loader2 size={15} className="spin" /> : <Sparkles size={15} />}
            {loading ? "Writing…" : mode === "outline" ? "Create outline" : "Write script"}
          </button>
          {loading && (
            <button
              type="button"
              className="btn btn-secondary"
              style={{ height: 44 }}
              onClick={() => abortRef.current?.abort()}
            >
              Stop waiting
            </button>
          )}
            {!script && <button type="button" className="btn btn-secondary" disabled={loading} onClick={startManualScript}><Plus size={15}/>Write manually</button>}
          </div>
        </div>
      </details>

      {/* ── 4. Script Document Display ─────────────────────────────── */}
      {script ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          {/* Read Time & Stats Banner */}
          <div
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
            <div>
              Spoken Word Count: <strong style={{ color: "var(--text)" }}>{totalWords} words</strong> •
              Estimated Duration: <strong style={{ color: "var(--accent-mint)" }}>~{estimatedReadMinutes} minutes</strong> (at ~140 wpm cadence)
            </div>

            <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
              {script.sections?.length || 0} Body Sections
            </span>
          </div>

          {focusMode && (
            <div className="focus-mode-bar" role="region" aria-label="Focus mode controls">
              <span style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)" }}>
                Focus mode · {saveStatus === "saving" ? "Saving…" : saveStatus === "error" ? "Sync failed" : "Saved"}
              </span>
              <button type="button" className="btn btn-secondary btn-sm" onClick={exitFocusMode} style={{ gap: 6 }}>
                <Minimize2 size={13} aria-hidden="true" /> Exit focus (Esc)
              </button>
            </div>
          )}

          {/* P2: Local Quick Actions & Humanizer (zero AI call, preserves surrounding text) */}
          <div className="card" style={{ padding: "12px 14px", display: "grid", gap: 10 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
              <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                <Wand2 size={13} aria-hidden="true" style={{ verticalAlign: "-2px", marginRight: 5 }} />
                Active: <strong>{activeField.key.replace("sec-", "Section ")}</strong>
                {activeField.end > activeField.start ? ` (${activeField.end - activeField.start} chars selected)` : " (full block)"}
              </span>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {(["rewrite", "shorten", "catchy", "tone"] as const).map((a) => (
                  <button key={a} type="button" className="btn btn-secondary btn-sm" onClick={() => runLocalAction(a)}>
                    {a === "rewrite" ? "Rewrite" : a === "shorten" ? "Shorten" : a === "catchy" ? "Make catchy" : "Change tone"}
                  </button>
                ))}
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => runLocalAction("humanize")}>
                  Humanize
                </button>
                {lastUndo && (
                  <button type="button" className="btn btn-ghost btn-sm" onClick={undoLastLocalEdit}>
                    Undo edit
                  </button>
                )}
              </div>
            </div>
            {textProposal && (
              <div style={{ display: "grid", gap: 8, padding: 12, borderRadius: 10, background: "var(--surface-2)", border: "1px solid var(--select-border)" }}>
                <small style={{ color: "var(--text-secondary)" }}><strong>{textProposal.kind}:</strong> {textProposal.note}</small>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 10, fontSize: 13 }}>
                  <div><strong style={{ display: "block", fontSize: 11, color: "var(--text-muted)", marginBottom: 3 }}>ORIGINAL</strong>{textProposal.original}</div>
                  <div><strong style={{ display: "block", fontSize: 11, color: "var(--accent-mint)", marginBottom: 3 }}>PROPOSED</strong>{textProposal.proposed}</div>
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  <button type="button" className="btn btn-primary btn-sm" onClick={acceptProposal}>Accept</button>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setTextProposal(null)}>Reject</button>
                </div>
              </div>
            )}
          </div>

          {/* Section 1: 0–15s Hook */}
          <div
            style={{
              borderRadius: "var(--radius-md)",
              padding: "20px 22px",
              background: "var(--surface)",
              border: "1px solid var(--border)",
              display: "flex",
              flexDirection: "column",
              gap: 10,
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <label htmlFor="script-hook-edit" style={{ fontSize: 11.5, fontWeight: 700, fontFamily: "var(--font-mono)", color: "var(--accent-amber)", textTransform: "uppercase" }}>
                Act 1: Verbal Hook (0:00 – 0:15)
              </label>
              <div style={{ display: "flex", gap: 6 }}>
                <button
                  type="button"
                  onClick={() => void retryPart("hook", "hook")}
                  disabled={Boolean(retryingPart)}
                  className="btn btn-ghost btn-sm"
                  style={{ gap: 5 }}
                >
                  {retryingPart === "hook" ? <Loader2 size={12} className="spin" /> : <RotateCw size={12} />}
                  Retry hook
                </button>
                <button
                  type="button"
                  onClick={() => void copySnippet(script.hook, "hook")}
                  className="icon-btn"
                  style={{ width: 32, height: 32 }}
                  aria-label="Copy hook"
                  title="Copy hook"
                >
                  {copiedPart === "hook" ? <Check size={14} color="var(--accent-mint)" /> : <Copy size={14} />}
                </button>
              </div>
            </div>
            <textarea
              id="script-hook-edit"
              className={`writing-textarea ${language === "Hindi" || language === "Hinglish" ? "text-hindi" : ""}`}
              value={script.hook}
              placeholder="Write your opening hook…"
              onFocus={(e) => trackSelection("hook", e.currentTarget)}
              onSelect={(e) => trackSelection("hook", e.currentTarget)}
              onChange={(e) => setScript({ ...script, hook: e.target.value })}
            />
            {sectionError?.part === "hook" && (
              <p role="alert" style={{ fontSize: 12.5, color: "var(--accent-red)", margin: 0 }}>{sectionError.message}</p>
            )}
          </div>

          {/* Section 2: Intro & Premise */}
          <div
            style={{
              borderRadius: "var(--radius-md)",
              padding: "20px 22px",
              background: "var(--surface)",
              border: "1px solid var(--border)",
              display: "flex",
              flexDirection: "column",
              gap: 10,
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <label htmlFor="script-intro-edit" style={{ fontSize: 11.5, fontWeight: 700, fontFamily: "var(--font-mono)", color: "var(--accent-blue)", textTransform: "uppercase" }}>
                Act 2: Premise &amp; Stakes (0:15 – 0:45)
              </label>
              <div style={{ display: "flex", gap: 6 }}>
                <button
                  type="button"
                  onClick={() => void retryPart("intro", "intro")}
                  disabled={Boolean(retryingPart)}
                  className="btn btn-ghost btn-sm"
                  style={{ gap: 5 }}
                >
                  {retryingPart === "intro" ? <Loader2 size={12} className="spin" /> : <RotateCw size={12} />}
                  Retry intro
                </button>
                <button
                  type="button"
                  onClick={() => void copySnippet(script.intro, "intro")}
                  className="icon-btn"
                  style={{ width: 32, height: 32 }}
                  aria-label="Copy intro"
                  title="Copy intro"
                >
                  {copiedPart === "intro" ? <Check size={14} color="var(--accent-mint)" /> : <Copy size={14} />}
                </button>
              </div>
            </div>
            <textarea
              id="script-intro-edit"
              className={`writing-textarea ${language === "Hindi" || language === "Hinglish" ? "text-hindi" : ""}`}
              value={script.intro}
              placeholder="Set up why the viewer should care…"
              onFocus={(e) => trackSelection("intro", e.currentTarget)}
              onSelect={(e) => trackSelection("intro", e.currentTarget)}
              onChange={(e) => setScript({ ...script, intro: e.target.value })}
            />
            {sectionError?.part === "intro" && (
              <p role="alert" style={{ fontSize: 12.5, color: "var(--accent-red)", margin: 0 }}>{sectionError.message}</p>
            )}
          </div>

          {/* Section 3: Body Sections */}
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <h2 style={{ fontSize: 15, fontWeight: 700, margin: 0, color: "var(--text)" }}>
                Core Narrative Sections
              </h2>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() =>
                  setScript({
                    ...script,
                    sections: [...(script.sections || []), { heading: `Section ${(script.sections?.length || 0) + 1}`, content: "" }],
                  })
                }
              >
                <Plus size={13} /> Add section
              </button>
            </div>

            {script.sections?.map((section, idx) => {
              const partKey = `sec-${idx}`;
              return (
                <div
                  key={idx}
                  style={{
                    borderRadius: "var(--radius-md)",
                    padding: "20px 22px",
                    background: "var(--surface)",
                    border: "1px solid var(--border)",
                    display: "flex",
                    flexDirection: "column",
                    gap: 12,
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 10, flex: 1, minWidth: 200 }}>
                      <span style={{ fontSize: 11, fontWeight: 700, fontFamily: "var(--font-mono)", color: "var(--accent)", flexShrink: 0 }}>
                        SECTION {idx + 1}
                      </span>
                      <input
                        className="input"
                        aria-label={`Heading for section ${idx + 1}`}
                        value={section.heading}
                        onChange={(e) =>
                          setScript({
                            ...script,
                            sections: script.sections.map((s, i) => (i === idx ? { ...s, heading: e.target.value } : s)),
                          })
                        }
                        style={{ minHeight: 36, fontWeight: 600, fontSize: 14.5 }}
                      />
                    </div>

                    <div style={{ display: "flex", gap: 6 }}>
                      <button
                        type="button"
                        onClick={() => void retryPart(partKey, "section", idx)}
                        disabled={Boolean(retryingPart)}
                        className="btn btn-ghost btn-sm"
                        style={{ gap: 5 }}
                        aria-label={`Retry section ${idx + 1}`}
                      >
                        {retryingPart === partKey ? <Loader2 size={12} className="spin" /> : <RotateCw size={12} />}
                        Retry section
                      </button>
                      <button
                        type="button"
                        onClick={() => void copySnippet(section.content, partKey)}
                        className="icon-btn"
                        style={{ width: 32, height: 32 }}
                        aria-label={`Copy section ${idx + 1}`}
                        title="Copy section"
                      >
                        {copiedPart === partKey ? <Check size={14} color="var(--accent-mint)" /> : <Copy size={14} />}
                      </button>
                    </div>
                  </div>

                  {section.purpose && (
                    <div style={{ fontSize: 12, color: "var(--accent-mint)", fontWeight: 550 }}>
                      Goal: {section.purpose}
                    </div>
                  )}

                  <textarea
                    className={`writing-textarea ${language === "Hindi" || language === "Hinglish" ? "text-hindi" : ""}`}
                    aria-label={`Script text for section ${idx + 1}`}
                    rows={4}
                    value={section.content}
                    placeholder="Write what you’ll say in this section…"
                    onFocus={(e) => trackSelection(`sec-${idx}`, e.currentTarget)}
                    onSelect={(e) => trackSelection(`sec-${idx}`, e.currentTarget)}
                    onChange={(e) =>
                      setScript({
                        ...script,
                        sections: script.sections.map((s, i) => (i === idx ? { ...s, content: e.target.value } : s)),
                      })
                    }
                  />

                  <input
                    className="input"
                    aria-label={`Visual cue for section ${idx + 1}`}
                    value={section.retentionOpportunity || ""}
                    placeholder="Optional visual cue / B-roll note…"
                    onChange={(e) =>
                      setScript({
                        ...script,
                        sections: script.sections.map((s, i) =>
                          i === idx ? { ...s, retentionOpportunity: e.target.value } : s
                        ),
                      })
                    }
                    style={{ minHeight: 36, fontSize: 12.5 }}
                  />
                  {sectionError?.part === partKey && (
                    <p role="alert" style={{ fontSize: 12.5, color: "var(--accent-red)", margin: 0 }}>{sectionError.message}</p>
                  )}
                </div>
              );
            })}
          </div>

          {/* Section 4: Call to Action (CTA) */}
          <div
            style={{
              borderRadius: "var(--radius-md)",
              padding: "20px 22px",
              background: "var(--surface)",
              border: "1px solid var(--border)",
              display: "flex",
              flexDirection: "column",
              gap: 10,
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <label htmlFor="script-cta-edit" style={{ fontSize: 11.5, fontWeight: 700, fontFamily: "var(--font-mono)", color: "var(--accent-mint)", textTransform: "uppercase" }}>
                Payoff &amp; Call to Action (CTA)
              </label>
              <div style={{ display: "flex", gap: 6 }}>
                <button
                  type="button"
                  onClick={() => void retryPart("cta", "cta")}
                  disabled={Boolean(retryingPart)}
                  className="btn btn-ghost btn-sm"
                  style={{ gap: 5 }}
                >
                  {retryingPart === "cta" ? <Loader2 size={12} className="spin" /> : <RotateCw size={12} />}
                  Retry CTA
                </button>
                <button
                  type="button"
                  onClick={() => void copySnippet(script.cta, "cta")}
                  className="icon-btn"
                  style={{ width: 32, height: 32 }}
                  aria-label="Copy call to action"
                  title="Copy CTA"
                >
                  {copiedPart === "cta" ? <Check size={14} color="var(--accent-mint)" /> : <Copy size={14} />}
                </button>
              </div>
            </div>
            <textarea
              id="script-cta-edit"
              className={`writing-textarea ${language === "Hindi" || language === "Hinglish" ? "text-hindi" : ""}`}
              value={script.cta}
              placeholder="Close with one natural next step…"
              onChange={(e) => setScript({ ...script, cta: e.target.value })}
            />
            {sectionError?.part === "cta" && (
              <p role="alert" style={{ fontSize: 12.5, color: "var(--accent-red)", margin: 0 }}>{sectionError.message}</p>
            )}
          </div>
        </div>
      ) : (
        <section className="draft-guide"><BookOpen size={18} aria-hidden />
          <span>{mode === "outline" ? "An outline gives you talking points for each section." : "A full script includes an opening, narration and a closing line."}</span>
        </section>
      )}

      {/* ── 5. Fullscreen Teleprompter Mode ────────────────────────── */}
      {showTeleprompter && script && (
        <div
          className="teleprompter-modal"
          role="dialog"
          aria-modal="true"
          aria-label="Script teleprompter"
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid rgba(255,255,255,0.1)", paddingBottom: 16 }}>
            <div>
              <span style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", color: "var(--accent-blue)", letterSpacing: "0.08em" }}>
                Rehearsal / Teleprompter Mode
              </span>
              <h2 style={{ fontSize: 18, fontWeight: 700, margin: "2px 0 0 0", color: "#fff" }}>
                {script.title || title || topic}
              </h2>
            </div>

            <button
              type="button"
              onClick={() => setShowTeleprompter(false)}
              className="icon-btn"
              style={{ color: "#fff" }}
              aria-label="Close teleprompter"
            >
              <X size={20} />
            </button>
          </div>

          <div className="teleprompter-content">
            <div style={{ fontSize: 24, lineHeight: 1.9, color: "#f8fafc" }}>
              <p style={{ color: "var(--accent-amber)", marginBottom: 30 }}>"{script.hook}"</p>
              <p style={{ marginBottom: 30 }}>{script.intro}</p>
              {script.sections?.map((s, idx) => (
                <div key={idx} style={{ marginBottom: 40 }}>
                  <div style={{ fontSize: 16, fontWeight: 800, color: "var(--accent)", textTransform: "uppercase", marginBottom: 8 }}>
                    Section {idx + 1}: {s.heading}
                  </div>
                  <p>{s.content}</p>
                </div>
              ))}
              <p style={{ color: "var(--accent-mint)", marginTop: 30 }}>"{script.cta}"</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
