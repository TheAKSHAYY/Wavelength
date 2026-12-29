import { createHash, timingSafeEqual } from "node:crypto";
import type { NextFunction, Request, RequestHandler, Response } from "express";
import rateLimit from "express-rate-limit";
import { config } from "./config.js";
import { windowStore } from "./services/requestWindow.js";
import { verifyToken } from "./auth.js";
import { findUserById } from "./db.js";
import { creatorDefaults, type CreatorPreferences } from "./services/creatorPreferences.js";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      creatorPreferences?: CreatorPreferences;
      user?: { id: string; email: string; name: string; token_version: number };
    }
  }
}

export const authLimiter = rateLimit({
  ...windowStore("auth"),
  windowMs: 60_000,
  max: 20,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Too many authentication attempts. Please try again in a minute." },
});

export const aiLimiter = rateLimit({
  ...windowStore("ai"),
  windowMs: 60_000,
  max: 45,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "AI rate limit reached. Please wait a moment and retry." },
});

export const suggestLimiter = rateLimit({
  ...windowStore("suggest"),
  windowMs: 60_000,
  max: 30,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Suggestion rate limit reached. Please slow down." },
});

export const imageLimiter = rateLimit({
  ...windowStore("image"),
  windowMs: 60_000,
  max: 15,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Image generation rate limit reached. Please wait a minute and retry." },
});

export const exportLimiter = rateLimit({
  ...windowStore("export"),
  windowMs: 60_000,
  max: 30,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Export rate limit reached. Please wait a moment and retry." },
});

export const stateLimiter = rateLimit({
  ...windowStore("state"),
  windowMs: 60_000,
  max: 120,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Too many workspace sync requests. Please wait a moment." },
});

export const analyticsLimiter = rateLimit({
  ...windowStore("analytics"),
  windowMs: 60_000,
  max: 20,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Analytics rate limit reached. Please try again in a minute." },
});

export function securityHeaders(_req: Request, res: Response, next: NextFunction) {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  res.setHeader("X-DNS-Prefetch-Control", "off");
  if (config.isProduction) {
    res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  }
  next();
}

export function csrfOriginCheck(req: Request, res: Response, next: NextFunction) {
  const safeMethods = req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS";
  if (safeMethods) return next();

  // API-key authenticated headless requests are not vulnerable to cookie CSRF.
  if (config.apiToken && safeTokenEquals(req.get("x-api-key") || "", config.apiToken)) {
    return next();
  }

  const origin = req.get("origin");
  if (!origin) {
    if (req.get("sec-fetch-site") === "cross-site") {
      return res.status(403).json({ error: "Cross-origin request denied." });
    }
    return next();
  }

  const host = req.get("host");
  const isSameHost = (() => {
    if (!host) return false;
    try {
      const source = new URL(origin);
      return source.host === host && source.origin === origin &&
        (source.protocol === "https:" || (!config.isProduction && source.protocol === "http:"));
    } catch {
      return false;
    }
  })();

  if (isSameHost || config.corsOrigins.includes(origin)) {
    return next();
  }
  return res.status(403).json({ error: "Cross-origin request denied." });
}

function safeTokenEquals(a: string, b: string): boolean {
  if (!a || !b) return false;
  const da = createHash("sha256").update(a).digest();
  const db = createHash("sha256").update(b).digest();
  return timingSafeEqual(da, db);
}

export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>
): RequestHandler {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  try {
    const token = req.cookies?.wl_token as string | undefined;
    const payload = token ? verifyToken(token) : null;
    if (!payload) {
      return res.status(401).json({ error: "Authentication required." });
    }
    const user = await findUserById(payload.sub);
    if (!user) {
      return res.status(401).json({ error: "User no longer exists." });
    }
    const expectedTv = user.token_version ?? 0;
    const tokenTv = payload.tv ?? 0;
    if (tokenTv !== expectedTv) {
      return res.status(401).json({ error: "Session invalidated. Please sign in again." });
    }
    req.creatorPreferences = creatorDefaults(user);
    req.user = {
      id: user.id,
      email: user.email,
      name: user.name,
      token_version: expectedTv,
    };
    return next();
  } catch (err) {
    return next(err);
  }
}

export function requireAuthOrToken(req: Request, res: Response, next: NextFunction) {
  if (config.apiToken && safeTokenEquals(req.get("x-api-key") || "", config.apiToken)) {
    return next();
  }
  return requireAuth(req, res, next);
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (res.headersSent) return;
  const status =
    err && typeof err === "object" && "status" in err && typeof err.status === "number"
      ? err.status
      : 500;
  if (status >= 500) console.error("Server request failed", status, err instanceof Error ? err.name : "UnknownError");
  const message = status === 413 ? "Request body is too large."
    : status < 500 ? "Invalid request."
    : "An unexpected server error occurred. Please try again.";
  res.status(status).json({ error: message });
}
