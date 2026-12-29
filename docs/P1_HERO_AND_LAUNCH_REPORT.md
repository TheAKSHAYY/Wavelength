# Wavelength · P1 Hero, Rollout & Launch Report

**Date:** 2026-12-29  
**Live URL Checked (read-only):** `https://wavelenngth.vercel.app/`  
**Live Status:** `GET /api/health` → `200 {"ok":true,"persistence":"neon"}` · `GET /api/auth/session` → `200 {"authenticated":false,"user":null}` · `GET /sitemap.xml` → `200`  
**Local Deploy Tooling:** `vercel` CLI is `MISSING` on this machine; production deploys from GitHub `origin/main` (`https://github.com/TheAKSHAYY/Wavelength.git`).

> **Note:** No commits, pushes, deployments, live DB changes, or hero video edits were performed before explicit user confirmation.

---

## P1.1 — Hero Video Transfer Size, First Paint & Motion Stability *(Measured Before Optimizing)*

### Static Asset Inventory (`public/covers/`)
| File | Disk Size |
| --- | ---: |
| `solar-flight.webm` *(Dashboard studio hero video)* | **2,982.7 KB** (`2.91 MB`) |
| `scarf-frames.webp` | `238.9 KB` |
| `studio-objects.webp` | `224.1 KB` |
| `bareilly-dusk.webp` | `187.6 KB` |
| `blue-hour.webp` | `164.2 KB` |
| `bareilly-phone.webp` | `134.8 KB` |
| `solar-drift.webp` *(poster fallback)* | `131.4 KB` |
| `blue-hour.avif` | `90.1 KB` |
| `travel.webp` / `food.webp` / `finance.webp` / `tech.webp` | `72.6` / `70.9` / `62.2` / `34.9 KB` |

### Localhost Lab Measurements *(Headless Chrome, cache disabled, NOT real-user field data)*
| View | Mode | FCP | LCP | CLS | Requests | Transfer |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Landing `/` | Normal motion | `1,040 ms` | `1,400 ms` | **`0`** | `16` | **`848 KB`** *(top: `bareilly-phone.webp` `135 KB`, `blue-hour.avif` `90 KB`)* |
| Landing `/` | `prefers-reduced-motion: reduce` | `528 ms` | `768 ms` | **`0`** | `16` | **`848 KB`** |
| Dashboard `/` *(new user setup)* | Normal motion | `364 ms` | `1,036 ms` | **`0`** | `18` | `1,013 KB` |
| Dashboard `/` *(new user setup)* | `prefers-reduced-motion: reduce` | `1,276 ms` | `1,340 ms` | **`0`** | `10` | `634 KB` |
| Dashboard `/` *(signed-in studio hero, prior `master-audit.mjs`)* | Normal motion | `152 ms` | `784 ms` | `0.0016` | `27` | **`3,954 KB`** *(dominated by `solar-flight.webm`)* |

**Key takeaway:** The public landing page does **not** download `solar-flight.webm` and already hits `CLS 0`, `LCP 1.4s`, `848 KB`. The `2.91 MB` video only loads on the **authenticated studio hero** (and `Sunset.tsx` already skips autoplay under `prefers-reduced-motion: reduce`, `Save-Data`, `2g`, and `slow-2g`).

**Recommended next optimization (preserving sunset, moving scarf & reduced-motion):** Install `ffmpeg` (currently `MISSING` on this PC) and re-encode `public/covers/solar-flight.webm` targeting `< 600–800 KB`:
```powershell
ffmpeg -i public/covers/solar-flight.webm -c:v libvpx-vp9 -crf 36 -b:v 0 -an -vf "scale=1280:-2" -row-mt 1 public/covers/solar-flight-opt.webm
```
Compare visual fidelity side-by-side before replacing `solar-flight.webm`.

---

## P1.2 — First-Use Creator Study Protocol *(5 Willing Creators — Pending Human Run)*

| Field | Setup |
| --- | --- |
| Participants | 5 creators (mix of Hindi, Hinglish, English; at least 2 phone-first beginners) |
| Seed prompt | *"Phone se Bareilly ko cinematic kaise dikhaun?"* (Hinglish, Beginner audience) |
| Tasks | 1) Sign up & finish or skip setup · 2) Open Idea to Video & finish Discover → Package → Write → Produce → Publish · 3) Export `.md` plan + 1280×720 thumbnail · 4) Close tab, reopen, resume unaided |
| Metrics to record | Time to first usable plan (min) · Drop-off/confusion points · Unaided resume (`yes/no`) · Whether AI outage/manual path felt understandable |

*(Not executed — requires real human sessions.)*

---

## P1.3 — Multi-Instance Rate Limits, Backup Restoration & Privacy Copy Review

1. **Multi-instance rate limits:**
   - **Per-user daily AI quotas (`wavelength.ai_usage`):** Already persistent & atomic in Neon Postgres (`30 text / 5 images / 150,000 tokens` per day, `00:00 UTC` reset, included in `62636a2`).
   - **Per-minute request limiters (`server/middleware.ts`):** `authLimiter` (20/min), `aiLimiter` (45/min), `imageLimiter` (15/min), `exportLimiter` (30/min), `stateLimiter` (120/min), `analyticsLimiter` (20/min), `suggestLimiter` (30/min) are still **in-memory per serverless instance**. Before scaling beyond low-to-moderate traffic, attach a Redis/Upstash store (or Postgres token bucket) to `express-rate-limit`.
2. **Isolated Neon backup & restore drill (to run before wider rollout):**
   - Enable Neon Point-in-Time Restore (PITR) retention on the production branch.
   - Take a `pg_dump` or create a temporary Neon restore branch (never test on prod).
   - Point a local/staging instance's `DATABASE_URL` at the isolated branch; verify `GET /api/health` returns `persistence: "neon"`, row counts match across `wavelength.users`, `wavelength.workspaces`, and `wavelength.ai_usage`, and a test user can sign in and read their workspace.
   - Delete the temporary restore branch after recording the drill date.
3. **Privacy & Terms copy (`src/pages/LegalPage.tsx`):**
   - Line `85`: Still placeholder — needs **real legal entity name, postal/jurisdiction notice, and privacy contact email**.
   - Line `120`: Still placeholder — needs **operator identity, governing law, age eligibility notice, and support contact details** (counsel-reviewed).

---

## P1.4 — Deferred Scope *(Preserved)*
Paid plans, new AI providers, automatic YouTube publishing, and extra analytics dashboards remain deferred until the core flow is verified with real creators.

---

## Current Release / Launch Readiness
- **Already live at `https://wavelenngth.vercel.app/`** on Neon Postgres (`ok: true`, `/api/auth/session` `200`, `/sitemap.xml` `200`).
- **Pending local verified changes ready to commit & push to `origin/main` (auto-deploys on Vercel if connected):**
  - P0.1–P0.5 fixes (`store.tsx`, `WorkflowPage.tsx`, `videoPlan.ts`, `project.ts`, `export.ts`, `PackagingPage.tsx`) + tests (`videoPlan.test.ts`, `redesignRegressions.test.ts`, `creatorBrain.test.ts`) + `global.css` smooth animations + `docs/ANTIGRAVITY_P0_RESULTS.md`.
  - Unrelated files preserved untouched: `D work/wavelength-functional.jsx`, `AGENTS.md`, `docs/ANTIGRAVITY_NEXT_TASKS.md`, `docs/ANTIGRAVITY_STUDIO_REDESIGN.md`.
- **Verification before launch:** `typecheck` `0`, `lint` `0`, `test -- --maxWorkers=1` `27/27 (141 passed | 18 skipped)`, `build` `0`, `test:e2e` `13/13`, `verify-next-p0.mjs` `10/10`.
