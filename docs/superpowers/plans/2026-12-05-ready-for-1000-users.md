# Ready for 1,000 users: implementation plan

**Spec:** ../specs/2026-12-05-ready-for-1000-users-design.md
Run in this session. No commits.

- [ ] 1. Error tracking: `api/_lib/errorTracking.ts` (`recordError`, `withErrorTracking(where, handler)`, `runInBackground(where, work)`, `sendAdminAlert(html)`, `redact`), `api/_lib/burstLimit.ts`, `api/_lib/routes/clientError.ts`, `src/lib/errorTracking.ts`; wrap `api/*.ts` and `api/combined.ts`.
- [ ] 2. Spend alerts: `api/_lib/spendAlert.ts` (`checkSpend()`), called from `recordAiUsage`.
- [ ] 3. Background and webhooks: `deps.background` for bot marking; `recentUpdates` in `claim`; `api/_lib/pool.ts` (`runPool`) for `sendDailyPractice` and `sendReminders`.
- [ ] 4. Races and N+1: `recordAnswer`, `retryMistake`, `LeaderboardSection`, `CentersSection`, `PromoSection`, `listBotStudents`.
- [ ] 5. Operations: `api/_lib/routes/health.ts`, emulator settings, `docs/runbook.md`, `vercel.json` rewrites.
- [ ] 6. Verify: `npm run build`, `npx tsc -p tsconfig.api.json --noEmit` with and without `--strict false`, `npm run lint`, emulator checks of 1 to 4, browser check of client error reporting.

## Review focus

- Telegram or Firestore down while recording an error: the request still answers.
- An error storm: capped alerts, no recursion from the tracker's own logs.
- A daily send that fails for one student is retried later, never sent twice.
- A refused bot check (no credit, short essay) behaves as before when run in the background.
- A browser extension or network error does not alert.
