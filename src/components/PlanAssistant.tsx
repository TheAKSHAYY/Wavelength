import { useEffect, useRef, useState } from "react";
import { Sparkles } from "lucide-react";
import { api, ApiError } from "../lib/client";
import { type Choice, type Stage, planRequest, parseChoices, planError } from "../lib/videoPlan";
import type { Project } from "../types";

type Props = {
  project: Project;
  stage: Exclude<Stage, "produce">;
  action: string;
  disabled: boolean;
  onPick: (choice: Choice) => void;
};

export default function PlanAssistant({ project, stage, action, disabled, onPick }: Props) {
  const request = useRef<AbortController | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(true);
  const [dismissed, setDismissed] = useState<string[]>([]);
  const [choices, setChoices] = useState<Choice[]>([]);
  useEffect(() => () => request.current?.abort(), []);

  function stop() {
    request.current?.abort();
    request.current = null;
    setPending(false);
  }

  async function run() {
    if (request.current || disabled) return;
    const controller = new AbortController();
    request.current = controller;
    setPending(true);
    setError("");
    try {
      const result = await api.post<{ text: string }>(
        "/api/generate",
        planRequest(project, stage, dismissed),
        controller.signal
      );
      if (controller.signal.aborted) return;
      setChoices(parseChoices(stage, result.text, project.packaging?.selectedTitle || project.title));
    } catch (e) {
      if (controller.signal.aborted) return;
      setError(planError(e));
      setRetry(!(e instanceof ApiError) || (e.retryable !== false && e.status !== 401));
    } finally {
      if (request.current === controller) {
        request.current = null;
        setPending(false);
      }
    }
  }

  return (
    <div className="plan-assistant">
      <div className="plan-row">
        {pending ? (
          <>
            <span role="status">
              <Sparkles size={15} /> {action}…
            </span>
            <button className="btn btn-secondary btn-sm" onClick={stop}>
              Stop
            </button>
          </>
        ) : (
          <button className="btn btn-secondary" onClick={run} disabled={disabled || (!!error && !retry)}>
            <Sparkles size={16} />{" "}
            {error && retry ? "Retry" : choices.length || dismissed.length ? "Regenerate" : action}
          </button>
        )}
        {!pending && !error && (
          <small>
            {disabled
              ? "Enter a topic first."
              : dismissed.length
                ? "Regenerate to try a different direction."
                : "Choose a suggestion or write your own."}
          </small>
        )}
        {error && <span role="alert">{error}</span>}
      </div>
      {choices.map((item, index) => (
        <article key={index}>
          <strong>{item.text}</strong>
          {item.detail && <p>{item.detail}</p>}
          <button className="btn btn-primary btn-sm" disabled={pending} onClick={() => onPick(item)}>
            {stage === "package"
              ? "Use title & cover text"
              : stage === "write"
                ? "Use script"
                : stage === "publish"
                  ? "Use description"
                  : "Use angle & takeaway"}
          </button>
          {(stage === "discover" || stage === "package") && (
            <button
              className="btn btn-ghost btn-sm"
              disabled={pending}
              onClick={() => {
                setDismissed((previous) => [...previous, item.text].slice(-4));
                setChoices((previous) => previous.filter((option) => option !== item));
              }}
            >
              Avoid this on retry
            </button>
          )}
        </article>
      ))}
    </div>
  );
}
