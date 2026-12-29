import { useState, useMemo } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  FolderGit2,
  Plus,
  Search,
  Clapperboard,
  Layers,
  FileText,
  MoreVertical,
  Copy,
  Trash2,
  Download,
  ExternalLink,
  ArrowRight,
  CheckCircle2,
  Circle,
} from "lucide-react";
import "../styles/projects.css";
import { useStore } from "../lib/store";
import { projectPreferences } from "../lib/creator";
import CreateProjectModal from "../components/CreateProjectModal";
import { calculateProjectProgress, isPlaceholderTopic, pathForStartStep, type StartStep } from "../lib/project";
import type { Project, ProjectStatus, ProjectType } from "../types";

const PIPELINE_STAGES: Array<{ stage: ProjectStatus; label: string }> = [
  { stage: "Draft", label: "Draft" },
  { stage: "Researching", label: "Angles" },
  { stage: "Packaged", label: "Packaged" },
  { stage: "Writing", label: "Scripting" },
  { stage: "Ready to Record", label: "Ready" },
  { stage: "Published", label: "Published" },
];

export default function ProjectsPage() {
  const navigate = useNavigate();
  const { state, user, createProject, updateProject, duplicateProject, deleteProject, setCurrentProject } = useStore();

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedType, setSelectedType] = useState<string>("ALL");
  const [params, setParams] = useSearchParams();
  const selectedStatus = PIPELINE_STAGES.find(({ stage }) => stage === params.get("status"))?.stage ?? "ALL";
  const hasFilters = searchQuery !== "" || selectedType !== "ALL" || selectedStatus !== "ALL";
  const setSelectedStatus = (status: string) => {
    const next = new URLSearchParams(params);
    if (status === "ALL") next.delete("status");
    else next.set("status", status);
    setParams(next, { replace: true });
  };
  const clearFilters = () => {
    setSearchQuery("");
    setSelectedType("ALL");
    setSelectedStatus("ALL");
  };
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [topicFixProject, setTopicFixProject] = useState<Project | null>(null);
  const [actionMenuOpenId, setActionMenuOpenId] = useState<string | null>(null);

  const projects = useMemo(() => state.projects || [], [state.projects]);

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

  const filteredProjects = useMemo(() => {
    return projects.filter((p) => {
      const matchesSearch =
        p.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        p.topic.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesType = selectedType === "ALL" || p.contentType === selectedType;
      const matchesStatus = selectedStatus === "ALL" || p.status === selectedStatus;
      return matchesSearch && matchesType && matchesStatus;
    }).sort((a, b) => (Date.parse(b.updatedAt) || 0) - (Date.parse(a.updatedAt) || 0));
  }, [projects, searchQuery, selectedType, selectedStatus]);

  const handleOpenProject = (project: Project) => {
    setCurrentProject(project.id);
    if (isPlaceholderTopic(project.topic)) {
      setTopicFixProject(project);
      return;
    }
    if (project.contentType === "Short") {
      navigate("/shorts", { state: { projectId: project.id, topic: project.topic, title: project.title } });
    } else if (project.contentType === "Thumbnail") {
      navigate("/packaging", { state: { projectId: project.id, topic: project.topic, title: project.title } });
    } else {
      navigate("/script", { state: { projectId: project.id, topic: project.topic, title: project.title } });
    }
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

  const handleExportPack = (project: Project) => {
    const markdownPack = `# ${project.title} — Production Pack
Content Type: ${project.contentType}
Status: ${project.status}
Target Audience: ${projectPreferences(user, project).audience || "General"}
Language: ${project.language || "English"}

---

## 1. Title Strategy
${project.packaging?.recommendedTitle ? `Recommended: ${project.packaging.recommendedTitle}` : `Title: ${project.title}`}
${project.packaging?.whyRecommended ? `Rationale: ${project.packaging.whyRecommended}` : ""}

---

## 2. Thumbnail Visual Blueprint
${
  project.packaging?.visualBlueprint
    ? `
- Subject: ${project.packaging.visualBlueprint.subject}
- Visual Medium: ${project.packaging.visualBlueprint.visualMedium}
- Lighting: ${project.packaging.visualBlueprint.lightingScheme}
- Composition: ${project.packaging.visualBlueprint.composition}
- Engine Prompt: ${project.packaging.visualBlueprint.enginePrompt}
`
    : "No thumbnail generated yet."
}

---

## 3. Script & Production Blueprint
${
  project.longFormScript?.hook
    ? `
### Hook
${project.longFormScript.hook}

### Script Sections
${(project.longFormScript.sections || []).map((s) => `#### ${s.heading}\n${s.spokenVoiceover}`).join("\n\n")}
`
    : project.shorts?.[0]?.script?.fullVoiceover
      ? `
### Spoken Voiceover
${project.shorts[0].script.fullVoiceover}

### Scene-by-Scene Timeline
${(project.shorts[0].timeline || []).map((sc) => `Scene ${sc.sceneNumber} (${sc.timeRange}): [${sc.productionMethod}] ${sc.voiceover}`).join("\n")}
`
      : "No script generated yet."
}
`;

    const blob = new Blob([markdownPack], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const safeName = (project.title || "project").replace(/[^\p{L}\p{M}\p{N}]+/gu, "_").toLowerCase();
    a.download = `${safeName}_production_pack.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const getTypeIcon = (type: ProjectType) => {
    switch (type) {
      case "Short":
        return <Clapperboard size={15} color="var(--accent)" />;
      case "Thumbnail":
        return <Layers size={15} color="var(--accent-amber)" />;
      case "Full Video":
        return <FileText size={15} color="var(--accent-purple)" />;
    }
  };

  return (
    <div className="page-enter library-page">
      {/* Header */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          flexWrap: "wrap",
          gap: 16,
        }}
      >
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
            <FolderGit2 size={20} color="var(--accent)" />
            <h1 style={{ fontSize: 24, fontWeight: 700, margin: 0, color: "var(--text-primary)" }}>Creator Projects</h1>
          </div>
          <p style={{ margin: 0, fontSize: 13.5, color: "var(--text-secondary)" }}>
            Pick up where you left off with your videos, Shorts and thumbnails.
          </p>
        </div>

        <button type="button" onClick={() => setCreateModalOpen(true)} className="btn btn-primary" style={{ gap: 8 }}>
          <Plus size={16} aria-hidden="true" />
          New Project
        </button>
      </div>

      {projects.length > 0 && (
        <section className="library-overview" aria-labelledby="library-status">
          <h2 id="library-status">Project status</h2>
          <div className="library-stages">
            {PIPELINE_STAGES.map(({ stage, label }) => (
              <button
                key={stage}
                type="button"
                aria-pressed={selectedStatus === stage}
                onClick={() => setSelectedStatus(selectedStatus === stage ? "ALL" : stage)}
              >
                {label}
                <strong>{pipelineCounts[stage]}</strong>
                <span className="library-stage-track" aria-hidden="true">
                  <span style={{ width: (pipelineCounts[stage] / projects.length) * 100 + "%" }} />
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {projects.length > 0 && (
        <div className="library-results-heading">
          <h2>{hasFilters ? "Matching projects" : "Recent projects"} ({filteredProjects.length})</h2>
          {hasFilters && filteredProjects.length > 0 && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={clearFilters}>Clear filters</button>
          )}
        </div>
      )}

      {/* Filters & Search Toolbar */}
      <div className="library-filters">
        <div className="library-search">
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            aria-label="Search projects by title or topic"
            placeholder="Search by title or topic"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        {/* Content Type Filter */}
        <div className="library-types" role="group" aria-label="Project type">
          {["ALL", "Short", "Thumbnail", "Full Video"].map((type) => (
            <button
              key={type}
              type="button"
              onClick={() => setSelectedType(type)}
              aria-pressed={selectedType === type}
              className={`btn btn-sm ${selectedType === type ? "btn-select" : "btn-secondary"}`}
            >
              {type === "ALL" ? "All" : type}
            </button>
          ))}
        </div>

        {/* Status Filter */}
        <select aria-label="Project status" value={selectedStatus} onChange={(e) => setSelectedStatus(e.target.value)}>
          <option value="ALL">All Statuses</option>
          {PIPELINE_STAGES.map(({ stage: status }) => (
            <option key={status}>{status}</option>
          ))}
        </select>
      </div>

      {/* Projects Grid */}
      {filteredProjects.length === 0 ? (
        <div
          style={{
            background: "var(--surface-2)",
            border: "1px dashed var(--border-subtle, rgba(255,255,255,0.15))",
            borderRadius: "var(--radius-xl)",
            padding: "48px 24px",
            textAlign: "center",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 14,
          }}
        >
          <div
            style={{
              width: 52,
              height: 52,
              borderRadius: "50%",
              background: "var(--accent-primary-dim)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "var(--accent)",
            }}
          >
            <FolderGit2 size={26} />
          </div>
          <div>
            <h2 style={{ fontSize: 16, fontWeight: 700, margin: "0 0 4px 0", color: "var(--text-primary)" }}>
              {hasFilters ? "No matching projects found" : "Your next video starts here."}
            </h2>
            <p style={{ fontSize: 13, color: "var(--text-secondary)", margin: 0, maxWidth: 420 }}>
              {hasFilters
                ? "Try clearing filters or search for another keyword."
                : "Start a Short, plan a full video or design a thumbnail."}
            </p>
          </div>
          <button
            type="button"
            onClick={hasFilters ? clearFilters : () => setCreateModalOpen(true)}
            className="btn btn-primary"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              padding: "8px 18px",
              fontSize: 13,
              fontWeight: 600,
              borderRadius: "var(--radius-md)",
            }}
          >
            {!hasFilters && <Plus size={15} aria-hidden="true" />}
            {hasFilters ? "Clear filters" : "Create your first project"}
          </button>
        </div>
      ) : (
        <div className="library-grid">
          {filteredProjects.map((project) => {
            const progress = calculateProjectProgress(project);
            const expanded = actionMenuOpenId === project.id;
            const open = () => handleOpenProject(project);
            return (
              <article key={project.id} className="card library-project" data-format={project.contentType}>
                <header>
                  <div className="library-labels">
                    <span>
                      {getTypeIcon(project.contentType)} {project.contentType}
                    </span>
                    <span data-status={project.status}>{project.status}</span>
                  </div>
                  <div
                    className="library-actions"
                    onBlur={(event) => {
                      if (!event.currentTarget.contains(event.relatedTarget)) setActionMenuOpenId(null);
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "Escape" && expanded) {
                        setActionMenuOpenId(null);
                        event.currentTarget.querySelector("button")?.focus();
                      }
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => setActionMenuOpenId(expanded ? null : project.id)}
                      aria-label={`Actions for ${project.title}`}
                      aria-expanded={expanded}
                      className="icon-btn"
                    >
                      <MoreVertical size={18} />
                    </button>
                    {expanded && (
                      <div className="library-actions-list" onClick={() => setActionMenuOpenId(null)}>
                        <button type="button" onClick={open}>
                          <ExternalLink size={15} /> Open Workspace
                        </button>
                        <button type="button" onClick={() => duplicateProject(project.id)}>
                          <Copy size={15} /> Duplicate Project
                        </button>
                        <button type="button" onClick={() => handleExportPack(project)}>
                          <Download size={15} /> Export Production Pack
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (confirm(`Delete project "${project.title}"?`)) deleteProject(project.id);
                          }}
                        >
                          <Trash2 size={15} /> Delete Project
                        </button>
                      </div>
                    )}
                  </div>
                </header>
                <div className="library-body">
                  <div>
                    <h2>
                      <button type="button" title={project.title} onClick={open}>
                        {project.title}
                      </button>
                    </h2>
                  </div>
                  <div className="library-progress">
                    <div className="library-summary" title={progress.summary}>
                      <span>
                        {progress.completed} of {progress.total} milestones
                      </span>
                      <strong>{progress.percent}%</strong>
                    </div>
                    <div className="library-progress-track" aria-hidden="true">
                      {progress.steps.map((step) => (
                        <span key={step.id} data-done={step.done} />
                      ))}
                    </div>
                  </div>
                  <details className="library-steps">
                    <summary>Steps</summary>
                    {project.topic && project.topic !== project.title && <p>{project.topic}</p>}
                    <ul>
                      {progress.steps.map((step) => (
                        <li key={step.id} data-done={step.done}>
                          {step.done ? <CheckCircle2 size={14} aria-hidden /> : <Circle size={14} aria-hidden />}
                          <span className="sr-only">{step.done ? "Done" : "Pending"}</span>
                          {step.label}
                        </li>
                      ))}
                    </ul>
                  <div className="library-quick-links" role="group" aria-label={`Jump to step for ${project.title}`}>
                    {(
                      [
                        ["research", "Ideas"],
                        ["packaging", "Titles & cover"],
                        ["script", "Script"],
                        ["shorts", "Shorts"],
                      ] as const
                    ).map(([step, label]) => (
                      <button
                        key={step}
                        type="button"
                        onClick={() => {
                          setCurrentProject(project.id);
                          if (isPlaceholderTopic(project.topic)) {
                            setTopicFixProject(project);
                            return;
                          }
                          navigate(pathForStartStep(step), {
                            state: { projectId: project.id, topic: project.topic, title: project.title },
                          });
                        }}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  </details>
                  <button type="button" className="btn library-continue" aria-label="Resume project" onClick={open}>
                    Resume <ArrowRight size={16} />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Unified New / Fix-Topic Project Modal */}
      <CreateProjectModal
        open={createModalOpen || Boolean(topicFixProject)}
        existingProject={topicFixProject}
        onClose={() => {
          setCreateModalOpen(false);
          setTopicFixProject(null);
        }}
        defaultTone={user?.tone || "Direct & Punchy"}
        onConfirm={handleConfirmProjectModal}
      />
    </div>
  );
}
