# Visit History Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox syntax.

**Goal:** Show in the admin panel who visited on each of the last 90 days.

**Architecture:** `/api/seen` adds today to `users/{uid}.visits` inside its existing
transaction; the admin panel reads it with the user list it already loads.

**Spec:** `docs/superpowers/specs/2026-12-16-visit-history-design.md`

## Global Constraints
- `visits`: `{ "YYYY-MM-DD": [firstMs, lastMs] }`, Tashkent day (UTC+5), 90 days.
- No extra Firestore reads or writes. No commits unless the owner asks.

## Review Focus
- A visit at 23:55 and another at 00:03: both days recorded (browser quiet window).
- A profile with no `visits`, or a malformed entry: the panel still loads.
- The first day after release: earlier days are empty, and the panel says why.

## Tasks
- [ ] `api/_lib/visits.ts`: `visitDay(ms): string`, `shiftDay(day, by): string`,
  `readVisits(raw): Visits`, `visitUpdate(raw, now): { set: Visits; drop: string[] }`.
  Assert with a tsx script: `visitDay(Date.UTC(2026,11,16,19,0)) === "2026-12-17"`;
  a second visit keeps the first time; day today-90 is dropped, today-89 kept.
- [ ] `api/_lib/routes/seen.ts` writes it; `src/lib/seen.ts` always pings on a new day.
- [ ] Admin: `UserRow.visits`, "Visited" filter with Today / Yesterday / date,
  times in each row, "Visits" section in the profile.
- [ ] `npm run build`, `npm run lint`, look at it in the browser.
