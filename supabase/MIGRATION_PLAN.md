# Wavelength Supabase / Postgres Migration Plan (Reviewable)

> **Status:** Drafted locally for review only. **No live database changes were executed**, and no credentials were created.

## 1. Current Production Storage Model
Wavelength's Express backend (`server/db.ts`) connects using `SUPABASE_SERVICE_ROLE_KEY` exclusively (bypassing RLS) and keeps all client requests behind `httpOnly` JWT cookie auth (`token_version` verified on every request).

| Table | Purpose | Access Rule |
|---|---|---|
| `public.users` | Account identity, `password_hash` (`scrypt`), `token_version`, persona fields | RLS enabled · **0 grants** to `PUBLIC`, `anon`, `authenticated` |
| `public.kv` | Per-user workspace JSON blob (`key = 'app'`, optimistic concurrency `version`) | RLS enabled · **0 grants** to `PUBLIC`, `anon`, `authenticated` |

### Concurrency Hardening Applied in Code (`server/db.ts`)
Replaced the previous read-then-upsert `setState()` race with atomic conditional writes:
- Initial insert (`expectedVersion === 0`): `INSERT` catching Postgres `23505` → `409 StateConflictError`.
- Updates (`expectedVersion > 0`): `UPDATE ... WHERE user_id = ? AND key = 'app' AND version = expectedVersion` returning updated `version` (0 rows → `409 StateConflictError`).

## 2. Additive Migration (`supabase/migrations/20261225000001_wavelength_hardening_and_norm.sql`)
1. Safely ensures `users.token_version`, `users.updated_at`, and `kv.version` exist.
2. Drops redundant duplicate indexes (`idx_users_email` duplicated `UNIQUE(email)`; `idx_kv_user_id` duplicated PK leading column `user_id`).
3. Adds `public.wavelength_set_updated_at()` (`SECURITY INVOKER`, `SET search_path = ''`, `EXECUTE` revoked from `PUBLIC`/`anon`/`authenticated`).
4. Creates **additive** normalized tables (does **not** alter or delete `public.kv` data):
   - `public.projects` (`user_id` FK `ON DELETE CASCADE`, `CHECK` constraints, `idx_projects_user_updated`)
   - `public.channel_voice_profiles` (ready for future voice calibration samples)
5. Enables RLS and revokes `ALL` privileges from `PUBLIC`, `anon`, and `authenticated` across all 4 tables.

## 3. Environment Variables Required (Values stay in `.env` / Host Secrets)

| Variable | Where Needed | Purpose |
|---|---|---|
| `SUPABASE_URL` | Backend / Vercel | Project URL for `supabase-js` client |
| `SUPABASE_SERVICE_ROLE_KEY` | Backend / Vercel **only** | Service role key (never expose to `VITE_*`!) |
| `JWT_SECRET` | Backend / Vercel | Random secret ≥32 chars (`assertProductionConfig()` enforces in prod) |
| `COOKIE_SECURE` | Backend / Vercel | `true` in production HTTPS |
| `CORS_ORIGIN` | Backend / Vercel | Comma-separated allowed origins |
| `PUBLIC_APP_URL` | Backend / Vercel | Canonical public origin |
| `AI_PROVIDER` | Backend / Vercel | Optional override: `gemini` \| `freellmapi` \| `groq` \| `openrouter` \| `openai` |
| `FREELLMAPI_API_KEY` | Backend (optional) | Unified key for local/self-hosted FreeLLMAPI |
| `FREELLMAPI_BASE_URL` | Backend (optional) | Defaults to `http://localhost:3001/v1` |
| `FREELLMAPI_MODEL` | Backend (optional) | Defaults to `auto` (`auto:smart`, `auto:fast`, etc.) |
| `GEMINI_API_KEY` / `GROQ_API_KEY` / `OPENROUTER_API_KEY` / `OPENAI_API_KEY` | Backend (optional) | At least one AI key required for live generation |
| `YOUTUBE_API_KEY` | Backend (optional) | Enables real channel upload analytics |

## 4. Verification Queries (Run After Applying to a Staging/Live DB)
```sql
SELECT tablename, rowsecurity
FROM pg_tables
WHERE schemaname = 'public'
  AND tablename IN ('users', 'kv', 'projects', 'channel_voice_profiles');

SELECT grantee, table_name, privilege_type
FROM information_schema.role_table_grants
WHERE table_schema = 'public'
  AND grantee IN ('anon', 'authenticated')
  AND table_name IN ('users', 'kv', 'projects', 'channel_voice_profiles');
-- Expect 0 rows returned.
```

## 5. Rollback SQL (If Needed)
```sql
DROP TABLE IF EXISTS public.channel_voice_profiles;
DROP TABLE IF EXISTS public.projects;
DROP TRIGGER IF EXISTS trg_users_updated_at ON public.users;
DROP TRIGGER IF EXISTS trg_kv_updated_at ON public.kv;
DROP FUNCTION IF EXISTS public.wavelength_set_updated_at();
-- users.token_version, kv.version, and all existing data remain untouched.
```

## 6. Deployment Notes (Vercel)
- `vercel.json` builds Vite client (`dist/`), rewrites `/api/*` → `/api/index`, sets `maxDuration: 60` + `memory: 1024` for `api/index.ts`, adds immutable asset caching and security headers.
- Because Vercel serverless has no persistent SQLite disk (and Node 20 lacks `node:sqlite`), **`SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` are required on Vercel**.
- Note: FreeLLMAPI at `http://localhost:3001/v1` only works locally unless hosted at a public HTTPS endpoint reachable by Vercel.
