# Wavelength Creator Brain

The app handles personalization before it calls the text model. No new database tables, model training or extra AI calls are required.

## Connecting a model from Antigravity

Open this repository in Antigravity. The integration point is `server/services/aiProvider.ts`. An editor login alone does not give the website a hosted inference endpoint. Keep the existing provider unless you have an authorized, compatible service.

For an OpenAI-compatible text service, configure these **server-only** variables in a local untracked environment or in the hosting dashboard.

| Variable | Value |
| --- | --- |
| AI_PROVIDER | openai |
| OPENAI_BASE_URL | Provider's trusted HTTPS base ending in /v1 |
| OPENAI_MODEL | Model ID supporting JSON responses |
| OPENAI_API_KEY | A secret issued for that endpoint |

The adapter appends /chat/completions. Use a provider-specific key and never put it in browser code or a prompt. Production cannot reach a laptop's localhost. Review provider billing and fallback settings before changing providers. Image generation is separate.

## How it works

1. After authentication, the generation router reads the current account's workspace. Creator Brain summarizes saved selections in the requested language. No saved title text or raw metrics are added to model requests by this step. The current request and relevant creator profile fields are still sent.
2. At least three distinct titles are needed. A strict majority defines a usual style. Median length helps order candidates. Old project drafts with no saved selection contribute nothing.
3. Analytics accepts optional first-week impressions and impressions CTR as a percentage for a saved title. Use comparable uploads. Results only apply while the selected title and language match. Turn off learning in Analytics to exclude history, or remove individual results there.
4. At 500+ impressions per video and at least three videos per side, a style with median CTR over 0.5 percentage points above the rest becomes an experiment. These are product heuristics. Topic, thumbnail, traffic source and audience mix can explain differences. No score estimates future clicks.
5. The title service checks numeric claims, language, duplicates and common hype. Ranking favors a recognizable early subject, concise phrasing and channel fit. The creator must still check every promise against the video.

## Verification

Run `npm test -- server/__tests__/creatorBrain.test.ts server/__tests__/creatorPreferences.test.ts`. These use simulated model responses. For a manual check, save three distinct question titles in one language. Generate a fourth in the same language and check the summary in Title ideas. Turn off personalization in Analytics, wait for workspace sync and regenerate. The summary should disappear.
