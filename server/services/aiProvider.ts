import { config, type AIProviderName } from "../config.js";
import { isLocalhostOrigin } from "../security.js";
import { recordAITokens } from "./aiGuard.js";
import { logAIStage } from "./aiDiagnostics.js";

export interface AITokenUsage {
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
}

export interface AICompletionOptions {
  prompt: string;
  system?: string;
  temperature?: number;
  maxTokens?: number;
  useWebSearch?: boolean;
  jsonMode?: boolean;
  responseSchema?: Record<string, unknown>;
  /** Shared cancellation signal from client disconnect or parent pipeline. */
  signal?: AbortSignal;
  /** Absolute epoch ms deadline shared across research, generation, and retries. */
  deadline?: number;
  /** Safe task label for stage diagnostics (never user content). */
  task?: string;
}

export interface AICompletionResult {
  text: string;
  provider: AIProviderName;
  modelUsed?: string;
  usage?: AITokenUsage;
}

export type AIErrorCode =
  | "NO_PROVIDER_CONFIGURED"
  | "AUTH_INVALID"
  | "QUOTA_EXHAUSTED"
  | "RATE_LIMITED"
  | "CONNECTION_REFUSED"
  | "TIMEOUT"
  | "ABORTED"
  | "MALFORMED_OUTPUT"
  | "INCOMPLETE_RESPONSE"
  | "MODEL_NOT_FOUND"
  | "BAD_REQUEST"
  | "EMPTY_RESPONSE"
  | "PROVIDER_ERROR";

export interface ProviderFailure {
  provider: string;
  code: AIErrorCode;
  httpStatus?: number;
  reason: string;
  recovery: string;
  retryable: boolean;
}

export class AIUnavailableError extends Error {
  status = 503;
  code: AIErrorCode;
  provider?: string;
  recovery: string;
  retryable: boolean;
  details: ProviderFailure[];

  constructor(
    message: string,
    opts?: {
      code?: AIErrorCode;
      provider?: string;
      recovery?: string;
      retryable?: boolean;
      details?: ProviderFailure[];
    }
  ) {
    super(message);
    this.name = "AIUnavailableError";
    this.code = opts?.code || "PROVIDER_ERROR";
    this.provider = opts?.provider;
    this.recovery =
      opts?.recovery ||
      "Keep editing your draft manually, or try again in a moment.";
    this.retryable = opts?.retryable ?? true;
    this.details = opts?.details || [];
  }

  toJSON() {
    return {
      error: this.message,
      code: this.code,
      provider: this.provider,
      recovery: this.recovery,
      retryable: this.retryable,
      details: this.details,
    };
  }
}

// A "latest" alias can point at the same overloaded model as the first request.
const GEMINI_FALLBACK_MODELS = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"];

const PER_PROVIDER_TIMEOUT_MS = 18_000;
const TOTAL_BUDGET_MS = 28_000;
const MIN_ATTEMPT_MS = 1_500;
const RETRY_SAFETY_RESERVE_MS = 2_500;

function remainingMs(deadline: number): number {
  return Math.max(0, deadline - Date.now());
}

function linkAbortSignal(parent?: AbortSignal, timeoutMs?: number): {
  controller: AbortController;
  cleanup: () => void;
} {
  const controller = new AbortController();
  const onParentAbort = () => controller.abort();
  if (parent?.aborted) controller.abort();
  else parent?.addEventListener("abort", onParentAbort, { once: true });
  const timer =
    typeof timeoutMs === "number"
      ? setTimeout(() => controller.abort(), Math.max(0, timeoutMs))
      : undefined;
  return {
    controller,
    cleanup: () => {
      if (timer) clearTimeout(timer);
      parent?.removeEventListener("abort", onParentAbort);
    },
  };
}

/** Parses Retry-After header (seconds or HTTP-date) into ms, or undefined if absent/invalid. */
export function parseRetryAfterMs(headerValue: string | null | undefined): number | undefined {
  if (!headerValue) return undefined;
  const trimmed = headerValue.trim();
  if (/^\d+(?:\.\d+)?$/.test(trimmed)) {
    const secs = Number(trimmed);
    return Number.isFinite(secs) && secs >= 0 ? Math.round(secs * 1000) : undefined;
  }
  const dateMs = Date.parse(trimmed);
  if (Number.isFinite(dateMs)) {
    return Math.max(0, dateMs - Date.now());
  }
  return undefined;
}

async function waitTransientRetry(
  deadline: number,
  retryAfterMs?: number,
  signal?: AbortSignal
): Promise<boolean> {
  if (signal?.aborted) return false;
  const jitterMs = 250 + Math.floor(Math.random() * 250);
  // Honor the full Retry-After wait instead of clamping shorter; skip retry if the remaining deadline is too short.
  const waitMs = retryAfterMs !== undefined ? Math.max(retryAfterMs, 100) : jitterMs;
  if (remainingMs(deadline) < waitMs + RETRY_SAFETY_RESERVE_MS) return false;
  await new Promise<void>((resolve) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, waitMs);
    const onAbort = () => {
      clearTimeout(timer);
      resolve();
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
  return !signal?.aborted && remainingMs(deadline) >= MIN_ATTEMPT_MS;
}

function abortedFailure(label: string): ProviderFailure {
  return {
    provider: label,
    code: "ABORTED",
    reason: "Request cancelled before finishing.",
    recovery: "Your draft is untouched. Edit manually or run again when ready.",
    retryable: true,
  };
}

function shouldRetryTransient(failure: ProviderFailure): boolean {
  return (
    failure.retryable &&
    (failure.code === "RATE_LIMITED" ||
      (failure.code === "PROVIDER_ERROR" &&
        typeof failure.httpStatus === "number" &&
        failure.httpStatus >= 500))
  );
}

/** Strips any secret-like strings from provider error excerpts before logging/returning. */
export function sanitizeErrorSnippet(raw: string): string {
  return raw
    .replace(/AIza[0-9A-Za-z\-_]{10,}/g, "[redacted-key]")
    .replace(/sk-[0-9A-Za-z\-_]{10,}/g, "[redacted-key]")
    .replace(/gsk_[0-9A-Za-z\-_]{10,}/g, "[redacted-key]")
    .replace(/freellmapi-[0-9A-Za-z\-_]{6,}/gi, "[redacted-key]")
    .replace(/Bearer\s+\S+/gi, "Bearer [redacted]")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 140);
}

function envHintForProvider(label: string): string {
  switch (label) {
    case "Gemini":
      return "GEMINI_API_KEY";
    case "FreeLLMAPI":
      return "FREELLMAPI_API_KEY";
    case "Groq":
      return "GROQ_API_KEY";
    case "OpenRouter":
      return "OPENROUTER_API_KEY";
    case "OpenAI":
      return "OPENAI_API_KEY";
    default:
      return "your provider API key";
  }
}

export function classifyHttpFailure(
  label: string,
  status: number,
  rawBody: string,
  endpointHint?: string
): ProviderFailure {
  const lower = rawBody.toLowerCase();
  const envKey = envHintForProvider(label);
  // Keep infrastructure instructions in server warnings only — never expose env var names to creators.
  console.warn(`[ai] ${label} HTTP ${status} (check ${envKey}${endpointHint ? ` / ${endpointHint}` : ""})`);

  if (status === 401 || status === 403) {
    return {
      provider: label,
      code: "AUTH_INVALID",
      httpStatus: status,
      reason: "AI writing couldn’t connect right now.",
      recovery: "Keep editing your draft manually. If this keeps happening, ask the workspace owner to check AI access.",
      retryable: false,
    };
  }

  if (
    status === 429 &&
    (lower.includes("quota") ||
      lower.includes("credit") ||
      lower.includes("billing") ||
      lower.includes("insufficient_quota") ||
      lower.includes("exceeded your current"))
  ) {
    return {
      provider: label,
      code: "QUOTA_EXHAUSTED",
      httpStatus: status,
      reason: "Today’s AI writing allowance has run out.",
      recovery: "You can keep editing titles, thumbnails, and scripts manually until it resets.",
      retryable: false,
    };
  }

  if (status === 429) {
    return {
      provider: label,
      code: "RATE_LIMITED",
      httpStatus: status,
      reason: "Too many AI requests right now.",
      recovery: "Wait a moment and try again, or keep editing manually.",
      retryable: true,
    };
  }

  if (status === 404) {
    return {
      provider: label,
      code: "MODEL_NOT_FOUND",
      httpStatus: status,
      reason: "AI writing isn’t available right now.",
      recovery: "Edit your draft manually or try again later.",
      retryable: false,
    };
  }

  if (status === 400) {
    return {
      provider: label,
      code: "BAD_REQUEST",
      httpStatus: status,
      reason: "This request couldn’t be processed.",
      recovery: "Shorten or simplify your topic and try again.",
      retryable: false,
    };
  }

  return {
    provider: label,
    code: "PROVIDER_ERROR",
    httpStatus: status,
    reason: "AI writing ran into a temporary issue.",
    recovery: "Try again in a moment, or keep editing manually.",
    retryable: status >= 500,
  };
}

export function classifyNetworkFailure(
  label: string,
  err: unknown,
  endpointHint?: string,
  callerAborted?: boolean
): ProviderFailure {
  if (callerAborted) return abortedFailure(label);
  const name = err instanceof Error ? err.name : "";
  const msg = err instanceof Error ? err.message : String(err || "");
  const causeCode =
    err instanceof Error && "cause" in err && err.cause && typeof err.cause === "object"
      ? String((err.cause as { code?: unknown }).code || "")
      : "";

  if (name === "AbortError" || msg.toLowerCase().includes("timeout") || msg.toLowerCase().includes("aborted")) {
    return {
      provider: label,
      code: "TIMEOUT",
      reason: "AI writing took too long to reply.",
      recovery: "Try again once, or keep editing your draft manually.",
      retryable: true,
    };
  }

  if (
    causeCode === "ECONNREFUSED" ||
    causeCode === "ENOTFOUND" ||
    msg.toLowerCase().includes("econnrefused") ||
    msg.toLowerCase().includes("fetch failed")
  ) {
    console.warn(`[ai] ${label} unreachable${endpointHint ? ` (${endpointHint})` : ""}`);
    return {
      provider: label,
      code: "CONNECTION_REFUSED",
      reason: "Couldn’t reach AI writing right now.",
      recovery: "Check your connection and try again, or keep editing manually.",
      retryable: true,
    };
  }

  return {
    provider: label,
    code: "PROVIDER_ERROR",
    reason: "AI writing hit a network issue.",
    recovery: "Try again in a moment, or keep editing manually.",
    retryable: true,
  };
}

async function callGemini(
  options: AICompletionOptions,
  deadline: number
): Promise<{ text: string; model: string; usage?: AITokenUsage } | { failure: ProviderFailure }> {
  const modelsToTry = Array.from(
    new Set([config.geminiModel, ...GEMINI_FALLBACK_MODELS])
  );
  const systemText = options.system?.trim() || "";
  const canUseSearch = Boolean(options.useWebSearch) && !options.jsonMode;
  let lastFailure: ProviderFailure = {
    provider: "Gemini",
    code: "EMPTY_RESPONSE",
    reason: "AI writing returned an empty response.",
    recovery: "Try again in a moment, or keep editing manually.",
    retryable: true,
  };

  for (const model of modelsToTry) {
    if (options.signal?.aborted) return { failure: abortedFailure("Gemini") };
    const budget = Math.min(PER_PROVIDER_TIMEOUT_MS, remainingMs(deadline));
    if (budget < MIN_ATTEMPT_MS) {
      lastFailure = {
        provider: "Gemini",
        code: "TIMEOUT",
        reason: "AI writing ran out of time before finishing.",
        recovery: "Try again once, or keep editing manually.",
        retryable: true,
      };
      break;
    }

    const attemptStart = Date.now();
    const { controller, cleanup } = linkAbortSignal(options.signal, budget);

    try {
      const requestBody: Record<string, unknown> = {
        contents: [{ role: "user", parts: [{ text: options.prompt.trim() }] }],
        generationConfig: {
          temperature: options.temperature ?? 0.7,
          maxOutputTokens: options.maxTokens ?? 3500,
          ...(options.jsonMode ? { responseMimeType: "application/json" } : {}),
          ...(options.responseSchema ? { responseSchema: options.responseSchema } : {}),
        },
      };
      if (systemText) {
        requestBody.systemInstruction = { parts: [{ text: systemText }] };
      }
      if (canUseSearch) {
        requestBody.tools = [{ google_search: {} }];
      }

      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
          model
        )}:generateContent`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": config.geminiApiKey,
          },
          body: JSON.stringify(requestBody),
          signal: controller.signal,
        }
      );

      if (!resp.ok) {
        const retryAfterMs = parseRetryAfterMs(resp.headers?.get?.("retry-after"));
        const body = await resp.text();
        lastFailure = classifyHttpFailure("Gemini", resp.status, body);
        logAIStage({
          task: options.task || "completion",
          stage: "provider_attempt",
          durationMs: Date.now() - attemptStart,
          provider: "gemini",
          category: lastFailure.code,
          httpStatus: resp.status,
        });
        if (resp.status === 401 || resp.status === 403) {
          return { failure: lastFailure };
        }
        if (resp.status === 429) {
          if (shouldRetryTransient(lastFailure) && (await waitTransientRetry(deadline, retryAfterMs, options.signal))) {
            continue;
          }
          return { failure: lastFailure };
        }
        continue;
      }

      const data = (await resp.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string; thought?: boolean }> } }>;
        usageMetadata?: {
          promptTokenCount?: number;
          candidatesTokenCount?: number;
          totalTokenCount?: number;
        };
      };
      const text = (data.candidates || [])
        .flatMap((c) => c.content?.parts || [])
        .flatMap((p) => (p.text && !p.thought ? [p.text] : []))
        .join("\n")
        .trim();

      const usage: AITokenUsage | undefined = data.usageMetadata
        ? {
            promptTokens: data.usageMetadata.promptTokenCount,
            completionTokens: data.usageMetadata.candidatesTokenCount,
            totalTokens: data.usageMetadata.totalTokenCount,
          }
        : undefined;
      if (usage?.totalTokens) recordAITokens(usage.totalTokens);

      logAIStage({
        task: options.task || "completion",
        stage: text ? "provider_attempt" : "failed",
        durationMs: Date.now() - attemptStart,
        provider: "gemini",
        category: text ? "OK" : "EMPTY_RESPONSE",
      });
      if (text) return { text, model, usage };
    } catch (err) {
      lastFailure = classifyNetworkFailure("Gemini", err, undefined, options.signal?.aborted);
      logAIStage({
        task: options.task || "completion",
        stage: options.signal?.aborted ? "aborted" : "provider_attempt",
        durationMs: Date.now() - attemptStart,
        provider: "gemini",
        category: lastFailure.code,
      });
      break;
    } finally {
      cleanup();
    }
  }
  return { failure: lastFailure };
}

export async function callOpenAIStyleEndpoint(
  endpointUrl: string,
  headers: Record<string, string>,
  model: string,
  options: AICompletionOptions,
  deadline: number,
  label: string
): Promise<{ text: string; modelUsed: string; usage?: AITokenUsage } | { failure: ProviderFailure }> {
  if (options.signal?.aborted) return { failure: abortedFailure(label) };
  const budget = Math.min(PER_PROVIDER_TIMEOUT_MS, remainingMs(deadline));
  if (budget < MIN_ATTEMPT_MS) {
    return {
      failure: {
        provider: label,
        code: "TIMEOUT",
        reason: "AI writing ran out of time before finishing.",
        recovery: "Try again once, or keep editing manually.",
        retryable: true,
      },
    };
  }

  const messages: Array<{ role: "system" | "user"; content: string }> = [];
  if (options.system?.trim()) {
    messages.push({ role: "system", content: options.system.trim() });
  }
  messages.push({ role: "user", content: options.prompt.trim() });

  const baseBody: Record<string, unknown> = {
    model,
    messages,
    temperature: options.temperature ?? 0.7,
    max_tokens: options.maxTokens ?? 2048,
  };

  const trySend = async (
    includeResponseFormat: boolean
  ): Promise<{ text: string; modelUsed: string; usage?: AITokenUsage } | { failure: ProviderFailure; retryWithoutFormat?: boolean; retryAfterMs?: number }> => {
    const attemptStart = Date.now();
    const attemptBudget = Math.min(PER_PROVIDER_TIMEOUT_MS, Math.max(MIN_ATTEMPT_MS, remainingMs(deadline)));
    const { controller, cleanup } = linkAbortSignal(options.signal, attemptBudget);

    try {
      const resp = await fetch(endpointUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers },
        body: JSON.stringify(
          includeResponseFormat
            ? { ...baseBody, response_format: { type: "json_object" } }
            : baseBody
        ),
        signal: controller.signal,
      });

      if (!resp.ok) {
        const retryAfterMs = parseRetryAfterMs(resp.headers?.get?.("retry-after"));
        const body = await resp.text();
        if (
          includeResponseFormat &&
          resp.status === 400 &&
          body.toLowerCase().includes("response_format")
        ) {
          return { failure: classifyHttpFailure(label, resp.status, body, endpointUrl), retryWithoutFormat: true };
        }
        const failure = classifyHttpFailure(label, resp.status, body, endpointUrl);
        logAIStage({
          task: options.task || "completion",
          stage: "provider_attempt",
          durationMs: Date.now() - attemptStart,
          provider: label.toLowerCase(),
          category: failure.code,
          httpStatus: resp.status,
        });
        return { failure, retryAfterMs };
      }

      const data = (await resp.json()) as {
        model?: string;
        choices?: Array<{ message?: { content?: string } }>;
        usage?: {
          prompt_tokens?: number;
          completion_tokens?: number;
          total_tokens?: number;
        };
      };
      const text = data.choices?.[0]?.message?.content?.trim() || "";
      const usage: AITokenUsage | undefined = data.usage
        ? {
            promptTokens: data.usage.prompt_tokens,
            completionTokens: data.usage.completion_tokens,
            totalTokens: data.usage.total_tokens,
          }
        : undefined;
      if (usage?.totalTokens) recordAITokens(usage.totalTokens);
      if (!text) {
        return {
          failure: {
            provider: label,
            code: "EMPTY_RESPONSE",
            reason: "AI writing returned an empty response.",
            recovery: "Try again in a moment, or keep editing manually.",
            retryable: true,
          },
        };
      }
      logAIStage({
        task: options.task || "completion",
        stage: "provider_attempt",
        durationMs: Date.now() - attemptStart,
        provider: label.toLowerCase(),
        category: "OK",
      });
      return { text, modelUsed: data.model || model, usage };
    } catch (err) {
      const failure = classifyNetworkFailure(label, err, endpointHintFromUrl(endpointUrl), options.signal?.aborted);
      logAIStage({
        task: options.task || "completion",
        stage: options.signal?.aborted ? "aborted" : "provider_attempt",
        durationMs: Date.now() - attemptStart,
        provider: label.toLowerCase(),
        category: failure.code,
      });
      return { failure };
    } finally {
      cleanup();
    }
  };

  const first = await trySend(Boolean(options.jsonMode));
  if ("text" in first) return first;
  if (first.failure.code === "ABORTED") return { failure: first.failure };
  if (first.retryWithoutFormat) {
    const second = await trySend(false);
    if ("text" in second) return second;
    return { failure: second.failure };
  }
  if (shouldRetryTransient(first.failure) && (await waitTransientRetry(deadline, first.retryAfterMs, options.signal))) {
    logAIStage({
      task: options.task || "completion",
      stage: "retry",
      durationMs: remainingMs(deadline),
      provider: label.toLowerCase(),
      category: first.failure.code,
    });
    const retry = await trySend(Boolean(options.jsonMode));
    if ("text" in retry) return retry;
    return { failure: retry.failure };
  }
  return { failure: first.failure };
}

function endpointHintFromUrl(url: string): string {
  return url.replace(/\/chat\/completions$/, "");
}

function buildProviderOrder(): AIProviderName[] {
  const defaults: AIProviderName[] = ["gemini", "freellmapi", "groq", "openrouter", "openai"];
  if (!config.preferredProvider) return defaults;
  return [config.preferredProvider, ...defaults.filter((p) => p !== config.preferredProvider)];
}

function configured(name: AIProviderName) {
  switch (name) {
    case "gemini": return Boolean(config.geminiApiKey);
    case "freellmapi": return isFreeLLMAPIConfigured();
    case "groq": return Boolean(config.groqApiKey);
    case "openrouter": return Boolean(config.openrouterApiKey);
    case "openai": return Boolean(config.openaiApiKey || isLocalhostOrigin(config.openaiBaseUrl || ""));
  }
}

// Reserve a chance for another configured provider even if the first retries internally.
export function providerDeadline(end: number, hasBackup: boolean, now = Date.now()) {
  const remaining = end - now;
  if (!hasBackup || remaining < 2 * MIN_ATTEMPT_MS) return end;
  return end - Math.min(8000, Math.max(MIN_ATTEMPT_MS, Math.floor(remaining / 3)), remaining - MIN_ATTEMPT_MS);
}

export function isFreeLLMAPIConfigured(): boolean {
  const base = (config.freellmapiBaseUrl || "").trim();
  if (!base) return false;
  // Require an API key unless the user explicitly configured a non-default key or is explicitly selecting freellmapi.
  return Boolean(config.freellmapiApiKey) || config.preferredProvider === "freellmapi";
}

/**
 * Multi-provider completion with strict time budget, exact error diagnosis,
 * OpenAI-compatible FreeLLMAPI support, and zero fabricated fallback data.
 */
export async function generateAICompletion(
  options: AICompletionOptions
): Promise<AICompletionResult> {
  const start = Date.now();
  const end = options.deadline ?? start + TOTAL_BUDGET_MS;
  const failures: ProviderFailure[] = [];
  const order = buildProviderOrder().filter(configured);

  if (options.signal?.aborted) {
    throw new AIUnavailableError("Request cancelled before finishing.", {
      code: "ABORTED",
      recovery: "Your draft is untouched. Edit manually or try again.",
      retryable: true,
    });
  }

  for (const [index, name] of order.entries()) {
    const deadline = providerDeadline(end, index < order.length - 1);
    if (options.signal?.aborted) {
      failures.push(abortedFailure(name));
      break;
    }
    if (name === "gemini" && config.geminiApiKey) {
      const res = await callGemini(options, deadline);
      if ("text" in res) return { text: res.text, provider: "gemini", modelUsed: res.model, usage: res.usage };
      failures.push(res.failure);
    }

    if (name === "freellmapi" && isFreeLLMAPIConfigured()) {
      const base = config.freellmapiBaseUrl.replace(/\/$/, "");
      const headers: Record<string, string> = {};
      if (config.freellmapiApiKey) {
        headers.Authorization = `Bearer ${config.freellmapiApiKey}`;
      }
      const res = await callOpenAIStyleEndpoint(
        `${base}/chat/completions`,
        headers,
        config.freellmapiModel || "auto",
        options,
        deadline,
        "FreeLLMAPI"
      );
      if ("text" in res) {
        return { text: res.text, provider: "freellmapi", modelUsed: res.modelUsed, usage: res.usage };
      }
      failures.push(res.failure);
    }

    if (name === "groq" && config.groqApiKey) {
      const res = await callOpenAIStyleEndpoint(
        "https://api.groq.com/openai/v1/chat/completions",
        { Authorization: `Bearer ${config.groqApiKey}` },
        config.groqModel || "llama-3.3-70b-versatile",
        options,
        deadline,
        "Groq"
      );
      if ("text" in res) return { text: res.text, provider: "groq", modelUsed: res.modelUsed, usage: res.usage };
      failures.push(res.failure);
    }

    if (name === "openrouter" && config.openrouterApiKey) {
      const res = await callOpenAIStyleEndpoint(
        "https://openrouter.ai/api/v1/chat/completions",
        {
          Authorization: `Bearer ${config.openrouterApiKey}`,
          "HTTP-Referer": config.publicAppUrl || "http://localhost:5173",
          "X-Title": "Wavelength Creator Studio",
        },
        config.openrouterModel || "meta-llama/llama-3.3-70b-instruct:free",
        options,
        deadline,
        "OpenRouter"
      );
      if ("text" in res) {
        return { text: res.text, provider: "openrouter", modelUsed: res.modelUsed, usage: res.usage };
      }
      failures.push(res.failure);
    }

    if (name === "openai") {
      const baseUrl = config.openaiBaseUrl.replace(/\/$/, "");
      const isLocalCustom = isLocalhostOrigin(baseUrl);
      if (config.openaiApiKey || isLocalCustom) {
        const headers: Record<string, string> = config.openaiApiKey
          ? { Authorization: `Bearer ${config.openaiApiKey}` }
          : {};
        const res = await callOpenAIStyleEndpoint(
          `${baseUrl}/chat/completions`,
          headers,
          config.openaiModel || "gpt-4o-mini",
          options,
          deadline,
          "OpenAI"
        );
        if ("text" in res) return { text: res.text, provider: "openai", modelUsed: res.modelUsed, usage: res.usage };
        failures.push(res.failure);
      }
    }
  }

  if (failures.length === 0) {
    logAIStage({
      task: options.task || "completion",
      stage: "failed",
      durationMs: Date.now() - start,
      category: "NO_PROVIDER_CONFIGURED",
    });
    throw new AIUnavailableError(
      "AI writing isn’t available right now.",
      {
        code: "NO_PROVIDER_CONFIGURED",
        recovery: "Keep editing your title, thumbnail, or script manually — nothing is lost.",
        retryable: false,
        details: [],
      }
    );
  }

  const primary = failures[0];
  logAIStage({
    task: options.task || "completion",
    stage: primary.code === "ABORTED" ? "aborted" : "failed",
    durationMs: Date.now() - start,
    category: primary.code,
  });

  throw new AIUnavailableError(primary.reason, {
    code: primary.code,
    provider: primary.provider,
    recovery: primary.recovery,
    retryable: failures.some((f) => f.retryable),
    details: failures,
  });
}
