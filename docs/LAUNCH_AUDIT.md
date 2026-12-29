# Wavelength launch audit · 29 December 2026

**Decision — NO-GO for a broad public launch.** All 39 items were assessed. 29 passed, 9 have partial evidence, 0 failed and 1 needs external participants. The 74% figure measures passed checks. It does not estimate uptime or remaining engineering effort.

[Full checklist](../LAUNCH_READINESS.md) · [Dashboard data](launch-readiness.json) · [Production](https://wavelenngth.vercel.app/)

## What was tested

| Environment | Evidence | Limits |
| --- | --- | --- |
| Public deployment | Nine anonymous checks passed. HTTPS with HSTS, Neon health, signed-out session, protected state returning 401, workflow, privacy, terms, robots and sitemap | HTML availability does not prove authenticated behavior. No live accounts or data modified. |
| Release candidate | Typecheck, lint and build passed on a copy of the staged files. Dependency audit found zero known vulnerabilities in the working tree. | Excludes unrelated editor work. |
| Automated suite | 149 passed across 29 files, including PostgreSQL recovery and shared counters in PGlite. 18 optional tests skipped. | Production database untouched. |
| Local browser and database | 23/23 passed. Includes signup, isolation, reload, SQLite recovery, Hindi JPEG, export/delete, 320px layout and diagnostics off → on → off. Simulated slow 4G took 1.55s and fast 3G took 3.28s. | Local Chromium with disposable accounts. |
| Free Gemini | Six signed-in local requests returned 200 for one Hinglish topic. Parsed angles, titles, script, description, ranked titles and thumbnail brief. | Earlier samples had two 503s. No paid fallback or image generation. |
| Monitoring | Public probe returned failure during a simulated 503. Diagnostics accept predefined events only and default to off. | Confirm scheduled runs and alert delivery separately. |
Earlier evidence remains dated in the checklist. The current run did not repeat all prior manual checks.

## Release blockers in order

1. **AI reliability.** Expand Discover, Package and Write to more languages and topics through a signed-in staging account. Require useful, language-appropriate drafts. Confirm timeouts leave manual edits intact and do not silently switch to paid services. Verify free thumbnail export independently of image generation.
2. **Operational visibility.** Run the public checker at release time. Before scaling, verify that a test exception alerts the owner. Track only minimal events such as setup finished, plan started and export success after privacy review. Exclude prompts, account IDs and generated text. The checker does not send telemetry.
3. **Recovery and rollback.** Record the current deployment and Neon recovery window. Restore a known checkpoint into an isolated branch, never over production. Use temporary restricted access, verify schema, workspace versions and account separation, and record elapsed time and lost changes. Test the previous compatible frontend and API together in staging. Keep the production database unchanged. Document rollback approval and cleanup.
4. **Access and privacy.** Rotate any key previously pasted into chat. Verify shared request limits across instances. Local policy drafts assume an adult beta governed by Indian law and use the project owner's public LinkedIn profile for contact. Confirm those choices, a direct private support channel and signup eligibility before publishing. Review the [official statutory text](https://www.indiacode.nic.in/bitstream/123456789/22037/1/a2023-22.pdf) with qualified counsel. No compliance certification is implied.
5. **Device and creator evidence.** Test keyboard navigation, NVDA or VoiceOver, physical Android Chrome and iOS Safari. Capture real field performance after consent. Invite five willing creators across English, Hindi and Hinglish. Ask each to plan a first video, edit a title, resume after refresh and export without prompting. Record anonymous completion, elapsed time, first confusing step and one proposed fix. Do not publish participant details or record a pass without actual results.

## Repeat the checks

Run inside the repository with Node 24 and an installed Chrome. Leave RUN_LIVE_AI_TESTS unset for the local suite. Build before running the browser test. The smoke harness creates its own disposable database. The public checker performs read-only requests against the production hostname.

```powershell
npm run typecheck
npm run lint
npm test -- --maxWorkers=2
npm run build
npm run test:e2e
npm audit
node scripts/launch-public.mjs
```

Local run logs are under the ignored work directory. Future evidence belongs in the local readiness dashboard. Keep all non-passing rows open until the corresponding checks succeed.
