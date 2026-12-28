import { randomUUID } from "node:crypto";
import { Router, type Response } from "express";
import { z } from "zod";
import { config } from "../config.js";
import {
  hashPassword,
  signToken,
  verifyDummyPassword,
  verifyPassword,
  verifyToken,
} from "../auth.js";
import {
  createUser,
  deleteUser,
  findUserByEmail,
  findUserById,
  getState,
  updateUserPassword,
  updateUserProfile,
  type UserRow,
} from "../db.js";
import { asyncHandler, authLimiter, requireAuth } from "../middleware.js";

const COOKIE = "wl_token";

const cookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: config.cookieSecure,
  path: "/",
};

function setTokenCookie(res: Response, token: string) {
  res.cookie(COOKIE, token, {
    ...cookieOptions,
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

const registerSchema = z.object({
  email: z.string().trim().toLowerCase().email("A valid email is required.").max(254),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters.")
    .max(128, "Password must be at most 128 characters."),
  name: z.string().trim().max(60).optional(),
});

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(1).max(128),
});

const profileSchema = z.object({
  name: z.string().trim().min(1).max(60).optional(),
  channel_name: z.string().trim().max(100).optional(),
  handle: z.string().trim().max(60).optional(),
  bio: z.string().trim().max(500).optional(),
  avatar_url: z.string().trim().max(500).optional(),
  avatar_color: z.string().trim().max(30).optional(),
  niche: z.string().trim().max(200).optional(),
  target_audience: z.string().trim().max(200).optional(),
  tone: z.string().trim().max(100).optional(),
  youtube_channel_id: z.string().trim().max(100).optional(),
  upload_goal: z.string().trim().max(100).optional(),
  creator_brief: z.string().trim().max(500).optional(),
  social_links: z
    .union([z.string().max(2048), z.record(z.string(), z.string().max(300))])
    .optional(),
});

const passwordSchema = z.object({
  currentPassword: z.string().min(1, "Current password is required.").max(128),
  newPassword: z
    .string()
    .min(8, "New password must be at least 8 characters.")
    .max(128, "New password must be at most 128 characters."),
});

function publicUser(row: UserRow) {
  let parsedSocial: Record<string, string> = {};
  if (row.social_links) {
    try {
      const parsed =
        typeof row.social_links === "string"
          ? JSON.parse(row.social_links)
          : row.social_links;
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        parsedSocial = parsed as Record<string, string>;
      }
    } catch {
      parsedSocial = {};
    }
  }

  return {
    id: row.id,
    email: row.email,
    name: row.name,
    channel_name: row.channel_name || "",
    handle: row.handle || "",
    bio: row.bio || "",
    avatar_url: row.avatar_url || "",
    avatar_color: row.avatar_color || "#FF6B4A",
    niche: row.niche || "",
    target_audience: row.target_audience || "",
    tone: row.tone || "",
    youtube_channel_id: row.youtube_channel_id || "",
    upload_goal: row.upload_goal || "",
    creator_brief: row.creator_brief || "",
    social_links: parsedSocial,
    created_at: row.created_at,
  };
}

const router = Router();

router.post(
  "/register",
  authLimiter,
  asyncHandler(async (req, res) => {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid input." });
    }
    const { email, password, name } = parsed.data;

    const existing = await findUserByEmail(email);
    if (existing) {
      return res.status(409).json({ error: "An account with that email already exists." });
    }

    const userId = randomUUID();
    const cleanName = name || "Creator";
    const passwordHash = await hashPassword(password);

    try {
      await createUser({
        id: userId,
        email,
        name: cleanName,
        password_hash: passwordHash,
      });
    } catch (err) {
      if (err instanceof Error && err.name === "DuplicateEmailError") {
        return res.status(409).json({ error: "An account with that email already exists." });
      }
      throw err;
    }

    const created = await findUserById(userId);
    if (!created) {
      throw new Error("Failed to load newly created user.");
    }
    setTokenCookie(res, signToken(created));
    return res.status(201).json({ user: publicUser(created) });
  })
);

router.post(
  "/login",
  authLimiter,
  asyncHandler(async (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(401).json({ error: "Invalid email or password." });
    }
    const { email, password } = parsed.data;
    const user = await findUserByEmail(email);

    if (!user) {
      await verifyDummyPassword(password);
      return res.status(401).json({ error: "Invalid email or password." });
    }
    const valid = await verifyPassword(password, user.password_hash);
    if (!valid) {
      return res.status(401).json({ error: "Invalid email or password." });
    }
    setTokenCookie(res, signToken(user));
    return res.json({ user: publicUser(user) });
  })
);

router.post("/logout", (_req, res) => {
  res.clearCookie(COOKIE, cookieOptions);
  return res.json({ ok: true });
});

/** Non-401 session probe for public pages so logged-out visits produce zero console errors. */
router.get(
  "/session",
  asyncHandler(async (req, res) => {
    const token = req.cookies?.[COOKIE];
    const payload = typeof token === "string" && token ? verifyToken(token) : null;
    if (!payload) {
      return res.json({ authenticated: false, user: null });
    }
    const user = await findUserById(payload.sub);
    if (!user || (user.token_version ?? 0) !== (payload.tv ?? 0)) {
      return res.json({ authenticated: false, user: null });
    }
    return res.json({ authenticated: true, user: publicUser(user) });
  })
);

router.get(
  "/me",
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = await findUserById(req.user!.id);
    if (!user) {
      return res.status(401).json({ error: "User no longer exists." });
    }
    return res.json({ user: publicUser(user) });
  })
);

router.put(
  "/profile",
  authLimiter,
  requireAuth,
  asyncHandler(async (req, res) => {
    const parsed = profileSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid profile data." });
    }
    const data = parsed.data;
    const updated = await updateUserProfile(req.user!.id, {
      ...data,
      social_links:
        data.social_links !== undefined
          ? typeof data.social_links === "string"
            ? data.social_links
            : JSON.stringify(data.social_links)
          : undefined,
    });
    if (!updated) {
      return res.status(404).json({ error: "User not found." });
    }
    return res.json({ user: publicUser(updated) });
  })
);

router.put(
  "/password",
  authLimiter,
  requireAuth,
  asyncHandler(async (req, res) => {
    const parsed = passwordSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid password input." });
    }
    const { currentPassword, newPassword } = parsed.data;

    const user = await findUserById(req.user!.id);
    if (!user) {
      return res.status(404).json({ error: "User not found." });
    }
    const ok = await verifyPassword(currentPassword, user.password_hash);
    if (!ok) {
      return res.status(400).json({ error: "Incorrect current password." });
    }

    const nextTv = await updateUserPassword(user.id, await hashPassword(newPassword));
    // Re-issue cookie for the current device so other sessions are revoked immediately
    setTokenCookie(res, signToken({ ...user, token_version: nextTv }));
    return res.json({ ok: true, message: "Password updated successfully." });
  })
);

router.get(
  "/export",
  authLimiter,
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = await findUserById(req.user!.id);
    if (!user) return res.status(404).json({ error: "User not found." });
    const workspace = await getState(user.id);
    res.setHeader("Content-Disposition", 'attachment; filename="wavelength-account-export.json"');
    res.setHeader("Cache-Control", "no-store");
    return res.json({
      exportedAt: new Date().toISOString(),
      profile: publicUser(user),
      workspace: workspace.state,
    });
  })
);

const deleteAccountSchema = z.object({
  password: z.string().min(1, "Enter your current password to delete your account.").max(128),
});

router.delete(
  "/account",
  authLimiter,
  requireAuth,
  asyncHandler(async (req, res) => {
    const parsed = deleteAccountSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || "Password required." });
    }
    const user = await findUserById(req.user!.id);
    if (!user) return res.status(404).json({ error: "User not found." });
    const ok = await verifyPassword(parsed.data.password, user.password_hash);
    if (!ok) return res.status(400).json({ error: "Incorrect password." });
    await deleteUser(user.id);
    res.clearCookie(COOKIE, cookieOptions);
    return res.json({ ok: true });
  })
);

export default router;
