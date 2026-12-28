import { AsyncLocalStorage } from "node:async_hooks";
import { createHash } from "node:crypto";
import {
  addAIUsageDeduped,
  addAIUsageTokens,
  getAIUsageRow,
  incrementAIUsageRequest,
} from "../db.js";

export type AIUsageKind = "text" | "image";

export interface AIUsageSnapshot {
  day: string;
  textRequests: number;
  textLimit: number;
  imageRequests: number;
  imageLimit: number;
  tokensUsed: number;
  tokenLimit: number;
  dedupedRequests: number;
}

interface DailyCounter {
  day: string;
  textRequests: number;
  imageRequests: number;
  tokensUsed: number;
  dedupedRequests: number;
}

export class AIBudgetExceededError extends Error {
  status = 429;
  code = "RATE_LIMITED";
  recovery: string;
  retryable = false;

  constructor(message: string, recovery: string) {
    super(message);
    this.name = "AIBudgetExceededError";
    this.recovery = recovery;
  }

  toJSON() {
    return {
      error: this.message,
      code: this.code,
      provider: "Wavelength Guard",
      recovery: this.recovery,
      retryable: this.retryable,
      details: [],
    };
  }
}

const aiContext = new AsyncLocalStorage<{ userKey: string }>();
interface InFlightEntry<T = unknown> {
  promise: Promise<T>;
  controller: AbortController;
  waiters: number;
}
const inFlight = new Map<string, InFlightEntry>();
const usageByUser = new Map<string, DailyCounter>();
let lastPruneDay = "";

function parseLimit(raw: string | undefined, fallback: number): number {
  if (raw === undefined || raw.trim() === "") return fallback;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : fallback;
}

export function getAILimits() {
  return {
    textLimit: parseLimit(process.env.AI_DAILY_USER_LIMIT, 30),
    imageLimit: parseLimit(process.env.AI_DAILY_IMAGE_LIMIT, 5),
    tokenLimit: parseLimit(process.env.AI_DAILY_TOKEN_LIMIT, 150_000),
  };
}

function realUserIdFromKey(userKey: string): string | null {
  if (process.env.NODE_ENV === "test") return null;
  if (!userKey.startsWith("user:")) return null;
  const id = userKey.slice("user:".length).trim();
  return id || null;
}

function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function getCounter(userKey: string): DailyCounter {
  const day = todayKey();
  if (lastPruneDay !== day) {
    for (const [k, v] of usageByUser.entries()) {
      if (v.day !== day) usageByUser.delete(k);
    }
    lastPruneDay = day;
  }
  const existing = usageByUser.get(userKey);
  if (existing && existing.day === day) return existing;
  const fresh: DailyCounter = {
    day,
    textRequests: 0,
    imageRequests: 0,
    tokensUsed: 0,
    dedupedRequests: 0,
  };
  usageByUser.set(userKey, fresh);
  return fresh;
}

export function getAIUserKey(userId?: string, ip?: string): string {
  if (userId) return `user:${userId}`;
  return `anon:${ip || "unknown"}`;
}

export function hashRequestPayload(route: string, payload: unknown): string {
  const serialized = JSON.stringify(payload ?? {});
  return createHash("sha256").update(`${route}:${serialized}`).digest("hex").slice(0, 32);
}

/** Runs an async AI workflow with ambient user context for token metering. */
export function runWithAIContext<T>(userKey: string, fn: () => Promise<T>): Promise<T> {
  return aiContext.run({ userKey }, fn);
}

/**
 * Records token consumption against the current AsyncLocalStorage user context
 * (or an explicit userKey when called outside a context).
 */
export function recordAITokens(tokens: number, explicitUserKey?: string): void {
  if (!Number.isFinite(tokens) || tokens <= 0) return;
  const userKey = explicitUserKey || aiContext.getStore()?.userKey;
  if (!userKey) return;
  const counter = getCounter(userKey);
  counter.tokensUsed += Math.floor(tokens);
  const userId = realUserIdFromKey(userKey);
  if (userId) {
    void addAIUsageTokens(userId, counter.day, tokens).catch(() => {
      // Non-fatal: in-memory counter already recorded for this instance.
    });
  }
}

function throwLimitExceeded(
  exceeded: "text" | "image" | "token",
  row: { textRequests: number; imageRequests: number; tokensUsed: number },
  limits: { textLimit: number; imageLimit: number; tokenLimit: number }
): never {
  if (exceeded === "token") {
    throw new AIBudgetExceededError(
      `Daily AI token budget reached (${row.tokensUsed.toLocaleString()} / ${limits.tokenLimit.toLocaleString()}).`,
      "Your daily usage limit resets at 00:00 UTC."
    );
  }
  if (exceeded === "text") {
    throw new AIBudgetExceededError(
      `Daily AI text generation limit reached (${row.textRequests} / ${limits.textLimit}).`,
      "Your daily usage limit resets at 00:00 UTC."
    );
  }
  throw new AIBudgetExceededError(
    `Daily AI image generation limit reached (${row.imageRequests} / ${limits.imageLimit}).`,
    "Your daily usage limit resets at 00:00 UTC, or upload your own photo / Studio Backdrop."
  );
}

/**
 * Enforces configurable per-user daily request and token ceilings (in-memory per instance).
 * Returns a snapshot after incrementing the request count, or throws AIBudgetExceededError.
 */
export function consumeAIBudget(userKey: string, kind: AIUsageKind): AIUsageSnapshot {
  const limits = getAILimits();
  const counter = getCounter(userKey);

  if (limits.tokenLimit > 0 && counter.tokensUsed >= limits.tokenLimit) {
    throwLimitExceeded("token", counter, limits);
  }
  if (kind === "text" && limits.textLimit > 0 && counter.textRequests >= limits.textLimit) {
    throwLimitExceeded("text", counter, limits);
  }
  if (kind === "image" && limits.imageLimit > 0 && counter.imageRequests >= limits.imageLimit) {
    throwLimitExceeded("image", counter, limits);
  }

  if (kind === "image") counter.imageRequests += 1;
  else counter.textRequests += 1;

  return getUsageSnapshot(userKey);
}

async function consumePersistedAIBudget(userKey: string, kind: AIUsageKind): Promise<AIUsageSnapshot> {
  const userId = realUserIdFromKey(userKey);
  if (!userId) return consumeAIBudget(userKey, kind);
  const limits = getAILimits();
  const day = todayKey();
  const outcome = await incrementAIUsageRequest(userId, day, kind, limits);
  if (!outcome) return consumeAIBudget(userKey, kind);
  // Keep local snapshot in sync with persisted DB row.
  const counter = getCounter(userKey);
  counter.textRequests = outcome.row.textRequests;
  counter.imageRequests = outcome.row.imageRequests;
  counter.tokensUsed = outcome.row.tokensUsed;
  counter.dedupedRequests = outcome.row.dedupedRequests;
  if (!outcome.allowed) {
    throwLimitExceeded(outcome.exceeded || kind, outcome.row, limits);
  }
  return { ...outcome.row, ...limits };
}

/**
 * Coalesces identical concurrent in-flight requests per user and route so double-clicks
 * or duplicate tabs do not trigger duplicate upstream AI bills.
 * Only aborts the shared upstream call when every waiting caller has disconnected.
 */
export async function withInFlightDedup<T>(
  userKey: string,
  route: string,
  payload: unknown,
  fn: (signal: AbortSignal) => Promise<T>,
  kind: AIUsageKind = "text",
  callerSignal?: AbortSignal
): Promise<{ result: T; deduped: boolean }> {
  const key = `${userKey}:${hashRequestPayload(route, payload)}`;
  let entry = inFlight.get(key) as InFlightEntry<T> | undefined;
  let deduped = false;

  if (entry) {
    deduped = true;
    entry.waiters += 1;
    const counter = getCounter(userKey);
    counter.dedupedRequests += 1;
    const userId = realUserIdFromKey(userKey);
    if (userId) {
      void addAIUsageDeduped(userId, counter.day).catch(() => {
        // Non-fatal metric update.
      });
    }
  } else {
    // Register in-flight entry synchronously before awaiting DB quota check so
    // same-tick duplicate clicks coalesce into a single quota charge and AI call.
    const controller = new AbortController();
    const promise = (async () => {
      await consumePersistedAIBudget(userKey, kind);
      return runWithAIContext(userKey, () => fn(controller.signal));
    })().finally(() => {
      inFlight.delete(key);
    });
    entry = { promise, controller, waiters: 1 };
    inFlight.set(key, entry);
  }

  let released = false;
  const release = () => {
    if (released) return;
    released = true;
    entry!.waiters = Math.max(0, entry!.waiters - 1);
    if (entry!.waiters === 0) entry!.controller.abort();
  };

  if (callerSignal?.aborted) {
    release();
  } else {
    callerSignal?.addEventListener("abort", release, { once: true });
  }

  try {
    const result = await entry.promise;
    return { result, deduped };
  } finally {
    callerSignal?.removeEventListener("abort", release);
    if (!released) entry.waiters = Math.max(0, entry.waiters - 1);
  }
}

export async function getPersistedUsageSnapshot(userKey: string): Promise<AIUsageSnapshot> {
  const userId = realUserIdFromKey(userKey);
  if (!userId) return getUsageSnapshot(userKey);
  const limits = getAILimits();
  const day = todayKey();
  const row = await getAIUsageRow(userId, day);
  if (!row) return getUsageSnapshot(userKey);
  return { ...row, ...limits };
}

export function getUsageSnapshot(userKey: string): AIUsageSnapshot {
  const limits = getAILimits();
  const counter = getCounter(userKey);
  return {
    day: counter.day,
    textRequests: counter.textRequests,
    textLimit: limits.textLimit,
    imageRequests: counter.imageRequests,
    imageLimit: limits.imageLimit,
    tokensUsed: counter.tokensUsed,
    tokenLimit: limits.tokenLimit,
    dedupedRequests: counter.dedupedRequests,
  };
}

/** Test-only helper to clear in-memory counters between unit tests. */
export function _resetAIGuardForTests(): void {
  inFlight.clear();
  usageByUser.clear();
  lastPruneDay = "";
}
