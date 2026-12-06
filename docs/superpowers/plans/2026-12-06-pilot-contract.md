# Pilot contract Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Store the mode and word count of every new AI report, let the admin mark a user as a pilot, and show contract signals under a Pilot filter in Admin → Users.

**Architecture:** `/api/feedback` writes `mode` and `words` onto `feedback_reports`. A `pilot` map lives on `users/{uid}`, written only from the admin panel. A pure function (`pilotSignals.ts`) turns a pilot block plus a user's reports into signals; the Users section reads the reports of pilot users and renders them. No server job, no automatic action.

**Tech Stack:** React + TypeScript (Vite), Firebase Firestore (client reads in admin, Admin SDK in `api/`), Vercel functions.

**Spec:** `docs/superpowers/specs/2026-12-06-pilot-contract-design.md`

## Global Constraints

- Counted modes: `mock`, `practice`, `quickwrite` only. `relax`, the Telegram bot (`channel: 'bot'`) and reports with no `mode` never count.
- First counted report within **2 days** of `startedAt`; then **2 counted reports per 7-day window** from `startedAt`, each on a different `topic`; Task 2 at least **250** words, Task 1 at least **150**; **7 days** without a counted report is "silent"; exam questions due **2 days** and band due **3 days** after `examDate`.
- `pausedUntil` switches off first-report, silent and week signals until that date.
- No automatic stop of access, no message to the user, no new page, no Telegram or e-mail alert.
- No test files in the repo (owner's rule, 2026-11-28). Checks are scratchpad scripts run with `tsx`, plus `tsc`, `oxlint` and the build.
- Do not commit, push or deploy; the owner decides. Firestore rules need no change (the admin has a catch-all rule, and the `users` update rule already stops a student writing `pilot`); do not deploy rules.
- Admin is desktop-only; no phone layout work.
- Code, comments and UI text in English, in the style of the existing admin files.

## Review Focus

- A report with no `mode` (every old report, every bot report) must show "—" and count as nothing, never crash.
- A user with `pilot` missing, or `pilot.active` false, shows no signals and is not in the Pilot filter.
- `endsAt` passed: show "ended", not "silent".
- `startedAt` today: no signal fires on day 0 and 1; the first-report signal fires only after day 2.
- Two reports on the same `topic` in one window count once.
- A Relax report on a pilot's row is listed and marked "not counted"; it never raises the week count.
- Exam date empty: no exam signals. Exam date in the future: no exam signals.
- The admin saves the pilot block with an empty date field: stored as empty string, not "Invalid Date".

---

### Task 1: Store mode and words on new reports

**Files:**
- Modify: `api/feedback.ts` (the handler's body read near line 129; `storeReport` near line 625 and its call near line 248)
- Modify: `src/pages/FeedbackPage.tsx` (the `/api/feedback` body near line 496)

**Interfaces:**
- Consumes: `reportData.mode?: ReportMode` already decoded in `FeedbackPage` (`src/lib/reportEncoding.ts`); `wordCount` already computed in the handler (line 181).
- Produces: `feedback_reports/{id}` fields `mode?: 'mock' | 'practice' | 'quickwrite' | 'relax'` and `words: number`. `storeReport`'s argument gains optional `mode?: ReportMode` and `words?: number`. Bot reports (`api/_lib/botSave.ts`) pass neither, so they stay without a mode.

- [ ] **Step 1: Send the mode.** In `FeedbackPage.tsx` add `mode: reportData.mode` to the `/api/feedback` JSON body (omit when undefined).
- [ ] **Step 2: Accept it on the server.** In `api/feedback.ts` add `const REPORT_MODES = ['mock','practice','quickwrite','relax'] as const` and a helper `modeOf(v: unknown): ReportMode | undefined` returning the value only if it is in the list. Read `mode` from `req.body`, run it through `modeOf`, and pass `mode` and `words: wordCount` to `storeReport` through the `store` closure.
- [ ] **Step 3: Write them.** In `storeReport`, spread `...(r.mode ? { mode: r.mode } : {})` and `...(typeof r.words === 'number' ? { words: r.words } : {})` into `entry`. An upgrade of a score-only report merges them like the other fields.
- [ ] **Step 4: Scratch check** `/private/tmp/claude-501/s/170537642424/scratchpad/mode-check.ts`: import `modeOf` (export it), assert `modeOf('relax') === 'relax'`, `modeOf('RELAX') === undefined`, `modeOf(undefined) === undefined`, `modeOf({}) === undefined`. Run `npx tsx` on it; expect no assertion errors.
- [ ] **Step 5: Typecheck.** Run `npx tsc -p tsconfig.api.json --noEmit` and `npx tsc -b`; also run the strict check described in memory note `vercel-checks-api-without-strict` for `api/`. Expect no errors.

### Task 2: Pilot data and admin log kind

**Files:**
- Modify: `src/pages/writing/admin/types.ts` (add `pilot?: Pilot` to `UserRow`, export `Pilot`)
- Modify: `src/pages/writing/AdminPage.tsx` (the users mapping near line 190: read `data.pilot`)
- Modify: `src/pages/writing/admin/adminLog.ts` (add kind `pilot_change`, label "Pilot contract changed")

**Interfaces:**
- Produces:
  ```ts
  export interface Pilot {
    active: boolean;
    startedAt: string;   // yyyy-mm-dd
    endsAt: string;      // yyyy-mm-dd
    examDate: string;    // yyyy-mm-dd or ""
    pausedUntil: string; // yyyy-mm-dd or ""
    note: string;
    questionsSent: boolean;
    bandSent: boolean;
  }
  ```
  `UserRow.pilot?: Pilot`. A helper `pilotOf(data: Record<string, unknown>): Pilot | undefined` in `admin/pilot.ts` (new file) that returns `undefined` when `data.pilot` is not a map and fills missing fields with `""`/`false`.

- [ ] **Step 1:** Create `src/pages/writing/admin/pilot.ts` with `Pilot` and `pilotOf`; re-export `Pilot` from `types.ts`.
- [ ] **Step 2:** Use `pilotOf(data)` in the users mapping in `AdminPage.tsx`.
- [ ] **Step 3:** Add the `pilot_change` kind and label to `adminLog.ts`; check any `Record<AdminActionKind, …>` elsewhere (`activityLogFilters.ts`) still type-checks.
- [ ] **Step 4: Scratch check** `pilot-check.ts`: `pilotOf({})` is `undefined`; `pilotOf({ pilot: { active: true, startedAt: '2026-12-06' } })` has `examDate === ''` and `questionsSent === false`. Run with `npx tsx`.
- [ ] **Step 5:** `npx tsc -b` passes.

### Task 3: Signal logic (pure)

**Files:**
- Create: `src/pages/writing/admin/pilotSignals.ts`

**Interfaces:**
- Consumes: `Pilot` (Task 2).
- Produces:
  ```ts
  export interface PilotReport { createdAt: Date | null; taskType: string; topic: string; mode?: string; words?: number }
  export type SignalKind = 'first-report' | 'silent' | 'week' | 'questions-due' | 'band-due' | 'ended' | 'paused';
  export interface Signal { kind: SignalKind; tone: 'bad' | 'warn' | 'info'; text: string }
  export interface PilotStatus {
    daysLeft: number;            // until endsAt, never below 0
    weekCounted: number;         // distinct counted topics in the current 7-day window
    daysSinceCounted: number | null;
    relaxThisWeek: number;       // Relax reports in the current window (shown, not counted)
    signals: Signal[];           // most important first
  }
  export function isCounted(r: PilotReport): boolean;
  export function pilotStatus(pilot: Pilot, reports: PilotReport[], now: Date): PilotStatus;
  ```

- [ ] **Step 1: Scratch check first** `/private/tmp/claude-501/s/170537642424/scratchpad/signals-check.ts`, with `pilot.startedAt = '2026-12-01'` and `now` set per case. Assertions:
  - `isCounted` is false for `mode: 'relax'`, for no mode, for Task 2 with `words: 249`, for Task 1 with `words: 149`; true for `mock` Task 2 with `words: 250` and `quickwrite` Task 1 with `words: 150`.
  - now = 2026-12-02, no reports: no `first-report` signal. now = 2026-12-04, no reports: has `first-report` (tone `bad`).
  - one counted report 2026-12-05, now 2026-12-13: `silent` present (8 days). Same report, now 2026-12-11: not silent.
  - two counted reports on the same topic in one window: `weekCounted === 1`.
  - a Relax report in the window: `relaxThisWeek === 1`, `weekCounted` unchanged.
  - `pausedUntil = '2026-12-20'`, now 2026-12-13, no reports: signals contain only `paused`.
  - `examDate = '2026-12-10'`, now 2026-12-13, `questionsSent` false: `questions-due`; `bandSent` false and now 2026-12-14: `band-due`; both true: neither. `examDate = ''`: neither. `examDate` in the future: neither.
  - now after `endsAt`: only `ended`, `daysLeft === 0`.
  - `weekCounted` below 2 with fewer than 2 days left in the window gives a `week` signal with tone `warn`; with more days left, no signal (the count is still returned).
  Run it: expect failures (module missing).
- [ ] **Step 2: Implement** `isCounted` and `pilotStatus` in `pilotSignals.ts`. Dates are compared as local days (use the existing `localDayKey` idea from `format.ts`; do not mix UTC and local). The current window is `[startedAt + 7k days, +7 days)` for the `k` that contains `now`. Signal order: `ended`, `paused`, `first-report`, `silent`, `questions-due`, `band-due`, `week`.
- [ ] **Step 3:** Re-run the scratch script until every assertion passes; run `npx tsc -b`.

### Task 4: Read the reports of pilot users

**Files:**
- Modify: `src/pages/writing/admin/userReports.ts` (add `mode`, `words`, `topic` to `UserReport`; read them)
- Create: `src/pages/writing/admin/usePilotReports.ts`

**Interfaces:**
- Consumes: `UserReport` now has `mode?: string; words?: number; topic: string`. It stays assignable to `PilotReport` (Task 3).
- Produces: `usePilotReports(uids: string[]): { status: 'loading' | 'failed' | 'ready'; byUid: Record<string, UserReport[]> }`. One `where("uid","==",uid)` query per pilot user, read once while the Pilot filter is on, cached for the lifetime of the section.

- [ ] **Step 1:** Extend `userReports.ts`: `mode` only when it is one of the four strings, `words` only when a number, `topic` as string (`""` if missing). Existing callers keep working.
- [ ] **Step 2:** Write `usePilotReports` with the same cancel-on-unmount pattern as `useUserReports`; a failed read for one user marks only that user as failed (`byUid[uid]` absent) and sets `status: 'failed'` when all fail.
- [ ] **Step 3:** `npx tsc -b` and `npx oxlint` pass.

### Task 5: Pilot filter, row signals, Pilot block

**Files:**
- Modify: `src/pages/writing/admin/UsersSection.tsx` (Filter type line 28, counts, `filtered`, chips ~line 377, row, user card)
- Create: `src/pages/writing/admin/PilotBlock.tsx`
- Create: `src/pages/writing/admin/PilotRowSignals.tsx`

**Interfaces:**
- Consumes: `UserRow.pilot`, `pilotStatus`, `usePilotReports`, `logAdminAction` kind `pilot_change`.
- Produces: `PilotBlock({ user, busy, onSave }: { user: UserRow; busy: boolean; onSave: (next: Pilot) => Promise<void> })`; `PilotRowSignals({ pilot, reports, now })`.

- [ ] **Step 1: Filter.** Add `"pilot"` to `Filter`; `counts.pilot = users.filter(u => u.pilot?.active).length`; add the chip `{ id: "pilot", label: "Pilot", count: counts.pilot }` after "Expired"; add `filter === "pilot" ? u.pilot?.active === true` to `filtered`. The empty-state and the CSV file name already derive from `filter`.
- [ ] **Step 2: Row signals.** With the filter on, call `usePilotReports` for the filtered users' ids and render `PilotRowSignals` under each row: days left, `weekCounted of 2` with `(n in Relax, not counted)` when `relaxThisWeek > 0`, days since the last counted report, then the signals as small coloured lines (`bad`/`warn`/`info`, using the admin's existing tone classes). While loading show a skeleton line; on failure show "Could not read reports".
- [ ] **Step 3: Pilot block in the user card.** `PilotBlock` has the fields of `Pilot` (Pilot on/off, started, ends, exam date, paused until, note, two checkboxes "Questions received" and "Band received"). Turning Pilot on for a user with no block fills `startedAt` with today and `endsAt` two months later. "Save" writes `updateDoc(doc(db, "users", id), { pilot })`, patches the row with `patchUser`, and logs through the existing `log(...)` helper with `kind: "pilot_change"` and a one-line summary of what changed. Empty date inputs are saved as `""`.
- [ ] **Step 4:** Reuse the existing `save(work, failText)` wrapper so notices and the busy state behave like the other admin actions.
- [ ] **Step 5:** `npx tsc -b` and `npx oxlint` pass.

### Task 6: Check with fake data, then the build

**Files:** none changed in the repo; use the temporary mock-auth preview route described in memory note `checking-signed-in-screens` and delete it after.

- [ ] **Step 1:** Start the dev server (`writeready-full` launch config only if the API is needed; the admin view needs only the front end) and open Admin → Users with a fake users list containing: one pilot user with no reports, one silent (last counted report 8 days ago), one on track, one with only Relax reports, one with an exam date 4 days ago and nothing ticked, one with `pausedUntil` in the future, and one non-pilot.
- [ ] **Step 2:** Confirm in the page text: the Pilot chip count is 6; each pilot row shows the expected signals; the Relax-only user shows "not counted"; the paused user shows only the paused line; the non-pilot user is absent under the filter.
- [ ] **Step 3:** Open a pilot user's card, change the exam date, save with a fake `updateDoc`, and confirm the row signals update. Check light and dark (owner's rule).
- [ ] **Step 4:** Delete the temporary route and fake data. Run `npm run build`; expect success.
- [ ] **Step 5:** Report what was and was not verified: real Firestore reads and writes and real reports were not (as in earlier admin work). Leave all changes uncommitted.

### Task 7 (only if the gate holds): "fast and short" signal

- [ ] **Step 1: Gate.** Read `src/pages/writing/Mock.tsx`, `Practice.tsx`, `Quick.tsx`. If none of them knows how many seconds the user wrote, stop here and note it; the signal is dropped, as the spec allows.
- [ ] **Step 2:** If they do, carry `seconds` the same way as `mode` (Task 1), store it as `seconds` on the report, add `seconds?: number` to `PilotReport`, and add a `fast` signal (`warn`) when a counted report has `words / (seconds / 60) > 40` words a minute. Extend the scratch check with one fast and one normal report.

---

## Self-review

- **Spec coverage:** mode and words on reports (Task 1); pilot map, log kind, ticked checkboxes (Task 2); every contract rule in Global Constraints (Task 3); Pilot filter, row signals, Pilot block in the user card, activity log (Task 5); old reports show "—" and do not count (Tasks 3 and 4); fake-data check (Task 6); optional time signal (Task 7). Non-goals untouched.
- **Types:** `Pilot`, `PilotReport`, `UserReport`, `PilotStatus` are defined once and used with the same names.
- **Proportion:** signatures, assertions and the values the spec fixes; bodies left to the implementer.
