/**
 * Safe structured diagnostics for AI pipeline stages.
 * Emits ONLY task, stage, durationMs, category, and optional HTTP status.
 * Never logs credentials, prompts, titles, account identifiers, or drafts.
 */

export type AIStage =
  | "request_start"
  | "research"
  | "provider_attempt"
  | "retry"
  | "parse"
  | "repair"
  | "complete"
  | "aborted"
  | "failed";

export interface AIDiagnosticEvent {
  task: string;
  stage: AIStage;
  durationMs: number;
  category?: string;
  httpStatus?: number;
  provider?: string;
}

export function logAIStage(event: AIDiagnosticEvent): void {
  if (process.env.NODE_ENV === "test") return;
  const payload: Record<string, string | number> = {
    event: "ai_stage",
    task: event.task,
    stage: event.stage,
    durationMs: Math.max(0, Math.round(event.durationMs)),
  };
  if (event.category) payload.category = event.category;
  if (event.provider) payload.provider = event.provider;
  if (typeof event.httpStatus === "number") payload.httpStatus = event.httpStatus;
  if (event.stage === "failed") {
    console.warn(JSON.stringify(payload));
  } else {
    console.info(JSON.stringify(payload));
  }
}

export function classifyParseFailure(err: unknown): "INCOMPLETE_RESPONSE" | "MALFORMED_OUTPUT" {
  const msg = err instanceof Error ? err.message.toLowerCase() : "";
  if (msg.includes("incomplete") || msg.includes("no usable") || msg.includes("did not return") || msg.includes("empty")) {
    return "INCOMPLETE_RESPONSE";
  }
  return "MALFORMED_OUTPUT";
}
