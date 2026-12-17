# Visit history in the admin panel (approved 2026-12-16)

**Intent.** The owner wants to see who opened the site today, yesterday and on
earlier days, with their account details. Today only `lastActiveAt` exists, and
it is overwritten on every visit.

**Goals.** Keep 90 days of visits per user; show them by day in Users; show one
user's days in their profile. No extra Firestore reads or writes.
**Non-goals.** Page-by-page tracking, session length, charts, backfilling the past.

**Approaches.**
1. A field on the user profile (picked): written in the transaction `/api/seen`
   already runs, read with the user list the panel already loads.
2. Only 3 days: same cost, cannot answer "who came last week".
3. A visits collection: unlimited history, but it grows forever and costs writes and reads.

**Design.**
- `users/{uid}.visits`: `{ "2026-12-16": [firstMs, lastMs] }`. The day is the
  Tashkent day (UTC+5). Entries older than 90 days are deleted on the next visit.
- Written by the server only (students cannot change it).
- The browser's ten-minute quiet window never spans midnight in Tashkent, so the
  first visit of a new day is always recorded.
- Admin, Users: a "Visited" day picker (Today, Yesterday, any date in the last 90
  days). It lists that day's visitors with plan and first and last time.
- History starts on the day this ships.
