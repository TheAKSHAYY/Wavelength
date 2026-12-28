import { config, type AIProviderName } from "../config.js";
import { isLocalhostOrigin } from "../security.js";

export interface AICompletionOptions {
  prompt: string;
  system?: string;
  temperature?: number;
  maxTokens?: number;
  useWebSearch?: boolean;
  jsonMode?: boolean;
  responseSchema?: Record<string, unknown>;
}

export interface AICompletionResult {
  text: string;
  provider: AIProviderName;
  modelUsed?: string;
}

export type AIErrorCode =
  | "NO_PROVIDER_CONFIGURED"
  | "AUTH_INVALID"
  | "QUOTA_EXHAUSTED"
  | "RATE_LIMITED"
  | "CONNECTION_REFUSED"
  | "TIMEOUT"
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
      "Check your API key, quota, or local provider status in Settings, then retry.";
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

const PER_PROVIDER_TIMEOUT_MS = 20_000;
const TOTAL_BUDGET_MS = 32_000;

function remainingMs(deadline: number): number {
  return Math.max(0, deadline - Date.now());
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

  if (status === 401 || status === 403) {
    return {
      provider: label,
      code: "AUTH_INVALID",
      httpStatus: status,
      reason: `${label} rejected your API key (HTTP ${status}).`,
      recovery: `Verify ${envKey} in your local .env file (check for typos or revoked keys) and restart the server.`,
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
      reason: `${label} quota or credit balance is exhausted (HTTP 429).`,
      recovery: `Add credits / wait for quota reset on ${label}, or configure FreeLLMAPI / Groq / OpenRouter in .env and set AI_PROVIDER accordingly.`,
      retryable: false,
    };
  }

  if (status === 429) {
    return {
      provider: label,
      code: "RATE_LIMITED",
      httpStatus: status,
      reason: `${label} temporarily rate-limited this request (HTTP 429).`,
      recovery: "Wait 15–30 seconds and click Retry, or switch to a backup provider.",
      retryable: true,
    };
  }

  if (status === 404) {
    return {
      provider: label,
      code: "MODEL_NOT_FOUND",
      httpStatus: status,
      reason: `${label} could not find the requested model or endpoint (HTTP 404).`,
      recovery:
        label === "FreeLLMAPI"
          ? `Confirm FREELLMAPI_BASE_URL ends with /v1 (${endpointHint || "http://localhost:3001/v1"}) and set FREELLMAPI_MODEL=auto.`
          : `Check the configured model name for ${label} in your local .env file.`,
      retryable: false,
    };
  }

  if (status === 400) {
    return {
      provider: label,
      code: "BAD_REQUEST",
      httpStatus: status,
      reason: `${label} rejected the request format (HTTP 400): ${sanitizeErrorSnippet(rawBody) || "bad request"}.`,
      recovery: `Try a different model (e.g. FREELLMAPI_MODEL=auto) or simplify the input prompt.`,
      retryable: false,
    };
  }

  return {
    provider: label,
    code: "PROVIDER_ERROR",
    httpStatus: status,
    reason: `${label} returned HTTP ${status}${rawBody ? `: ${sanitizeErrorSnippet(rawBody)}` : "."}`,
    recovery: `Retry in a moment. If it persists, check ${label}'s status page or switch AI_PROVIDER in .env.`,
    retryable: status >= 500,
  };
}

export function classifyNetworkFailure(
  label: string,
  err: unknown,
  endpointHint?: string
): ProviderFailure {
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
      reason: `${label} timed out before finishing the response.`,
      recovery: "Retry with a shorter prompt or switch to a faster model (e.g. FREELLMAPI_MODEL=auto:fast).",
      retryable: true,
    };
  }

  if (
    causeCode === "ECONNREFUSED" ||
    causeCode === "ENOTFOUND" ||
    msg.toLowerCase().includes("econnrefused") ||
    msg.toLowerCase().includes("fetch failed")
  ) {
    return {
      provider: label,
      code: "CONNECTION_REFUSED",
      reason: `Could not reach ${label}${endpointHint ? ` (${endpointHint})` : ""}.`,
      recovery:
        label === "FreeLLMAPI"
          ? `Start your local FreeLLMAPI server (default ${endpointHint || "http://localhost:3001/v1"}) or verify FREELLMAPI_BASE_URL in .env.`
          : "Check your internet connection and verify the provider base URL in .env.",
      retryable: true,
    };
  }

  return {
    provider: label,
    code: "PROVIDER_ERROR",
    reason: `${label} request failed: ${sanitizeErrorSnippet(msg) || "network error"}.`,
    recovery: "Retry in a moment or switch to another configured provider in .env.",
    retryable: true,
  };
}

async function callGemini(
  options: AICompletionOptions,
  deadline: number
): Promise<{ text: string; model: string } | { failure: ProviderFailure }> {
  const modelsToTry = Array.from(
    new Set([config.geminiModel, ...GEMINI_FALLBACK_MODELS])
  );
  const systemText = options.system?.trim() || "";
  const canUseSearch = Boolean(options.useWebSearch) && !options.jsonMode;
  let lastFailure: ProviderFailure = {
    provider: "Gemini",
    code: "EMPTY_RESPONSE",
    reason: "Gemini returned an empty response.",
    recovery: "Retry the request or switch AI_PROVIDER in .env.",
    retryable: true,
  };

  for (const model of modelsToTry) {
    const budget = Math.min(PER_PROVIDER_TIMEOUT_MS, remainingMs(deadline));
    if (budget < 1500) {
      lastFailure = {
        provider: "Gemini",
        code: "TIMEOUT",
        reason: "Gemini ran out of request time budget.",
        recovery: "Retry in a moment or switch to a faster provider.",
        retryable: true,
      };
      break;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), budget);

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
        const body = await resp.text();
        lastFailure = classifyHttpFailure("Gemini", resp.status, body);
        console.warn(`Gemini [${model}] ${lastFailure.code}: ${lastFailure.reason}`);
        if (resp.status === 401 || resp.status === 403 || resp.status === 429) {
          return { failure: lastFailure };
        }
        continue;
      }

      const data = (await resp.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string; thought?: boolean }> } }>;
      };
      const text = (data.candidates || [])
        .flatMap((c) => c.content?.parts || [])
        .flatMap((p) => (p.text && !p.thought ? [p.text] : []))
        .join("\n")
        .trim();

      if (text) return { text, model };
    } catch (err) {
      lastFailure = classifyNetworkFailure("Gemini", err);
      console.warn(`Gemini [${model}] ${lastFailure.code}: ${lastFailure.reason}`);
      break;
    } finally {
      clearTimeout(timeout);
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
): Promise<{ text: string; modelUsed: string } | { failure: ProviderFailure }> {
  const budget = Math.min(PER_PROVIDER_TIMEOUT_MS, remainingMs(deadline));
  if (budget < 1500) {
    return {
      failure: {
        provider: label,
        code: "TIMEOUT",
        reason: `${label} ran out of request time budget.`,
        recovery: "Retry or prioritize a faster provider via AI_PROVIDER in .env.",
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
  ): Promise<{ text: string; modelUsed: string } | { failure: ProviderFailure; retryWithoutFormat?: boolean }> => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), Math.min(PER_PROVIDER_TIMEOUT_MS, Math.max(1500, remainingMs(deadline))));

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
        const body = await resp.text();
        if (
          includeResponseFormat &&
          resp.status === 400 &&
          body.toLowerCase().includes("response_format")
        ) {
          return { failure: classifyHttpFailure(label, resp.status, body, endpointUrl), retryWithoutFormat: true };
        }
        const failure = classifyHttpFailure(label, resp.status, body, endpointUrl);
        console.warn(`${label} ${failure.code}: ${failure.reason}`);
        return { failure };
      }

      const data = (await resp.json()) as {
        model?: string;
        choices?: Array<{ message?: { content?: string } }>;
      };
      const text = data.choices?.[0]?.message?.content?.trim() || "";
      if (!text) {
        return {
          failure: {
            provider: label,
            code: "EMPTY_RESPONSE",
            reason: `${label} returned an empty response.`,
            recovery: `Retry or try a different model in ${label}.`,
            retryable: true,
          },
        };
      }
      return { text, modelUsed: data.model || model };
    } catch (err) {
      const failure = classifyNetworkFailure(label, err, endpointHintFromUrl(endpointUrl));
      console.warn(`${label} ${failure.code}: ${failure.reason}`);
      return { failure };
    } finally {
      clearTimeout(timeout);
    }
  };

  const first = await trySend(Boolean(options.jsonMode));
  if ("text" in first) return first;
  if (first.retryWithoutFormat) {
    const second = await trySend(false);
    if ("text" in second) return second;
    return { failure: second.failure };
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
  const deadline = Date.now() + TOTAL_BUDGET_MS;
  const failures: ProviderFailure[] = [];
  const order = buildProviderOrder();

  for (const name of order) {
    if (name === "gemini" && config.geminiApiKey) {
      const res = await callGemini(options, deadline);
      if ("text" in res) return { text: res.text, provider: "gemini", modelUsed: res.model };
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
        return { text: res.text, provider: "freellmapi", modelUsed: res.modelUsed };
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
      if ("text" in res) return { text: res.text, provider: "groq", modelUsed: res.modelUsed };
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
        return { text: res.text, provider: "openrouter", modelUsed: res.modelUsed };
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
        if ("text" in res) return { text: res.text, provider: "openai", modelUsed: res.modelUsed };
        failures.push(res.failure);
      }
    }
  }

  if (failures.length === 0) {
    throw new AIUnavailableError(
      "No AI provider is configured on the server.",
      {
        code: "NO_PROVIDER_CONFIGURED",
        recovery:
          "Open your local .env file and set FREELLMAPI_API_KEY (with FREELLMAPI_BASE_URL), GEMINI_API_KEY, GROQ_API_KEY, OPENROUTER_API_KEY, or OPENAI_API_KEY, then restart the backend.",
        retryable: false,
        details: [],
      }
    );
  }

  const primary = failures[0];
  const summary =
    failures.length === 1
      ? primary.reason
      : `${primary.reason} (${failures.length - 1} other configured provider${failures.length - 1 > 1 ? "s" : ""} also failed.)`;

  throw new AIUnavailableError(summary, {
    code: primary.code,
    provider: primary.provider,
    recovery: primary.recovery,
    retryable: failures.some((f) => f.retryable),
    details: failures,
  });
}
