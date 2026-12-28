import { useLocation, useNavigate } from "react-router-dom";
import { useState } from "react";
import { Compass, Layers, FileText, Clapperboard, CheckCircle2, ArrowRight, FolderGit2 } from "lucide-react";
import { useStore } from "../lib/store";
import { calculateProjectProgress, CANONICAL_LABELS } from "../lib/project";
import type { Project } from "../types";

export type WorkflowPhase = "research" | "packaging" | "script" | "export";

interface ProjectWorkflowBarProps {
  currentPhase: WorkflowPhase;
  projectOverride?: Project | null;
  onNextPhase?: () => void;
  nextPhaseLabel?: string;
}

export default function ProjectWorkflowBar({
  currentPhase,
  projectOverride,
  onNextPhase,
  nextPhaseLabel,
}: ProjectWorkflowBarProps) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [expanded, setExpanded] = useState(false);
  const { activeProject: storeProject } = useStore();
  const project = projectOverride || storeProject;

  if (!project) return null;

  const shortProject = project.contentType === "Short";
  const isShort = currentPhase === "script" ? pathname === "/shorts" : shortProject;
  const progress = calculateProjectProgress(project);

  const phases = [
    {
      id: "research" as WorkflowPhase,
      label: `1. ${CANONICAL_LABELS.research}`,
      icon: Compass,
      compact: "Ideas",
      done: Boolean(project.research),
      path: "/research",
    },
    {
      id: "packaging" as WorkflowPhase,
      label: `2. ${CANONICAL_LABELS.packaging}`,
      icon: Layers,
      compact: "Cover",
      done: Boolean(
        project.packaging?.selectedTitle || project.packaging?.recommendedTitle || project.packaging?.visualBlueprint
      ),
      path: "/packaging",
    },
    {
      id: "script" as WorkflowPhase,
      label: isShort ? `3. ${CANONICAL_LABELS.shorts}` : `3. ${CANONICAL_LABELS.script}`,
      compact: isShort ? "Short" : "Script",
      icon: isShort ? Clapperboard : FileText,
      done: isShort ? Boolean(project.shorts?.length) : Boolean(project.longFormScript),
      path: isShort ? "/shorts" : "/script",
    },
    {
      id: "export" as WorkflowPhase,
      label: "4. Ready & Export",
      icon: CheckCircle2,
      compact: "Export",
      done: project.status === "Ready to Record" || project.status === "Published",
      path: "/projects",
    },
  ];

  const handleNavigateStep = (stepPath: string) => {
    navigate(stepPath, {
      state: {
        projectId: project.id,
        topic: project.topic,
        title: project.title,
      },
    });
  };

  const nextLabel = nextPhaseLabel?.replace(/\s*→\s*$/, "") || "Next step";

  return (
    <section className="workflow-bar" aria-label="Project workflow">
      <div className="workflow-layout">
        <div className="workflow-info">
          <button
            type="button"
            onClick={() => navigate("/projects")}
            className="icon-btn"
            aria-label="Open all projects"
            title="All projects"
          >
            <FolderGit2 size={18} aria-hidden="true" />
          </button>
          <div className="workflow-summary">
            <div className="workflow-meta">
              <span>{shortProject ? "9:16 Short" : project.contentType === "Thumbnail" ? "16:9 Cover" : "16:9 Video"}</span>
              <span title={progress.summary}>
                {progress.completed}/{progress.total} steps · {progress.percent}%
              </span>
            </div>
            <div className="workflow-title" dir="auto" title={project.title}>
              {project.title}
            </div>
          </div>
        </div>

        <button type="button" className="workflow-toggle" aria-expanded={expanded}
          onClick={() => setExpanded(value => !value)}>
          Project steps <span aria-hidden="true">{expanded ? "−" : "+"}</span>
        </button>
        {expanded && <nav className="workflow-stepper" aria-label="Project steps">
          {phases.map((phase) => {
            const active = phase.id === currentPhase;
            const Icon = phase.done && !active ? CheckCircle2 : phase.icon;
            return (
              <button
                key={phase.id}
                type="button"
                aria-current={active ? "step" : undefined}
                aria-label={phase.label + (phase.done ? ", complete" : "")}
                title={phase.label}
                onClick={() => handleNavigateStep(phase.path)}
                className={`workflow-step-pill ${active ? "active" : phase.done ? "done" : ""}`}
              >
                <Icon size={16} aria-hidden="true" />
                <span className="workflow-full">{phase.label}</span>
                <span className="workflow-short">{phase.compact}</span>
              </button>
            );
          })}
        </nav>}
        {expanded && onNextPhase && (
          <button type="button" onClick={onNextPhase} className="btn btn-secondary workflow-next">
            <span>{nextLabel}</span>
            <ArrowRight size={16} aria-hidden="true" />
          </button>
        )}
      </div>
    </section>
  );
}
