import { readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { Router, type NextFunction, type Request, type Response } from "express";
import { z } from "zod";
import { asyncHandler } from "../middleware.js";

export type ReadinessStatus = "PASS" | "PARTIAL" | "FAIL" | "BLOCKED" | "PENDING";

export interface ReadinessItem {
  id: string;
  category: string;
  title: string;
  status: ReadinessStatus;
  evidence: string;
  notes: string;
  owner: string;
  updatedAt: string;
}

export interface ReadinessDocument {
  project: string;
  updatedAt: string;
  auditScope: string;
  categories: string[];
  items: ReadinessItem[];
}

export interface CategoryProgress {
  category: string;
  total: number;
  passed: number;
  partial: number;
  failed: number;
  blocked: number;
  pending: number;
  percent: number;
}

export interface ReadinessSummary {
  total: number;
  passed: number;
  partial: number;
  failed: number;
  blocked: number;
  pending: number;
  overallPercent: number;
  verdict: "GO" | "NO-GO";
  verdictReason: string;
  categories: CategoryProgress[];
}

const JSON_PATH = resolve(process.cwd(), "docs", "launch-readiness.json");
const MD_PATH = resolve(process.cwd(), "LAUNCH_READINESS.md");

const statusSchema = z.enum(["PASS", "PARTIAL", "FAIL", "BLOCKED", "PENDING"]);

const updateItemSchema = z.object({
  status: statusSchema.optional(),
  evidence: z.string().max(2000).optional(),
  notes: z.string().max(2000).optional(),
  owner: z.string().trim().max(80).optional(),
});

export function isLoopbackAddress(addr: string | undefined): boolean {
  if (!addr) return false;
  const lower = addr.toLowerCase();
  return lower === "127.0.0.1" || lower === "::1" || lower === "::ffff:127.0.0.1";
}

function requireLoopback(req: Request, res: Response, next: NextFunction) {
  const remote = req.socket?.remoteAddress;
  if (!isLoopbackAddress(remote)) {
    return res.status(403).json({ error: "Developer dashboard is restricted to localhost." });
  }
  return next();
}

export function computeReadinessSummary(doc: ReadinessDocument): ReadinessSummary {
  const counts = { passed: 0, partial: 0, failed: 0, blocked: 0, pending: 0 };
  const byCat = new Map<string, ReadinessItem[]>();
  for (const cat of doc.categories) byCat.set(cat, []);
  for (const item of doc.items) {
    if (item.status === "PASS") counts.passed += 1;
    else if (item.status === "PARTIAL") counts.partial += 1;
    else if (item.status === "FAIL") counts.failed += 1;
    else if (item.status === "BLOCKED") counts.blocked += 1;
    else counts.pending += 1;

    const list = byCat.get(item.category) || [];
    list.push(item);
    byCat.set(item.category, list);
  }

  const total = doc.items.length;
  const overallPercent = total > 0 ? Math.round((counts.passed / total) * 100) : 0;

  let verdict: "GO" | "NO-GO" = "NO-GO";
  let verdictReason = "";
  if (total === 0) {
    verdictReason = "No audit items loaded.";
  } else if (counts.failed > 0) {
    verdictReason = `${counts.failed} item${counts.failed > 1 ? "s" : ""} failing verification.`;
  } else if (counts.blocked > 0) {
    verdictReason = `${counts.blocked} item${counts.blocked > 1 ? "s" : ""} blocked by external prerequisites.`;
  } else if (counts.partial > 0 || counts.pending > 0) {
    const remaining = counts.partial + counts.pending;
    verdictReason = `${remaining} item${remaining > 1 ? "s" : ""} still partial or pending verification.`;
  } else {
    verdict = "GO";
    verdictReason = "All checklist items verified PASS.";
  }

  const categories: CategoryProgress[] = Array.from(byCat.entries()).map(([category, items]) => {
    const c = { passed: 0, partial: 0, failed: 0, blocked: 0, pending: 0 };
    for (const item of items) {
      if (item.status === "PASS") c.passed += 1;
      else if (item.status === "PARTIAL") c.partial += 1;
      else if (item.status === "FAIL") c.failed += 1;
      else if (item.status === "BLOCKED") c.blocked += 1;
      else c.pending += 1;
    }
    return {
      category,
      total: items.length,
      ...c,
      percent: items.length > 0 ? Math.round((c.passed / items.length) * 100) : 0,
    };
  });

  return {
    total,
    ...counts,
    overallPercent,
    verdict,
    verdictReason,
    categories,
  };
}

function escapeCell(text: string): string {
  return (text || "—").replace(/\|/g, "\\|").replace(/\r?\n/g, " ").trim() || "—";
}

export function renderLaunchReadinessMarkdown(doc: ReadinessDocument): string {
  const s = computeReadinessSummary(doc);
  const lines: string[] = [
    `# ${doc.project} — Production Launch Readiness`,
    "",
    `> **Verdict:** **${s.verdict}** — ${s.verdictReason}`,
    `> **Last updated:** ${doc.updatedAt}`,
    `> **Source of truth:** \`docs/launch-readiness.json\` (synced by dev dashboard \`/dev/readiness\`)`,
    `> **Agent coordination:** See [AGENTS.md](./AGENTS.md)`,
    "",
    "## Overall Status",
    "",
    "| Metric | Value |",
    "| --- | --- |",
    `| GO / NO-GO | **${s.verdict}** |`,
    `| Total Items | ${s.total} |`,
    `| PASS | ${s.passed} |`,
    `| PARTIAL | ${s.partial} |`,
    `| FAIL | ${s.failed} |`,
    `| BLOCKED | ${s.blocked} |`,
    `| PENDING | ${s.pending} |`,
    `| Full Pass Rate | ${s.overallPercent}% |`,
    "",
    `_${doc.auditScope}_`,
    "",
    "## Category Progress",
    "",
    "| Category | Pass | Partial | Fail | Blocked | Pending | Progress |",
    "| --- | :---: | :---: | :---: | :---: | :---: | :---: |",
    ...s.categories.map(
      (c) =>
        `| ${c.category} | ${c.passed}/${c.total} | ${c.partial} | ${c.failed} | ${c.blocked} | ${c.pending} | ${c.percent}% |`
    ),
    "",
    "## Checklist & Evidence",
    "",
  ];

  for (const cat of doc.categories) {
    const items = doc.items.filter((i) => i.category === cat);
    lines.push(`### ${cat}`, "");
    lines.push("| Status | Item | Evidence | Notes | Updated |");
    lines.push("| :---: | --- | --- | --- | --- |");
    for (const item of items) {
      lines.push(
        `| **${item.status}** | ${escapeCell(item.title)} | ${escapeCell(item.evidence)} | ${escapeCell(item.notes)} | ${item.updatedAt.slice(0, 10)} |`
      );
    }
    lines.push("");
  }

  lines.push(
    "## Policy",
    "",
    "- Untested items are **never** marked `PASS`.",
    "- `GO` requires 100% of items marked `PASS` with recorded verification evidence.",
    "- Edit statuses interactively in the dev-only dashboard at `/dev/readiness` (disabled in production builds and non-loopback requests).",
    ""
  );

  return lines.join("\n");
}

async function readDoc(): Promise<ReadinessDocument> {
  const raw = await readFile(JSON_PATH, "utf8");
  return JSON.parse(raw) as ReadinessDocument;
}

async function persistDoc(doc: ReadinessDocument): Promise<void> {
  await mkdir(dirname(JSON_PATH), { recursive: true });
  await writeFile(JSON_PATH, JSON.stringify(doc, null, 2) + "\n", "utf8");
  await writeFile(MD_PATH, renderLaunchReadinessMarkdown(doc), "utf8");
}

const router = Router();
router.use(requireLoopback);

router.get(
  "/",
  asyncHandler(async (_req, res) => {
    const doc = await readDoc();
    return res.json({ doc, summary: computeReadinessSummary(doc) });
  })
);

router.patch(
  "/items/:id",
  asyncHandler(async (req, res) => {
    const parsed = updateItemSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid update payload." });
    }
    const doc = await readDoc();
    const target = doc.items.find((i) => i.id === req.params.id);
    if (!target) {
      return res.status(404).json({ error: "Checklist item not found." });
    }

    const now = new Date().toISOString();
    if (parsed.data.status !== undefined) target.status = parsed.data.status;
    if (parsed.data.evidence !== undefined) target.evidence = parsed.data.evidence;
    if (parsed.data.notes !== undefined) target.notes = parsed.data.notes;
    if (parsed.data.owner !== undefined) target.owner = parsed.data.owner;
    target.updatedAt = now;
    doc.updatedAt = now;

    await persistDoc(doc);
    return res.json({ doc, summary: computeReadinessSummary(doc), updatedItem: target });
  })
);

export default router;
