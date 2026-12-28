export interface ProviderErrorDetail {
  provider: string;
  code: string;
  httpStatus?: number;
  reason: string;
  recovery: string;
  retryable: boolean;
}

export class ApiError extends Error {
  status: number;
  currentVersion?: number;
  code?: string;
  provider?: string;
  recovery?: string;
  retryable?: boolean;
  details?: ProviderErrorDetail[];

  constructor(
    message: string,
    status: number,
    meta?: {
      currentVersion?: number;
      code?: string;
      provider?: string;
      recovery?: string;
      retryable?: boolean;
      details?: ProviderErrorDetail[];
    }
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.currentVersion = meta?.currentVersion;
    this.code = meta?.code;
    this.provider = meta?.provider;
    this.recovery = meta?.recovery;
    this.retryable = meta?.retryable;
    this.details = meta?.details;
  }
}

const DEFAULT_TIMEOUT_MS = 38_000;
const AUTH_PUBLIC_PATHS = new Set(["/api/auth/login", "/api/auth/register", "/api/auth/me"]);

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...((options.headers as Record<string, string>) || {}),
  };

  const controller = new AbortController();
  const cancel = () => controller.abort();
  if (options.signal?.aborted) cancel();
  else options.signal?.addEventListener("abort", cancel, { once: true });
  const limit = path === "/api/generate/shorts-blueprint" ? 100_000
    : path === "/api/gemini/generate-image" ? 45_000 : DEFAULT_TIMEOUT_MS;
  const timeout = window.setTimeout(() => controller.abort(), limit);

  try {
    const res = await fetch(path, {
      ...options,
      headers,
      credentials: "include",
      signal: controller.signal,
    });

    if (res.status === 401 && !AUTH_PUBLIC_PATHS.has(path)) {
      window.dispatchEvent(new CustomEvent("auth:expired"));
    }

    const data = (await res.json().catch(() => ({}))) as {
      error?: string;
      currentVersion?: number;
      code?: string;
      provider?: string;
      recovery?: string;
      retryable?: boolean;
      details?: ProviderErrorDetail[];
    };
    if (!res.ok) {
      throw new ApiError(data.error || `Request failed (${res.status})`, res.status, {
        currentVersion: data.currentVersion,
        code: data.code,
        provider: data.provider,
        recovery: data.recovery,
        retryable: data.retryable,
        details: data.details,
      });
    }
    return data as T;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new ApiError("Request timed out before the server responded.", 408, {
        code: "TIMEOUT",
        recovery: "Retry once. If AI generation is slow, try switching to a faster model (e.g. FREELLMAPI_MODEL=auto:fast).",
        retryable: true,
      });
    }
    throw new ApiError("Network error while reaching the Wavelength backend.", 0, {
      code: "CONNECTION_REFUSED",
      recovery: "Confirm the backend server is running and check your internet connection, then retry.",
      retryable: true,
    });
  } finally {
    options.signal?.removeEventListener("abort", cancel);
    window.clearTimeout(timeout);
  }
}

export const api = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, body?: unknown, signal?: AbortSignal) =>
    request<T>(path, {
      method: "POST",
      signal,
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
  put: <T>(path: string, body: unknown) =>
    request<T>(path, { method: "PUT", body: JSON.stringify(body) }),
};
