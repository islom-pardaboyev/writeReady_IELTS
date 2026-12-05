# Ready for 1,000 users

Approved in chat on 2026-12-05: the website, the Telegram bot and the Mini App
should hold up at 1,000 users, against ten items. They share one API and one
database, so most changes cover all three.

## Approaches

- **Alerts through the existing Telegram admin bot (picked).** Free, no new
  service, data stays in Firestore and Telegram. Less detail than Sentry.
- **Sentry.** Richer traces and grouping; another account, a script on the
  site, error data sent outside.

Not goals: an admin page for errors, a job queue service, new paid services.

## Design

| # | Item | Change |
|---|---|---|
| 01 | Race conditions | Leaderboard bonus grant uses `increment`; bot keeps recent update ids instead of "newer than last"; daily question and reminder are claimed in a transaction before sending; practice answers are recorded in a transaction |
| 02 | N+1 | Centre list counts students; bot student list reads accounts with `getAll`; promo list reads redemptions without one query per unused code |
| 03 | Error tracking | Every API route is wrapped: throws, 5xx and `console.error` are grouped in `error_events` and sent to Telegram (same error once an hour, 20 alerts an hour). Browser and Mini App errors go to `/api/client-error` (10 alerts an hour) |
| 04 | Rate limits | Existing per-account and per-IP limits stay. New backstop: 600 requests a minute per IP per server instance; the new client error route has its own limits |
| 05 | Background jobs | Bot marking continues with `waitUntil` after Telegram is answered; daily sends run in a paced pool with a deadline and report anyone left over |
| 06 | Spend alerts | Telegram alert when the day's recorded AI cost passes `AI_DAILY_BUDGET_USD` (default 5), again at 2x and 4x |
| 07 | Rollback | `docs/runbook.md` and `/api/health` |
| 08 | Live database | `npm run emulators` and `VITE_USE_EMULATORS=1`. Data scripts already default to dry run |
| 09 | Webhooks | Covered by 01 and 05; the secret check stays |
| 10 | Backups | Delete protection, point-in-time recovery, daily backups. Settings are changed only after a separate yes |

## Constraints

- Hobby plan: at most 12 functions, so new routes join `api/combined.ts`.
- `api/` cannot import from `src/`; Vercel type-checks `api/` without `strict`.
- No test files in the repo; checks run from the scratchpad against the emulator.
- Error text is redacted (emails, tokens, report addresses) before it is stored.
- Nothing is committed or deployed without a separate request.
