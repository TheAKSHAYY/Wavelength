# Known Issues & Operational Notes

## 1. AI Provider Quota & Failover
- All AI calls run through `server/services/aiProvider.ts` with a 28s total budget and 10s per-provider timeout.
- On HTTP `401`, `403`, or `429` from Gemini, Wavelength immediately moves to the next configured provider (Groq → OpenRouter → OpenAI) instead of retrying other models in the same exhausted quota pool.
- When no AI key is configured or all providers fail, endpoints return explicit HTTP `503` errors — no synthetic/mock data is silently substituted.

## 2. Live AI Evaluation Tests
- Default `npm test` runs offline deterministic tests only. Set `RUN_LIVE_AI_TESTS=1` with valid API keys in `.env` to run live LLM evaluation suites.

## 3. Supabase Schema Upgrades
- Re-run `supabase_schema.sql` after upgrading to add `users.token_version`, `kv.version`, and replace legacy permissive RLS policies with locked-down service-role-only access.
