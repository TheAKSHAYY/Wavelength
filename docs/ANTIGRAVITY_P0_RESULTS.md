# Wavelength · Antigravity P0 Results

**Starting Commit:** `62636a2` (`Guide video projects through five stages, personalize drafts and reserve AI fallback time`)  
**Branch:** `main...origin/main` (no commits, pushes, or deployments performed)  
**Environment:** Isolated disposable local SQLite DB, synthetic test accounts (`alice-p0@example.test`, `bob-p0@example.test`), mocked AI providers for browser checks, real local Sharp for JPEG export. No production data, secrets, auth policy, or DB schemas were modified.

**Preserved Existing Work (untouched):**
- `D work/wavelength-functional.jsx`
- `?? AGENTS.md`
- `?? docs/ANTIGRAVITY_NEXT_TASKS.md`
- `?? docs/ANTIGRAVITY_STUDIO_REDESIGN.md`
- Pre-pass CSS motion rules in `src/styles/global.css` (from prior turn, kept intact and verified clean under build & E2E)

---

## Executive Summary

All 5 P0 tasks in `docs/ANTIGRAVITY_NEXT_TASKS.md` were audited against commit `62636a2`. **5 real defects/hardening gaps** were reproduced and fixed with minimal, reversible patches, covered by unit and live headless Chrome/Sharp regression checks:

1. **P0.1 (`src/lib/store.tsx`):** Typing edit `B` while save `A` was in flight dropped `B` and falsely marked it `"Saved"` when `A` returned. Fixed with monotonic revision tracking (`editRevRef`, `savedRevRef`), automatic follow-up flush in `finally` (via `persistStateRef` for React Compiler compliance), and `sessionEpochRef` cross-account isolation.
2. **P0.2 (`src/pages/WorkflowPage.tsx`, `src/lib/videoPlan.ts`, `src/lib/project.ts`):**
   - `<PlanAssistant key={step + proj.updatedAt}>` unmounted on every keystroke, aborting active AI requests and wiping `choices` / `dismissed[]`. Fixed to `key={`${proj.id}:${step}`}`.
   - Empty `longFormScript` drafts masked valid saved Short timelines in `buildShots()` and inflated `calculateProjectProgress()`. Fixed with `hasScriptContent()` and Short fallback.
   - `exportPack()` dumped unlabelled script text. Added `formatScriptMarkdown()` exporting labeled `### Hook`, `### Intro`, scene headings, visual cues, and `### Closing line`.
   - Empty stages could display Approved checkmarks if cleared later. Added `hasStageContent()` guard on nav badges and `Approve & continue` button (keeping `Skip` enabled).
3. **P0.3 (`server/services/aiProvider.ts` — verified; `server/__tests__/redesignRegressions.test.ts`):** Existing Retry-After 10s honoring, backup deadline reservation (`providerDeadline`), abort cancellation, and error hygiene verified intact; added unit test for backup deadline reservation.
4. **P0.4 (`server/__tests__/creatorBrain.test.ts`):** Existing `creatorBrain` and `creatorPreferences` guards verified intact; added two-profile regression test on `"Phone se Bareilly ko cinematic kaise dikhaun?"` covering Hinglish/Hindi/English directions, project overrides, `preferredVocab` / `avoidPhrases`, `creatorLearning: false`, `clearedAt`, and zero account ID / email / raw history leakage.
5. **P0.5 (`src/pages/PackagingPage.tsx`, `server/routes/export.ts`):**
   - Corrupt PNGs with readable headers crashed `/api/export/thumbnail` with HTTP `500` (`libpng read error`). Wrapped Sharp decode/composite in `try/catch` to return clean HTTP `400`.
   - Restored browser-cached photos now also show an explicit device-local notice on reload.
   - All 4 free templates (`split-left`, `impact-corner`, `top-banner`, `pill-pop`) verified exporting genuine `1280×720` JPEGs with Hindi Devanagari text (`"बरेली रात में फ़ोन से"`, badge `"सिनेमैटिक गाइड"`) and `GEMINI_API_KEY=""`.

---

## Per-Task Breakdown, Before/After & Rollback

### P0.1 — Prevent lost edits & verify account isolation
- **Files changed:** `src/lib/store.tsx`
- **Reproduction:** Delay first `PUT /api/state` by >800ms. Type `EDIT-A`, wait for PUT to start, change input to `EDIT-B`, wait past the 500ms debounce, then release `EDIT-A`.
- **Before:** `if (inFlightSaveRef.current) return;` dropped `EDIT-B`; when `EDIT-A` resolved, `dirtyRef.current = false` and `setSaveStatus("saved")` masked the lost edit. Late responses had no session epoch guard across logout/account switch.
- **After:** `editRevRef` tracks every mutation. If `editRevRef.current > sentRev` when `EDIT-A` resolves, `dirtyRef` stays `true`, status stays `"saving"`, and `persistStateRef.current` flushes `EDIT-B` immediately with zero extra keystrokes. `sessionEpochRef` drops stale responses across `loadUserState`, `reloadState`, `resolveConflictUseServer`, `logout`, and `auth:expired`. `logout` skips racing PUTs when a save is in flight or conflict is unresolved and clears conflict state.
- **Verification (Local live Chrome CDP + SQLite):** `verify-next-p0.mjs` passed: `puts=2`, persisted topic `"Phone se Bareilly EDIT-B"`, Account B sees `0` projects. Existing 409 conflict & offline retry behavior preserved.
- **Rollback:** `git checkout -- src/lib/store.tsx`

### P0.2 — Make the planner clear from start to export
- **Files changed:** `src/pages/WorkflowPage.tsx`, `src/lib/videoPlan.ts`, `src/lib/project.ts`, `src/lib/__tests__/videoPlan.test.ts`
- **Reproduction:**
  1. Start `Suggest 3 angles`, edit topic while pending, or click `Avoid this on retry` and edit topic -> `PlanAssistant` remounted because `key={step + proj.updatedAt}`.
  2. Create a project with empty `longFormScript` + valid saved Short timeline -> `buildShots()` produced `[]` and progress bar falsely counted `Long-Form Script` complete.
  3. Export Markdown -> missing `### Hook`, `### Intro`, scene headings, visual cues, and `### Closing line`.
  4. Clear a previously approved stage -> Approved checkmark stayed visible.
- **Before / After:**
  - `PlanAssistant` now uses `key={`${proj.id}:${step}`}` so typing keeps live requests alive and preserves `choices` and temporary `dismissed[]` (`avoidRepeating`), while switching projects cleanly remounts & aborts.
  - `buildShots()` falls back to `short.timeline` when `deriveShotsFromScript(script)` is empty; `hasScriptContent()` powers both `WorkflowPage` approval gating and `calculateProjectProgress()`.
  - `formatScriptMarkdown()` exports labeled sections matching the visible plan (or `### Short script` when only a Short exists).
- **Verification:** `videoPlan.test.ts` passes (unit tests for empty draft + Short, progress %, labeled Markdown); `verify-next-p0.mjs` confirmed live topic editing keeps `PlanAssistant` pending, `avoidRepeating` persists across edits, Short shots populate despite empty long-form draft, and `360 / 390 / 768 / 1440px` fit with `0` horizontal overflow in both dark and light modes.
- **Rollback:** `git checkout -- src/pages/WorkflowPage.tsx src/lib/videoPlan.ts src/lib/project.ts src/lib/__tests__/videoPlan.test.ts`

### P0.3 — Make AI failures recoverable
- **Files changed:** `server/__tests__/redesignRegressions.test.ts` (production code in `server/services/aiProvider.ts`, `server/routes/generate.ts`, `src/lib/client.ts`, `src/components/PlanAssistant.tsx` already handled core requirements and stayed intact).
- **Verification:**
  - **Simulated / Unit tests:** Fake-timer `Retry-After: 10s` wait & insufficient-budget skip (`redesignRegressions.test.ts`), abort cancellation, zero secret/env leaks, malformed vs incomplete parse classification, and new `providerDeadline` backup-reserve test (reserves ≥4s for configured backup while giving primary >15s of a 28s budget). Multi-provider failover (`Gemini 429 → Groq` + all-fail `AIUnavailableError`) passes in `launchReadinessAndGuard.test.ts`.
  - **Simulated Browser (CDP Fetch mock):** `429` in `PlanAssistant` showed `"AI request limit reached. Keep editing or try again later."` with zero provider leaks.
- **Rollback:** `git checkout -- server/__tests__/redesignRegressions.test.ts`

### P0.4 — Check Creator Brain against real creator choices
- **Files changed:** `server/__tests__/creatorBrain.test.ts` (production logic already sound and stayed intact).
- **Verification (Prompt/unit tests — NOT live generated output quality):**
  - Added synthetic two-profile comparison on `"Phone se Bareilly ko cinematic kaise dikhaun?"`: distinct audiences/tones/overrides (`College beginners` vs `Weekend travellers`), `preferredVocab` / `avoidPhrases`, `creatorLearning: false`, `clearedAt`, language directions (`English`, `Hindi` Devanagari, `Hinglish` Roman letters), and assertions confirming zero account IDs, emails, or raw saved titles enter `tailorPrompt()`.
- **Rollback:** `git checkout -- server/__tests__/creatorBrain.test.ts`

### P0.5 — Confirm the free thumbnail path
- **Files changed:** `server/routes/export.ts`, `src/pages/PackagingPage.tsx`
- **Reproduction:** Uploading/sending a corrupt PNG with readable header triggered `libpng read error` HTTP `500` in Sharp composite. Reloading a cached IndexedDB cover photo restored the image silently without repeating the device-local reminder.
- **Before / After:**
  - `server/routes/export.ts` catches Sharp decode/composite errors and returns clean HTTP `400` (`"Unable to decode this image. Try another JPG, PNG or WebP."`).
  - `PackagingPage.tsx` displays `"Photo restored from this browser for this account (device-local only — export JPEG before switching devices)."` when restored from IndexedDB.
- **Verification (Local Sharp + Chrome, `GEMINI_API_KEY=""`):**
  - Corrupt PNG → **`status=400`** (no longer `500`).
  - All 4 templates exported real verified `1280×720` JPEGs via `sharp(buf).metadata()`:
    - `split-left`: `status=200`, `1280×720`, `96,175` base64 chars, `dimOk=true`
    - `impact-corner`: `status=200`, `1280×720`, `94,887` base64 chars, `dimOk=true`
    - `top-banner`: `status=200`, `1280×720`, `84,979` base64 chars, `dimOk=true`
    - `pill-pop`: `status=200`, `1280×720`, `87,015` base64 chars, `dimOk=true`
  - Visually inspected `export-split-left-hindi.jpg` and `export-top-banner-hindi.jpg`: crisp Devanagari shaping, intact matras & `फ़` nukta, zero badge overlap.
- **Rollback:** `git checkout -- server/routes/export.ts src/pages/PackagingPage.tsx`

---

## Command Results (Latest Clean Run)

| Command | Mode | Result |
| --- | --- | --- |
| `npm run typecheck` | Local static | **PASS** (`exit 0`, 3 tsconfigs) |
| `npm run lint` | Local static | **PASS** (`exit 0`, `0` errors, `0` warnings) |
| `npm test -- --maxWorkers=2` | Unit / PGlite | **Hit 1 transient native V8 worker OOM (`Zone`)** on earlier run (`26/27` files, `140 passed \| 18 skipped`, `0` assertion failures) |
| `npm test -- --maxWorkers=1` | Unit / PGlite | **PASS** (`27/27` files, **`141 passed \| 18 skipped (159)`**, `37.54s`) |
| `npm run build` | Production build | **PASS** (`exit 0`, `22.30s`) |
| `npm run test:e2e` | Local Chrome CDP + SQLite + Sharp | **PASS** (**`13/13` passed**; `0` public console errors, `0` `>=400` requests, Fast 3G `3154ms`, Slow 4G `1416ms`, `320px` overflow `0`) |
| `verify-next-p0.mjs` (scratch) | Local Chrome CDP + SQLite + Sharp (mocked AI) | **PASS** (**`10/10` passed**; delayed save A→B auto-flush, isolation, `PlanAssistant` live edit, `avoidRepeating`, `429` error hygiene, `360/390/768/1440` dark+light `0` overflow, empty-script Short fallback, corrupt PNG `400`, all 4 `1280×720` Hindi JPEGs) |

### Skipped Checks (18 tests) & Why
- **18 live AI tests (`RUN_LIVE_AI_TESTS`):** Skipped in this pass to avoid spending provider quota without fresh authorization. In the prior authorized run (`2026-12-28`), `6/18` passed live (incl. real `Gemini 503 → OpenAI` failover), `11/18` hit live provider `503`/`429 QUOTA_EXHAUSTED` cleanly with zero mock fallback, and `1/18` stale `10`-vs-`6` title expectation was fixed. **Live output quality across English, Hindi, and Hinglish remains partially verified / unverified until quota resets.**
- **Separate access required for:** live Neon Postgres `DATABASE_URL` deployment checks, real physical phones (iOS/Android), VoiceOver/NVDA manual screen-reader walkthrough, and real-user field Core Web Vitals.

### Screenshots Reviewed (outside repo, artifact folder)
- `C:/Users/Pc/.gemini/antigravity/brain/1a8d7f9b-7d98-4767-a230-4809908e1163/screenshots/next-p0/workflow-dark-360.png` (clean mobile 5-stage grid, zero overflow)
- `C:/Users/Pc/.gemini/antigravity/brain/1a8d7f9b-7d98-4767-a230-4809908e1163/screenshots/next-p0/workflow-light-1440.png` (clean floating active pill, visible 429 recovery message, zero crescent corner)
- `C:/Users/Pc/.gemini/antigravity/brain/1a8d7f9b-7d98-4767-a230-4809908e1163/screenshots/next-p0/packaging-free-hindi-1440.png` (Hindi preview, real `0:30` badge, `"Custom headline kept safe"`)
- `C:/Users/Pc/.gemini/antigravity/brain/1a8d7f9b-7d98-4767-a230-4809908e1163/screenshots/next-p0/export-split-left-hindi.jpg` (real exported `1280×720` JPEG, intact Devanagari matras)
- `C:/Users/Pc/.gemini/antigravity/brain/1a8d7f9b-7d98-4767-a230-4809908e1163/screenshots/next-p0/export-top-banner-hindi.jpg` (real exported `1280×720` JPEG, zero badge overlap)

---

## Remaining Risks & Open Notes
1. **Vitest worker memory on Windows (`--maxWorkers=2`):** One transient V8 native `Zone` OOM occurred when `neon.test.ts` (PGlite) ran alongside parallel workers. `--maxWorkers=1` runs cleanly (`27/27`, `141 passed`).
2. **External launch items (unchanged / out of P0 scope):** Neon `DATABASE_URL` live verification, `LegalPage.tsx` real operator identity/email/governing law, `public/covers/solar-flight.webm` (`2.91 MB`, awaiting `ffmpeg`), Sentry/monitoring, and backup/PITR restore drill.
3. **P1 Backlog:** Left untouched per instructions — stopped after P0 for owner review.
