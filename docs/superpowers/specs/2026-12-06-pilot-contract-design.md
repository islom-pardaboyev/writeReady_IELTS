# Pilot contract: report mode on reports, pilot block on users, signals in Admin → Users

Approved in chat on 2026-12-06.

## Intent
The owner hands a hand-picked user a paid plan free for up to two months. In
return the user must really use the site, send the owner their IELTS Writing
questions after the real exam, and their Writing band if it is 6.5 or more.
Only one thing has to change in the product: the owner must be able to tell, per
pilot user, whether they are keeping the contract. One earlier pilot user used
the site once and never came back, and nothing showed it.

Relax mode has no clock, so a user can paste an essay written elsewhere. Reports
from it must not count towards the contract, and the admin must see which mode
each report came from.

## Goals
- Every new AI report stores its mode, so it shows in Admin.
- A user can be marked as a pilot (Users → a user's card), with dates and an exam date.
- Admin → Users has a **Pilot** filter; each pilot row shows signals.
- The owner decides what to do about a signal. Nothing is stopped automatically.

## Non-goals
- No automatic stop of access, no automatic message to the user.
- No Telegram or e-mail alert to the owner (a later step, option B in Approaches).
- No new page; no separate "add pilot user" form.
- No mode for old reports. They show "—" and do not count as Mock/Practice/Quick.
- No change to who gets reports or how many (12 a month stays the plan's own quota).

## Anti-goals
Making the contract so heavy to check that the owner stops using it. Signals
must be few and plain.

## The contract rules the panel checks (text agreed in chat)
- Counted: reports from **Mock, Practice, Quick** only. Relax, the Telegram bot
  and old reports without a mode do not count.
- First report within **2 days** of the start date.
- Then **2 counted reports each week**, each on a **different question**. Task 2
  at least 250 words, Task 1 at least 150.
- **7 days in a row** with no counted report: silent.
- A pause of up to one week, set by the owner on the user, switches the signals off for those days.
- After the exam date: questions and the Writing band are due **2 and 3 days** after it.

## Data
`feedback_reports/{id}` (written by `storeReport` in `api/feedback.ts`) gets:
- `mode`: `'mock' | 'practice' | 'quickwrite' | 'relax'`. Missing on old reports and on bot reports.
- `words`: word count of the essay, counted on the server.
The `topic` field already holds the question, so "different question" uses it.

`users/{uid}` gets a `pilot` map, written only by the admin panel (the users
rule lets a student change only `notification`, `goal`, `balanceUZS` and
`lastReviewId`, so a student cannot set it):
- `active` (bool), `startedAt`, `endsAt` (ISO dates), `examDate` (date or empty),
  `pausedUntil` (date or empty), `note` (text), `questionsSent` and `bandSent` (bool, ticked by the owner).

## Where the mode comes from
The browser already knows it (`mode` in the report link, `src/lib/reportEncoding.ts`)
but never sends it. `FeedbackPage` sends it in the `/api/feedback` body; the
server accepts only the four known values and stores it. A browser can lie about
it, so the label is a help, not proof. The signals also show words and the
number of different questions.

## Admin → Users
- Filter chip **Pilot** next to the existing plan filters.
- In a pilot row: the days left, counted reports this week (n of 2), days since
  the last counted report, and a coloured signal line. Relax reports are shown
  but marked "Relax, not counted".
- In the user's card: a **Pilot (contract)** block with the fields above. Saving
  is written to the activity log like the other admin changes.
- Signals are worked out in the browser when the filter is on, from the user's
  reports (one read per pilot user, like `userReports.ts`).

Signals, in this order of importance:
```
no report 2 days after start        exam passed, questions not sent
7 days silent                       exam passed, band not sent
this week 1/2 (n in Relax)          fast and short: 250 words in 2 minutes*
```
\* Only if the time is available; see "Left to the builder".

## Approaches
- **A (picked):** panel works the signals out when opened. No new server part.
- B: a daily server job that sends the owner a Telegram message. More to build
  (schedule, no repeated messages). Can be added later on top of A.
- Rejected: saving the mode only in the browser: nothing for the admin to read.

## Left to the builder
- Whether Mock/Practice/Quick already know how long the user wrote. If so, send
  it as `seconds` and show it; if not, leave that signal out.
- The week boundary: use the user's own 7 days from `startedAt`, not calendar weeks.
- "Sent the questions / the band" is not in the product. The owner marks them
  (two checkboxes in the Pilot block); the exam signals read those.
- Wording and colours of the signals, following the existing admin style.

## Not verified
Real Firestore reads and writes and real reports, as in earlier admin work: checked with
fake data only.
