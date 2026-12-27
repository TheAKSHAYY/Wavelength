# Wavelength — YouTube Creator Studio

Full-stack pre-production workspace for YouTube creators:

- **Shorts Studio** — Two-stage AI strategy → production pipeline for 15–60s 9:16 blueprints, hook variants, safe-zone preview, and smooth `requestAnimationFrame` teleprompter (English, Hindi, Hinglish).
- **Title & Thumbnail Studio** — 10 psychological title frameworks, domain-aware thumbnail concept briefs, live desktop/mobile YouTube feed preview, and SSRF-safe server-composited 1280×720 JPEG export via Sharp.
- **Script Studio** — Outline and full-narration long-form scripts with word count, duration estimation, Markdown export, and teleprompter mode.
- **Topic Research & AI Copilot** — Server-owned YouTube market research overview and multi-turn creator strategist chat.
- **Projects Pipeline, Calendar & Analytics** — Optimistic-concurrency workspace persistence plus real YouTube Data API recent-uploads charting when configured.

## Stack

| Layer | Technology |
|---|---|
| Frontend | React 18, TypeScript, Vite 6, React Router 7, Tailwind CSS 3, Recharts, Framer Motion |
| Backend | Node.js, Express 4, Zod validation, Sharp image compositing |
| Auth | Async `scrypt` password hashing, HS256 JWT in `httpOnly` cookie (`wl_token`) with `token_version` revocation |
| Persistence | SQLite (`node:sqlite` with WAL + `foreign_keys = ON`) locally/Docker, Supabase Postgres (hardened RLS) for Vercel |
| AI Providers | Google Gemini (header key), Groq, OpenRouter, OpenAI / local Ollama — explicit HTTP 503 if unconfigured or exhausted |

## Quick Start

```bash
cp .env.example .env
# Fill in at least one AI key (e.g. GEMINI_API_KEY) and set JWT_SECRET for production.
npm install
npm run seed:dev   # optional local dev account (admin@wavelength.local / password123)
npm run dev        # starts Express API (:4180) + Vite client (:5173)
```

## Docker Compose

```bash
cp .env.example .env
# Set JWT_SECRET to >= 32 random chars (required when NODE_ENV=production)
docker compose up --build
# Served at http://localhost:8080 (Nginx proxies /api/ -> server:4180)
```

## Scripts

- `npm run dev` — Run backend + frontend concurrently
- `npm run typecheck` — TypeScript check across client, Vite config, and server
- `npm run lint` — ESLint check
- `npm test` — Deterministic offline unit & hardening test suite (CI-safe)
- `RUN_LIVE_AI_TESTS=1 npm test` — Opt-in live AI evaluation tests (requires funded API keys)
- `npm run build` — Compile server (`server/dist`) and client (`dist`)
