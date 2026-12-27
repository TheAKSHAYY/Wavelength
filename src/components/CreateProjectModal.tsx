import StudioDialog from "./StudioDialog";
import { toneLabel } from "../lib/creator";
import { defaultLanguage as savedLanguage, LANGUAGE_OPTIONS } from "../lib/language";
import { useState, type FormEvent } from "react";
import { Clapperboard, FileText, Layers, Sparkles, X } from "lucide-react";
import type { Project, ProjectType } from "../types";
import { CANONICAL_LABELS, defaultStartStepForType, isPlaceholderTopic, type StartStep } from "../lib/project";

interface CreateProjectModalProps {
  open: boolean;
  onClose: () => void;
  /** When provided, updates this existing project's topic instead of creating a new one. */
  existingProject?: Project | null;
  initialTopic?: string;
  initialStep?: StartStep;
  initialType?: ProjectType;
  defaultLanguage?: "English" | "Hindi" | "Hinglish";
  defaultTone?: string;
  onConfirm: (payload: {
    topic: string;
    contentType: ProjectType;
    language: "English" | "Hindi" | "Hinglish";
    tone: string;
    startStep: StartStep;
  }) => void;
}

const FORMAT_OPTIONS: Array<{ type: ProjectType; label: string; desc: string; icon: typeof Clapperboard }> = [
  { type: "Short", label: "Short (9:16)", desc: "15–60s vertical blueprint & teleprompter", icon: Clapperboard },
  { type: "Full Video", label: "Full Video (16:9)", desc: "Long-form packaging & script", icon: FileText },
  { type: "Thumbnail", label: "Title & Thumbnail", desc: "Standalone 16:9 packaging pack", icon: Layers },
];

const START_STEPS: Array<{ id: StartStep; label: string }> = [
  { id: "research", label: CANONICAL_LABELS.research },
  { id: "packaging", label: CANONICAL_LABELS.packaging },
  { id: "shorts", label: CANONICAL_LABELS.shorts },
  { id: "script", label: CANONICAL_LABELS.script },
];

export default function CreateProjectModal({
  open,
  onClose,
  existingProject,
  initialTopic = "",
  initialType = "Short",
  initialStep,
  defaultLanguage,
  defaultTone = "Direct & Punchy",
  onConfirm,
}: CreateProjectModalProps) {
  const isTopicFixMode = Boolean(existingProject);

  const [topic, setTopic] = useState(
    existingProject && !isPlaceholderTopic(existingProject.topic) ? existingProject.topic : initialTopic
  );
  const [contentType, setContentType] = useState<ProjectType>(existingProject?.contentType || initialType);
  const [language, setLanguage] = useState<"English" | "Hindi" | "Hinglish">(
    existingProject?.language || defaultLanguage || savedLanguage()
  );
  const [tone, setTone] = useState(toneLabel(existingProject?.tone || defaultTone) || "Direct & Punchy");
  const [startStep, setStartStep] = useState<StartStep>(
    initialStep ?? defaultStartStepForType(existingProject?.contentType || initialType)
  );
  const [validationError, setValidationError] = useState("");

  const tool =
    initialStep && !existingProject
      ? {
          script: [
            "Write a script",
            "Enter your topic, then open the script editor to generate your outline and narration.",
            "Open script editor",
          ],
          packaging: [
            "Titles & thumbnails",
            "Enter your topic to start comparing titles and designing a cover.",
            "Open thumbnail studio",
          ],
          shorts: ["Plan a Short", "Enter your topic to start building a timed shot list.", "Open Shorts studio"],
          research: ["Find video ideas", "Enter a topic to explore audience questions.", "Open research"],
        }[initialStep]
      : undefined;
  if (!open) return null;

  const handleSelectType = (nextType: ProjectType) => {
    setContentType(nextType);
    setStartStep(defaultStartStepForType(nextType));
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = topic.trim();
    if (isPlaceholderTopic(cleaned)) {
      setValidationError(
        "Enter a real video topic (at least 3 characters, not a generic placeholder like 'New Video')."
      );
      return;
    }
    setValidationError("");
    onConfirm({ topic: cleaned, contentType, language, tone: tone.trim() || "Direct & Punchy", startStep });
    setTopic("");
    onClose();
  };

  return (
    <StudioDialog label={tool?.[0] ?? (isTopicFixMode ? "Edit topic" : "New video project")} onClose={onClose}>
      <div className="cmd-palette" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 580, padding: "24px 26px" }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            gap: 12,
            marginBottom: 18,
          }}
        >
          <div>
            <h2
              id="create-project-modal-title"
              style={{ fontSize: 19, fontWeight: 700, margin: "0 0 4px 0", color: "var(--text)" }}
            >
              {tool?.[0] ?? (isTopicFixMode ? "Set your video topic" : "New video project")}
            </h2>
            <p style={{ fontSize: 13, color: "var(--text-muted)", margin: 0, lineHeight: 1.5 }}>
              {tool
                ? tool[1]
                : isTopicFixMode
                  ? "This project still has a placeholder name. Enter the real topic before opening the studio so AI never generates on a dummy title."
                  : "Choose a format and where to start. Your work stays together in one project."}
            </p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close modal">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {/* Topic input */}
          <div>
            <label
              htmlFor="unified-project-topic"
              style={{
                display: "block",
                fontSize: 11.5,
                fontWeight: 700,
                color: "var(--text-secondary)",
                marginBottom: 6,
                textTransform: "uppercase",
                letterSpacing: "0.05em",
              }}
            >
              Video topic or working title
            </label>
            <input
              id="unified-project-topic"
              type="text"
              className="input"
              value={topic}
              onChange={(e) => {
                setTopic(e.target.value);
                if (validationError) setValidationError("");
              }}
              placeholder="e.g. How UPI makes money with zero transaction fees"
              autoFocus
              required
              style={{ height: 44, fontSize: 14 }}
            />
            {validationError && (
              <div role="alert" style={{ marginTop: 6, fontSize: 12.5, color: "var(--accent-red)", fontWeight: 500 }}>
                {validationError}
              </div>
            )}
          </div>

          {!tool && (
            <div>
              <span
                style={{
                  display: "block",
                  fontSize: 11.5,
                  fontWeight: 700,
                  color: "var(--text-secondary)",
                  marginBottom: 8,
                  textTransform: "uppercase",
                  letterSpacing: "0.05em",
                }}
              >
                Video Format
              </span>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 8 }}>
                {FORMAT_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const selected = contentType === opt.type;
                  return (
                    <button
                      key={opt.type}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => handleSelectType(opt.type)}
                      className={`btn ${selected ? "btn-select" : "btn-secondary"}`}
                      style={{
                        flexDirection: "column",
                        alignItems: "flex-start",
                        padding: "12px 12px",
                        gap: 4,
                        whiteSpace: "normal",
                        textAlign: "left",
                        height: "auto",
                      }}
                    >
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13 }}>
                        <Icon size={14} aria-hidden="true" />
                        {opt.label}
                      </span>
                      <span style={{ fontSize: 11, fontWeight: 400, opacity: 0.85, lineHeight: 1.35 }}>{opt.desc}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          {/* Language + Tone */}
          <div
            style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,210px),1fr))", gap: 12 }}
          >
            <div>
              <span
                style={{
                  display: "block",
                  fontSize: 11.5,
                  fontWeight: 700,
                  color: "var(--text-secondary)",
                  marginBottom: 6,
                  textTransform: "uppercase",
                  letterSpacing: "0.05em",
                }}
              >
                Language
              </span>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {LANGUAGE_OPTIONS.map(({ value: lang, label }) => (
                  <button
                    key={lang}
                    type="button"
                    aria-pressed={language === lang}
                    onClick={() => setLanguage(lang)}
                    className={`btn btn-sm ${language === lang ? "btn-select" : "btn-secondary"}`}
                    title={label}
                    style={{ flex: 1, paddingInline: 8 }}
                  >
                    {lang === "Hindi" ? "हिंदी" : lang}
                  </button>
                ))}
              </div>
              {language !== "English" && <small style={{color:"var(--text-muted)"}}>{language === "Hindi" ? "जैसे, फोन से अच्छी video कैसे बनाएं?" : "Jaise, phone se achhi video kaise banayein?"}</small>}
            </div>

            <div>
              <label
                htmlFor="unified-project-tone"
                style={{
                  display: "block",
                  fontSize: 11.5,
                  fontWeight: 700,
                  color: "var(--text-secondary)",
                  marginBottom: 6,
                  textTransform: "uppercase",
                  letterSpacing: "0.05em",
                }}
              >
                Tone
              </label>
              <input
                id="unified-project-tone"
                maxLength={120}
                type="text"
                className="input"
                value={tone}
                onChange={(e) => setTone(e.target.value)}
                placeholder="Direct & Punchy"
                style={{ height: 34, fontSize: 12.5, padding: "0 10px" }}
              />
            </div>
          </div>

          {!tool && (
            <div>
              <span
                style={{
                  display: "block",
                  fontSize: 11.5,
                  fontWeight: 700,
                  color: "var(--text-secondary)",
                  marginBottom: 6,
                  textTransform: "uppercase",
                  letterSpacing: "0.05em",
                }}
              >
                Open First In
              </span>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {START_STEPS.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    aria-pressed={startStep === st.id}
                    onClick={() => setStartStep(st.id)}
                    className={`btn btn-sm ${startStep === st.id ? "btn-select" : "btn-secondary"}`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            </div>
          )}
          <div
            style={{
              display: "flex",
              justifyContent: "flex-end",
              flexWrap: "wrap",
              gap: 10,
              paddingTop: 6,
              borderTop: "1px solid var(--border)",
            }}
          >
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" style={{ gap: 6 }}>
              <Sparkles size={14} aria-hidden="true" />
              {tool?.[2] ?? (isTopicFixMode ? "Save Topic & Open Studio" : "Create & Open Studio")}
            </button>
          </div>
        </form>
      </div>
    </StudioDialog>
  );
}
