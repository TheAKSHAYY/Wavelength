import { useNavigate } from "react-router-dom";
import {
  Compass,
  Layers,
  FileText,
  Clapperboard,
  CheckCircle2,
  ArrowRight,
  FolderGit2,
} from "lucide-react";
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
  const { activeProject: storeProject } = useStore();
  const project = projectOverride || storeProject;

  if (!project) return null;

  const isShort = project.contentType === "Short";
  const progress = calculateProjectProgress(project);

  const phases = [
    {
      id: "research" as WorkflowPhase,
      label: `1. ${CANONICAL_LABELS.research}`,
      icon: Compass,
      done: Boolean(project.research),
      path: "/research",
    },
    {
      id: "packaging" as WorkflowPhase,
      label: `2. ${CANONICAL_LABELS.packaging}`,
      icon: Layers,
      done: Boolean(
        project.packaging?.selectedTitle ||
          project.packaging?.recommendedTitle ||
          project.packaging?.visualBlueprint
      ),
      path: "/packaging",
    },
    {
      id: "script" as WorkflowPhase,
      label: isShort ? `3. ${CANONICAL_LABELS.shorts}` : `3. ${CANONICAL_LABELS.script}`,
      icon: isShort ? Clapperboard : FileText,
      done: Boolean((project.shorts?.length || 0) > 0 || project.longFormScript),
      path: isShort ? "/shorts" : "/script",
    },
    {
      id: "export" as WorkflowPhase,
      label: "4. Ready & Export",
      icon: CheckCircle2,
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

  return (
    <div className="workflow-bar">
      {/* Left: Active Project Info */}
      <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
        <button
          type="button"
          onClick={() => navigate("/projects")}
          className="icon-btn"
          style={{ width: 34, height: 34 }}
          title="All Projects"
          aria-label="Open all projects"
        >
          <FolderGit2 size={16} aria-hidden="true" />
        </button>

        <div style={{ minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <span
              style={{
                fontSize: 10.5,
                fontWeight: 800,
                fontFamily: "var(--font-mono)",
                padding: "2px 8px",
                borderRadius: 4,
                background: "var(--select-dim)",
                color: "var(--select-ink)",
                border: "1px solid var(--select-border)",
              }}
            >
              {isShort ? "9:16 SHORT" : project.contentType === "Thumbnail" ? "16:9 PACKAGE" : "16:9 VIDEO"}
            </span>

            <span
              style={{ fontSize: 11, color: "var(--text-muted)", fontFamily: "var(--font-mono)" }}
              title={progress.summary}
            >
              <strong style={{ color: "var(--text-primary)" }}>{progress.percent}%</strong> · {progress.completed}/{progress.total} milestones
            </span>
          </div>

          <div
            style={{
              fontSize: 14,
              fontWeight: 700,
              color: "var(--text)",
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
              maxWidth: "clamp(200px, 30vw, 420px)",
              marginTop: 2,
            }}
            title={project.title}
          >
            "{project.title}"
          </div>
        </div>
      </div>

      {/* Middle: Interactive Phase Stepper */}
      <div className="workflow-stepper">
        {phases.map((phase, idx) => {
          const Icon = phase.icon;
          const isActive = phase.id === currentPhase;
          const isDone = phase.done;

          return (
            <div key={phase.id} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              <button
                type="button"
                aria-current={isActive ? "step" : undefined}
                onClick={() => handleNavigateStep(phase.path)}
                className={`workflow-step-pill ${isActive ? "active" : isDone ? "done" : ""}`}
              >
                <Icon size={14} aria-hidden="true" />
                <span>{phase.label}</span>
                {isDone && !isActive && <CheckCircle2 size={12} color="var(--accent-mint)" aria-hidden="true" />}
              </button>

              {idx < phases.length - 1 && <span className="workflow-divider" aria-hidden="true">→</span>}
            </div>
          );
        })}
      </div>

      {/* Right: Quick Next Phase Action */}
      {onNextPhase && (
        <button
          type="button"
          onClick={onNextPhase}
          className="btn btn-secondary btn-sm"
          style={{ gap: 6, marginLeft: "auto" }}
        >
          <span>{nextPhaseLabel || "Next Step"}</span>
          <ArrowRight size={13} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
