import "../styles/dashboard.css";
import "../styles/prints.css";
import "../styles/studio-home.css";
import Sunset from "../components/Sunset";
import StudioPrint from "../components/StudioPrint";
import { useState, useMemo, useRef } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Bookmark,
  CheckCircle2,
  Circle,
  PenLine,
  FolderGit2,
  X,
  Play,
  Sparkles,
  Plus,
} from "lucide-react";
import { useStore } from "../lib/store";

import CreateProjectModal from "../components/CreateProjectModal";
import {
  calculateProjectProgress,
  isPlaceholderTopic,
  nextRouteForProject,
  pathForStartStep,
  type StartStep,
} from "../lib/project";
import { defaultLanguage, LANGUAGE_OPTIONS, type OutputLanguage } from "../lib/language";
import type { Project, ProjectStatus, ProjectType } from "../types";

const GOAL_ACTIONS: Array<{
  id: "script" | "angle" | "package" | "short";
  goal: string;
  desc: string;
  action: "research" | ProjectType;
}> = [
  {
    id: "angle",
    goal: "Find video ideas",
    desc: "Viewer questions & angles",
    action: "research",
  },
  {
    id: "package",
    goal: "Titles & thumbnails",
    desc: "Title options & cover editor",
    action: "Thumbnail",
  },
  {
    id: "script",
    goal: "Write a script",
    desc: "Outline, hook & voiceover",
    action: "Full Video",
  },
  {
    id: "short",
    goal: "Plan a Short",
    desc: "Shot list & timed narration",
    action: "Short",
  },
];

const PIPELINE_STAGES: Array<{ stage: ProjectStatus; label: string }> = [
  { stage: "Draft", label: "Draft" },
  { stage: "Researching", label: "Angles" },
  { stage: "Packaged", label: "Packaged" },
  { stage: "Writing", label: "Scripting" },
  { stage: "Ready to Record", label: "Ready" },
  { stage: "Published", label: "Published" },
];

const starters = [
  { cover: "food", English: "What ₹100 buys at a street market", Hindi: "सौ रुपये में बाज़ार में क्या खा सकते हैं?", Hinglish: "₹100 mein street food challenge" },
  { cover: "tech", English: "Are budget headphones worth it?", Hindi: "क्या सस्ते हेडफोन खरीदने चाहिए?", Hinglish: "Budget headphones lena sahi hai?" },
  { cover: "travel", English: "A weekend away on a student budget", Hindi: "कम बजट में दो दिन की ट्रिप", Hinglish: "Student budget mein weekend trip" },
] as const;

export default function DashboardPage() {
  const navigate = useNavigate();
  const { user, state, createProject, updateProject, setCurrentProject } = useStore();
  const [quickType, setQuickType] = useState<ProjectType>();
  const [idea, setIdea] = useState("");
  const [destination, setDestination] = useState<StartStep>("packaging");
  const topicInput = useRef<HTMLInputElement>(null);
  const [language, setLanguage] = useState<OutputLanguage>(defaultLanguage);
  const example = language === "Hindi" ? "फोन से सिनेमैटिक वीडियो कैसे बनाएं"
    : language === "Hinglish" ? "Phone se cinematic video kaise banaye"
    : "How to film a cinematic video on your phone";
  const firstName = user?.name?.trim().split(/\s+/)[0];
  const [modalOpen, setModalOpen] = useState(false);
  const [topicFixProject, setTopicFixProject] = useState<Project | null>(null);

  const projects = useMemo(
    () => [...(state.projects || [])].sort((a, b) => (Date.parse(b.updatedAt) || 0) - (Date.parse(a.updatedAt) || 0)),
    [state.projects]
  );
  const savedIdeas = useMemo(() => state.savedIdeas || [], [state.savedIdeas]);
  const latestProject = useMemo(() => {
    const selected = state.currentProjectId ? projects.find((p) => p.id === state.currentProjectId) : undefined;
    if (selected && Date.parse(selected.updatedAt)) return selected;
    return Date.parse(projects[0]?.updatedAt) ? projects[0] : null;
  }, [projects, state.currentProjectId]);

  const pipelineCounts = useMemo(() => {
    const counts: Record<ProjectStatus, number> = {
      Draft: 0,
      Researching: 0,
      Writing: 0,
      Packaged: 0,
      "Ready to Record": 0,
      Published: 0,
    };
    projects.forEach((p) => {
      if (counts[p.status] !== undefined) counts[p.status]++;
    });
    return counts;
  }, [projects]);

  const handleStartVideo = (type: ProjectType, topicParam?: string, explicitStep?: StartStep) => {
    const raw = (topicParam ?? idea).trim();
    if (raw && !isPlaceholderTopic(raw)) {
      const created = createProject({
        title: raw,
        topic: raw,
        contentType: type,
        language,
      });
      setCurrentProject(created.id);
      const target = explicitStep
        ? pathForStartStep(explicitStep)
        : type === "Short"
          ? "/shorts"
          : type === "Thumbnail"
            ? "/packaging"
            : "/packaging";
      navigate(target, {
        state: { projectId: created.id, topic: created.topic, title: created.title },
      });
      return;
    }
    setQuickType(type);
    setTopicFixProject(null);
    setModalOpen(true);
  };

  const openProjectStep = (project: Project, step: StartStep) => {
    setCurrentProject(project.id);
    if (isPlaceholderTopic(project.topic)) {
      setTopicFixProject(project);
      setModalOpen(true);
      return;
    }
    navigate(pathForStartStep(step), {
      state: { projectId: project.id, topic: project.topic, title: project.title },
    });
  };

  const handleContinueProject = (project: Project) => {
    setCurrentProject(project.id);
    if (isPlaceholderTopic(project.topic)) {
      setTopicFixProject(project);
      setModalOpen(true);
      return;
    }
    navigate(nextRouteForProject(project), {
      state: { projectId: project.id, topic: project.topic, title: project.title },
    });
  };

  const handleConfirmProjectModal = (payload: {
    topic: string;
    contentType: ProjectType;
    language: "English" | "Hindi" | "Hinglish";
    tone: string;
    startStep: StartStep;
  }) => {
    if (topicFixProject) {
      updateProject(topicFixProject.id, {
        title: payload.topic,
        topic: payload.topic,
        contentType: payload.contentType,
        language: payload.language,
        tone: payload.tone,
      });
      const id = topicFixProject.id;
      setTopicFixProject(null);
      navigate(pathForStartStep(payload.startStep), {
        state: { projectId: id, topic: payload.topic, title: payload.topic },
      });
      return;
    }

    const created = createProject({
      title: payload.topic,
      topic: payload.topic,
      contentType: payload.contentType,
      language: payload.language,
      tone: payload.tone,
    });
    setCurrentProject(created.id);
    navigate(pathForStartStep(payload.startStep), {
      state: { projectId: created.id, topic: created.topic, title: created.title },
    });
  };

  const progress = latestProject && calculateProjectProgress(latestProject);
  const nextRoute = latestProject && nextRouteForProject(latestProject);
  const recent = projects.filter(project => project.id !== latestProject?.id).slice(0, 4);

  function fillTopic(topic: string) {
    setIdea(topic);
    topicInput.current?.focus({ preventScroll: true });
    topicInput.current?.scrollIntoView({ block: "center" });
  }

  return (
    <div className="page-enter film-home studio-home">
      <header className="studio-sunset">
        <Sunset />
        <div className="film-kicker">{firstName && firstName.length < 26 ? `${firstName}’s studio` : "Creator studio"}</div>
        <h1>
          What are we <em>filming?</em>
        </h1>
        <form className="home-composer" onSubmit={e => {
          e.preventDefault();
          handleStartVideo(destination === "shorts" ? "Short" : "Full Video", idea, destination);
        }}>
          <div className="home-topic">
          <PenLine size={18} aria-hidden />
          <input ref={topicInput} required pattern=".*\S.*" aria-label="Video idea" maxLength={240} value={idea}
            placeholder={language === "Hindi" ? "आपका वीडियो आइडिया…" : language === "Hinglish" ? "Video idea likho…" : "Your video idea…"}
            onChange={e => setIdea(e.target.value)} />
          {idea ? <button type="button" aria-label="Clear idea" onClick={() => fillTopic("")}><X size={16}/></button>
            : <button type="button" aria-label="Try an example" title="Try an example" onClick={() => fillTopic(example)}>
              <Sparkles size={15} aria-hidden /> Example
            </button>}
          </div>
          <div className="home-options">
          <select aria-label="Start with" value={destination} onChange={e => setDestination(e.target.value as StartStep)}>
            <option value="packaging">Titles</option>
            <option value="script">Script</option>
            <option value="shorts">Short</option>
          </select>
          <select
            aria-label="Output language"
            value={language}
            onChange={(e) => setLanguage(e.target.value as OutputLanguage)}
          >
            {LANGUAGE_OPTIONS.map(({ value, label }) => (
              <option key={value} value={value}>
                {value === "Hindi" ? "हिंदी" : value === "Hinglish" ? "Hinglish" : label}
              </option>
            ))}
          </select>
          <button type="submit">
            Start
            <ArrowRight size={17}/>
          </button>
          </div>
        </form>
      </header>

      <section className="dashboard-workspace" data-new={!latestProject} aria-label="Studio workspace">
        {latestProject && progress && (
          <section aria-label="Active project" className="studio-hero-card film-current">
            <div className="dashboard-project-meta">
              <strong>Current project</strong>
              <span>
                {latestProject.contentType === "Short"
                  ? "9:16 Short"
                  : latestProject.contentType === "Thumbnail"
                    ? "16:9 Package"
                    : "16:9 Video"}
              </span>
              {projects.length > 1 && (
                <select
                  aria-label="Switch active project"
                  value={latestProject.id}
                  onChange={(e) => setCurrentProject(e.target.value)}
                  style={{
                    minHeight: 32,
                    maxWidth: 230,
                    fontSize: 12,
                    padding: "2px 24px 2px 10px",
                    borderRadius: 7,
                    background: "var(--surface-2)",
                    border: "1px solid var(--border)",
                    color: "var(--text-primary)",
                  }}
                >
                  {projects.slice(0, 12).map((proj) => (
                    <option key={proj.id} value={proj.id}>
                      {proj.title.length > 34 ? proj.title.slice(0, 34) + "…" : proj.title}
                    </option>
                  ))}
                </select>
              )}
              <time dateTime={latestProject.updatedAt}>
                Last edited{" "}
                {new Date(latestProject.updatedAt).toLocaleString(undefined, {
                  dateStyle: "medium",
                  timeStyle: "short",
                })}
              </time>
            </div>
            <h2 title={latestProject.title}>{latestProject.title}</h2>
            <div className="dashboard-progress">
              <div className="dashboard-heading" title={progress.summary}>
                <span>
                  {progress.completed}/{progress.total} steps
                </span>
                <strong>{progress.percent}%</strong>
              </div>
              <div className="project-track" aria-hidden="true">
                {progress.steps.map((step) => (
                  <div key={step.id} data-done={step.done}>
                    {Array.from({ length: 18 }, (_, i) => (
                      <i
                        key={i}
                        style={{
                          height:
                            12 + Math.round(30 * Math.abs(Math.sin((i + step.id.length) * 0.72) * Math.cos(i * 0.25))),
                        }}
                      />
                    ))}
                  </div>
                ))}
              </div>
            </div>
            <div className="dashboard-actions">
              <button type="button" onClick={() => handleContinueProject(latestProject)} className="btn btn-primary">
                <Play size={14} fill="currentColor" aria-hidden="true" />
                {isPlaceholderTopic(latestProject.topic)
                  ? "Set topic"
                  : nextRoute === "/script" ? "Resume script"
                    : nextRoute === "/shorts" ? "Resume Short" : "Resume titles & cover"}
              </button>
            </div>
            <details className="project-shortcuts">
              <summary>Project steps</summary>
              <div className="dashboard-milestones">
                {progress.steps.map((step) => {
                  const Icon = step.done ? CheckCircle2 : Circle;
                  return (
                    <span key={step.id} data-done={step.done}>
                      <Icon size={14} aria-hidden="true" />
                      <span className="sr-only">{step.done ? "Completed: " : "Pending: "}</span>
                      {step.label}
                    </span>
                  );
                })}
              </div>
              <div className="dashboard-quick-links" role="group" aria-label="Jump to project step">
              <button type="button" onClick={() => navigate("/projects")}>All projects ({projects.length})</button>
              <button type="button" onClick={() => { setCurrentProject(latestProject.id); navigate("/workflow"); }}>8-step plan</button>
              <button type="button" onClick={() => openProjectStep(latestProject, "research")}>Ideas</button>
              <button type="button" onClick={() => openProjectStep(latestProject, "packaging")}>Titles &amp; thumbnails</button>
              <button type="button" onClick={() => openProjectStep(latestProject, "script")}>Script</button>
              <button type="button" onClick={() => openProjectStep(latestProject, "shorts")}>Shorts</button>
              </div>
            </details>
          </section>
        )}
        <section aria-label="Create" className="dashboard-tools">
          <div className="tool-heading">
            <h2>{idea.trim() ? "Create with this topic" : "Studio tools"}</h2>
            {!idea.trim() && (
              <button className="guided-link" type="button" onClick={() => navigate("/workflow")}>
                Guided video plan <ArrowRight size={16} aria-hidden />
              </button>
            )}
          </div>
          <div className="print-shelf">
            {GOAL_ACTIONS.map(({ id, action, goal, desc }) => (
              <button
                key={id}
                type="button"
                className={`print-tool print-${id}`}
                onClick={() => {
                  const trimmed = idea.trim();
                  if (action === "research") {
                    navigate("/research", { state: { topic: trimmed } });
                    return;
                  }
                  const step: StartStep = action === "Full Video" ? "script" : action === "Short" ? "shorts" : "packaging";
                  handleStartVideo(action, trimmed, step);
                }}
              >
                <StudioPrint kind={id} />
                <span className="print-caption">
                  <strong>{goal}</strong>
                  <small>{desc}</small>
                </span>
                <ArrowRight className="print-arrow" size={18} aria-hidden="true" />
              </button>
            ))}
          </div>
        </section>
      </section>
      {!latestProject && !savedIdeas.length && !idea.trim() && (
        <section className="home-starters">
          <h2>Need an idea?</h2>
          <div>
            {starters.map(item => (
              <button key={item.cover} type="button" onClick={() => fillTopic(item[language])}>
                <img src={`/covers/${item.cover}.webp`} alt="" loading="lazy" />
                {item[language]}
                <ArrowRight size={16} aria-hidden />
              </button>
            ))}
          </div>
        </section>
      )}
      {projects.length > 0 && (
        <section className="card dashboard-panel home-status">
          <div className="dashboard-heading">
            <h2>
              <FolderGit2 size={19} aria-hidden="true" />
              Project status
            </h2>
            <button type="button" onClick={() => navigate("/projects")} className="btn btn-ghost btn-sm">
              Manage ({projects.length}) <ArrowRight size={15} aria-hidden="true" />
            </button>
          </div>
          <div className="dashboard-stages">
            {PIPELINE_STAGES.map(({ stage, label }) => (
              <button
                key={stage}
                type="button"
                onClick={() => navigate("/projects?status=" + encodeURIComponent(stage))}
                data-active={pipelineCounts[stage] > 0}
              >
                <span>{label}</span>
                <strong>{pipelineCounts[stage]}</strong>
                <span className="dashboard-track" aria-hidden="true">
                  <span
                    style={{ width: projects.length ? (pipelineCounts[stage] / projects.length) * 100 + "%" : 0 }}
                  />
                </span>
              </button>
            ))}
          </div>
        </section>
      )}
      {recent.length > 0 && (
        <section className="card dashboard-panel">
          <h2>Recent projects</h2>
          <div className="dashboard-recent">
            {recent.map((proj) => {
              const p = calculateProjectProgress(proj);
              return (
                <button type="button" key={proj.id} onClick={() => handleContinueProject(proj)}>
                  <span>
                    <strong title={proj.title}>{proj.title}</strong>
                    <small>
                      {proj.contentType} · {p.percent}% ({p.completed}/{p.total}) · {proj.status}
                    </small>
                  </span>
                  <span>
                    {isPlaceholderTopic(proj.topic) ? "Set topic" : "Open"} <ArrowRight size={15} aria-hidden="true" />
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}
      {savedIdeas.length > 0 && (
        <section className="dashboard-panel">
          <h2>
            <Bookmark size={19} aria-hidden="true" /> Saved ideas ({savedIdeas.length})
          </h2>
          <div className="dashboard-ideas">
            {savedIdeas.slice(0, 4).map((idea) => (
              <article key={idea.id} className="card">
                <h3>
                  <Sparkles size={16} aria-hidden="true" /> {idea.title}
                </h3>
                <div className="dashboard-actions">
                  <button
                    type="button"
                    onClick={() => handleStartVideo("Short", idea.title)}
                    className="btn btn-secondary btn-sm"
                  >
                    <Plus size={14} aria-hidden="true" /> Short
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStartVideo("Full Video", idea.title)}
                    className="btn btn-secondary btn-sm"
                  >
                    <Plus size={14} aria-hidden="true" /> Video
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}
      <CreateProjectModal
        key={JSON.stringify([modalOpen, topicFixProject?.id, quickType])}
        initialStep={
          !topicFixProject && quickType
            ? quickType === "Full Video"
              ? "script"
              : quickType === "Short"
                ? "shorts"
                : "packaging"
            : undefined
        }
        open={modalOpen}
        existingProject={topicFixProject}
        initialTopic={topicFixProject ? "" : idea.trim()}
        initialType={quickType ?? "Short"}
        defaultTone={user?.tone || "Direct & Punchy"}
        onClose={() => {
          setModalOpen(false);
          setQuickType(undefined);
          setTopicFixProject(null);
        }}
        onConfirm={handleConfirmProjectModal}
      />
    </div>
  );
}
