import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { windowStore } from "../services/requestWindow.js";
import { z } from "zod";

const schema = z.object({
  event: z.enum(["enabled", "client_error", "plan_started", "plan_export_clicked",
    "lcp_under_2500", "lcp_2500_4000", "lcp_over_4000"]),
}).strict();

const router = Router();
router.post("/", rateLimit({ ...windowStore("diagnostics"), windowMs: 60000, limit: 30, legacyHeaders: false }), (req, res) => {
  const result = schema.safeParse(req.body);
  if (!result.success) return res.sendStatus(400);
  // Treat client events as untrusted observations. Never include the request or user.
  const log = result.data.event === "client_error" ? console.warn : console.info;
  log(JSON.stringify({ type: "studio_event", event: result.data.event }));
  return res.sendStatus(204);
});

export default router;
