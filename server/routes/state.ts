import { Router } from "express";
import { z } from "zod";
import { StateConflictError, getState, setState } from "../db.js";
import { asyncHandler, requireAuth, stateLimiter } from "../middleware.js";

const MAX_STATE_BYTES = 2 * 1024 * 1024; // 2 MB

const putStateSchema = z.object({
  state: z.record(z.string(), z.unknown()),
  version: z.number().int().min(0).optional(),
});

const router = Router();
router.use(stateLimiter, requireAuth);

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const { state, version } = await getState(req.user!.id);
    return res.json({ state, version });
  })
);

router.put(
  "/",
  asyncHandler(async (req, res) => {
    const parsed = putStateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Expected { state: object, version?: number }." });
    }
    const json = JSON.stringify(parsed.data.state);
    if (Buffer.byteLength(json, "utf8") > MAX_STATE_BYTES) {
      return res.status(413).json({
        error: "Workspace data exceeds the 2 MB save limit. Remove oversized embedded media and try again.",
      });
    }
    try {
      const version = await setState(req.user!.id, json, parsed.data.version);
      return res.json({ ok: true, version });
    } catch (err) {
      if (err instanceof StateConflictError) {
        return res.status(409).json({
          error: err.message,
          currentVersion: err.currentVersion,
        });
      }
      throw err;
    }
  })
);

export default router;
