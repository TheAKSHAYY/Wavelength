import "../styles/dashboard.css";
import Sunset from "../components/Sunset";
import { useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Bookmark,
  CheckCircle2,
  Circle,
  Clapperboard,
  Compass,
  FileText,
  FolderGit2,
  Layers,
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
import type { Project, ProjectStatus, ProjectType } from "../types";

const GOAL_ACTIONS: Array<{
  id: string;
  goal: string;
  desc: string;
  icon: typeof Compass;
  action: "research" | ProjectType;
}> = [
  {
    id: "script",
    goal: "Write a script",
    desc: "Turn a topic into an outline and voiceover",
    icon: FileText,
    action: "Full Video",
  },
  {
    id: "angle",
    goal: "Find video ideas",
    desc: "Find questions your viewers ask",
    icon: Compass,
    action: "research",
  },
  {
    id: "package",
    goal: "Titles & thumbnails",
    desc: "Compare titles and design a cover",
    icon: Layers,
    action: "Thumbnail",
  },
  {
    id: "short",
    goal: "Plan a Short",
    desc: "Get a timed shot list and narration",
    icon: Clapperboard,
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

export default function DashboardPage() {
  const navigate = useNavigate();
  const { user, state, createProject, updateProject, setCurrentProject } = useStore();
  const [quickType, setQuickType] = useState<ProjectType>();
  const [modalOpen, setModalOpen] = useState(false);
  const [topicFixProject, setTopicFixProject] = useState<Project | null>(null);

  const projects = useMemo(
    () => [...(state.projects || [])].sort((a, b) => (Date.parse(b.updatedAt) || 0) - (Date.parse(a.updatedAt) || 0)),
    [state.projects]
  );
  const savedIdeas = useMemo(() => state.savedIdeas || [], [state.savedIdeas]);
  const latestProject = useMemo(() => (Date.parse(projects[0]?.updatedAt) ? projects[0] : null), [projects]);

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

  const handleStartVideo = (type: ProjectType, topicParam?: string) => {
    const raw = (topicParam || "").trim();
    if (raw && !isPlaceholderTopic(raw)) {
      const created = createProject({
        title: raw,
        topic: raw,
        contentType: type,
      });
      setCurrentProject(created.id);
      navigate(type === "Short" ? "/shorts" : "/packaging", {
        state: { projectId: created.id, topic: created.topic, title: created.title },
      });
      return;
    }
    setQuickType(type);

    setTopicFixProject(null);
    setModalOpen(true);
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

  return (
    <div className="page-enter film-home">
      <header className="studio-sunset">
        <Sunset />
        <div className="film-kicker">{user?.niche || "Creator studio"}</div>
        <h1>
          {projects.length ? (
            <>
              Your <em>workspace</em>
            </>
          ) : (
            <>
              What will you <em>create?</em>
            </>
          )}
        </h1>
        <p>
          {latestProject
            ? "Continue your last edit or start a new project."
            : "Choose a tool below. If you need a topic, start with Find video ideas."}
        </p>
      </header>

      <section className="dashboard-workspace" data-new={!latestProject} aria-label="Studio workspace">
        {latestProject && progress && (
          <section aria-label="Active project" className="studio-hero-card film-current">
            <div className="dashboard-project-meta">
              <span>
                {latestProject.contentType === "Short"
                  ? "9:16 Short"
                  : latestProject.contentType === "Thumbnail"
                    ? "16:9 Package"
                    : "16:9 Video"}
              </span>
              <time dateTime={latestProject.updatedAt}>
                Last edited{" "}
                {new Date(latestProject.updatedAt).toLocaleString(undefined, {
                  dateStyle: "medium",
                  timeStyle: "short",
                })}
              </time>
            </div>
            <h2>{latestProject.title}</h2>
            <div className="dashboard-progress">
              <div className="dashboard-heading" title={progress.summary}>
                <span>
                  {progress.completed} of {progress.total} steps complete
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
            </div>
            <div className="dashboard-actions">
              <button type="button" onClick={() => handleContinueProject(latestProject)} className="btn btn-primary">
                <Play size={14} fill="currentColor" aria-hidden="true" />
                {isPlaceholderTopic(latestProject.topic)
                  ? "Set topic"
                  : nextRoute === "/script"
                    ? "Continue script"
                    : nextRoute === "/shorts"
                      ? "Continue Short"
                      : "Continue title & thumbnail"}
              </button>
              <button type="button" onClick={() => navigate("/projects")} className="btn btn-ghost">
                All projects ({projects.length})
              </button>
            </div>
          </section>
        )}
        <section aria-label="Create" className="dashboard-tools">
          {latestProject && <h2>Start something new</h2>}
          <div className="dashboard-tool-grid">
            {GOAL_ACTIONS.map(({ id, action, icon: Icon, goal, desc }) => (
              <button
                key={id}
                type="button"
                className="studio-action"
                onClick={() => (action === "research" ? navigate("/research") : handleStartVideo(action))}
              >
                <Icon size={20} aria-hidden="true" />
                <span>
                  <strong>{goal}</strong>
                  <small>{desc}</small>
                </span>
                <ArrowRight size={16} aria-hidden="true" />
              </button>
            ))}
          </div>
        </section>
      </section>
      {projects.length > 0 && (
        <section className="card dashboard-panel">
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
      {projects.length > 0 && (
        <section className="card dashboard-panel">
          <h2>Recent projects</h2>
          <div className="dashboard-recent">
            {projects.slice(0, 4).map((proj) => {
              const p = calculateProjectProgress(proj);
              return (
                <button type="button" key={proj.id} onClick={() => handleContinueProject(proj)}>
                  <span>
                    <strong>{proj.title}</strong>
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
