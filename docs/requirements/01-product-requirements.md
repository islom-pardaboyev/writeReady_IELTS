# WriteReady IELTS: Product Requirements Document (PRD)

Written 2026-10-25. Owner: Islom Pardaboyev.

---

## 1. Summary

AI feedback on IELTS Writing Task 1 and Task 2 essays, explained in Uzbek and English, plus a paid teacher review (Human Check) and a portal for learning centers. The README has the full description.

## 2. Problem

- IELTS Writing is scored on four criteria. Students rarely know which one is holding their band back.
- Human examiners and teachers are slow and expensive for a student who writes every week.
- Feedback that only gives a band is not enough. Students need to see the sentence that is wrong, the better word, and the rule behind it.
- Uzbek-speaking students need the explanation in their own language, not only English.
- Learning centers want to see their students' progress without giving each student a shared login or a password they must manage.

## 3. Goals and success measures

| # | Goal | Measure (proposed, to confirm) |
|---|------|--------------------------------|
| G1 | Students get a useful, believable band estimate fast | Report arrives in about a minute; scores within ±0.5 band of a published examiner band on the calibration set |
| G2 | Feedback teaches, not just grades | Share of reports where the student opens at least two tabs beyond the score (not measurable until analytics is on) |
| G3 | Scores are stable | The same essay gets the same bands on repeat runs; small edits do not move a criterion unless the words change it |
| G4 | Paying students keep paying | Monthly renewals by plan (plans are paid one month at a time, so this is a manual count for now) |
| G5 | Centers can run their class without handling passwords | A center can invite a student with a link and see that student's scores, with no password exchange |
| G6 | The owner can run the product alone | Admin can approve samples, set prices, switch maintenance mode and handle centers and teachers from the admin panel |

## 4. Users

| Persona | Who | What they need |
|---------|-----|----------------|
| **Student (self-study)** | Uzbek school or university learner, preparing for IELTS, often on a phone | Quick feedback, Uzbek explanations, a clear free option, low-cost paid plans |
| **Student (center)** | Learner enrolled by a learning center | Joins through the center's link; no separate purchase; the center sees their scores |
| **Teacher** | Certified person who reviews essays for Human Check | A queue of essays, a way to upload a feedback document, paid per review |
| **Learning center staff** | Manager of a language center | Invite link, seat use, needs-attention list, band trends, contract alerts |
| **Owner / admin** | Islom | Prompts, plans and balances, announcements, centers, teachers, blog, sample approval, maintenance mode |
| **Search visitor** | Someone who finds a sample answer on Google | A public, accurate, Band 7+ sample page |

## 5. Scope

### 5.1 In scope (live)

- **Writing modes:** Mock exam (timed), Practice, Quick write, Relax (own question, including a Task 1 chart).
- **AI feedback report** with the tabs: Your essay, By criterion, Readability (with "Make it sound like you"), Sample answer, Vocabulary (with topic collocations), Grammar, Spelling, Practice.
- **Score-only free report** once a week, scored with the same rules as a paid report.
- **Score test (admin only):** marks an essay with the free prompt and shows only the bands. Spends no report.
- **Same essay, same score:** saved reports reused for identical essays; anchoring for near-identical ones.
- **Writing record for Human Check:** time spent writing and share pasted, shown to the teacher as a hint.
- **Human Check:** a student pays a set price from a UZS balance; a teacher checks the essay and uploads a feedback document.
- **Level test** for a starting level.
- **Plans:** Free, Basic, Standard, Premium, Customizable, Lifetime (prices in `src/lib/plans.ts` and the README).
- **Public sample answers** at `/questions`, approved by the owner in Telegram before they are published.
- **Blog** with posts, likes and comments, and notifications for likes.
- **Learning-center portal** at `/center-admin`.
- **Telegram:** a student bot, bug reports, teacher notifications and sample approval.
- **Help chat** (Haiku model).
- **Account:** sign-in by password, Google or emailed code; theme (light, dark, system); a choice of ink colour; writing text settings; PDF download of reports.

### 5.2 Out of scope (for now)

- **An AI-written-text detector.** The "Make it sound like you" section is not a detector and never says an essay was written by AI. Classifiers flag correct English by second-language writers, and there is no ground truth to check a percentage against.
- **Redesigning the four writing modes.** The owner ruled on 2026-10-10 that Mock, Practice, Quick write and Relax keep their current screens.
- **Automatic renewal of plans.** Plans are paid one month at a time by card transfer.
- **Payment gateway integration** (not in the codebase; payment is by card transfer today).
- **Native mobile apps.** The site is an installable PWA.
- **Teachers grading the full report.** Teachers only do Human Check.
- **Anything that changes a band because of a non-AI rule, other than the official rounding in `api/_lib/bandScore.ts`.** A possible later idea: let code turn the model's evidence counts into bands. Not planned.

## 6. Functional requirements

### 6.1 Writing and feedback

| ID | Requirement | Priority |
|----|-------------|----------|
| F1 | A student can write Task 1 or Task 2 essays in four modes, with a draft saved every few seconds | Must |
| F2 | A student can see an estimated band per criterion and an overall band, rounded by the official IELTS rule | Must |
| F3 | Overall band is always computed in code, never taken from the model's own sum | Must |
| F4 | Each sentence that has a problem is marked by type (word choice, grammar, coherence, structure) with a better version | Must |
| F5 | Vocabulary items show an Uzbek meaning and an example from the student's essay | Must |
| F6 | Topic collocations (8 to 12) are output only and never change the score | Must |
| F7 | A failed or score-less report is refunded and never saved | Must |
| F8 | The same essay returns the same bands; near-identical essays keep their bands unless the changed words move a criterion | Must |
| F9 | A report can be downloaded as PDF, and can be opened again later | Should |
| F10 | Task 1 reports include the chart, sent with the essay | Must |
| F11 | Stock phrases from IELTS lists are flagged by a fixed word list, so the same essay gets the same result | Must |
| F12 | Practice mode checks a sentence the student writes for a vocabulary word or grammar point, with AI | Should |
| F13 | The report's loader shows real progress and never claims a student can leave the page | Must |

### 6.2 Plans, credits and money

| ID | Requirement | Priority |
|----|-------------|----------|
| P1 | Free plan gives one score-only report per week | Must |
| P2 | Paid plans give a fixed number of full reports per month (`src/lib/plans.ts`) | Must |
| P3 | A report token works once and is spent only when the server starts marking | Must |
| P4 | Students can hold a UZS balance that pays for Human Check | Must |
| P5 | Human Check price and platform fee are set by the owner in the feature flags | Must |
| P6 | A learning center buys seats per plan; each seat is never priced below its AI cost | Must |
| P7 | Plans are never renewed automatically | Must |

### 6.3 Human Check

| ID | Requirement | Priority |
|----|-------------|----------|
| H1 | A student picks an active teacher, pays from the balance, and sends an essay | Must |
| H2 | The teacher sees the essay, the writing record, and uploads a feedback document | Must |
| H3 | The student is notified when the essay is checked (Telegram and in-app notification) | Must |
| H4 | One payment covers exactly one review | Must |

### 6.4 Learning centers

| ID | Requirement | Priority |
|----|-------------|----------|
| C1 | A center signs in with its own login, handled by the server; no one else can read its data | Must |
| C2 | A center creates an invite link that lasts 10 minutes; a student who opens it in time has 15 minutes to finish | Must |
| C3 | The center sees each joined student's name, email and report scores (the join page says so) | Must |
| C4 | A center cannot read report data of students who are not in its list | Must |
| C5 | The portal shows students who need attention: no activity for 7 days (after a 3-day grace period), a drop of 0.5 band or more, contracts ending in 30 or 7 days, and 3 or fewer seats left | Should |
| C6 | Admin can still add a student by hand | Should |
| C7 | A center can terminate its invite link; making a new link stops the old one | Must |

### 6.5 Public pages and content

| ID | Requirement | Priority |
|----|-------------|----------|
| S1 | Each bank question has a public page with Band 7+ answers, an outline, vocabulary, grammar, related questions and source | Must |
| S2 | A student may share an essay that scored Band 7 or higher; the server checks the band, removes obvious personal details and allows three shares per day | Must |
| S3 | Shared samples go to the owner in Telegram; only the owner's approval publishes them | Must |
| S4 | Public pages are pre-rendered at build time, with a sitemap | Must |
| S5 | Blog posts are published by the admin and sanitised before display | Must |

### 6.6 Admin

| ID | Requirement | Priority |
|----|-------------|----------|
| A1 | Admin edits prompts, plans, balances, announcements, centers, teachers, blog and samples | Must |
| A2 | Admin can switch maintenance mode on and off | Must |
| A3 | Admin can run a score test on one account, with no report spent and nothing saved | Must |
| A4 | Admin can see per-day Telegram bot statistics | Should |

## 7. Pricing notes

Plan prices: `src/lib/plans.ts` (listed in the README). Human Check defaults to 20,000 UZS with a 5,000 UZS platform fee (`config/featureFlags`). Center prices are seat blocks with a bulk discount, never below `AI_COST_PER_REPORT_UZS` in `src/lib/centerPricing.ts`, which is an estimate to update with real numbers.

## 8. Non-functional requirements

| Area | Requirement |
|------|-------------|
| Speed | First streamed scores within about 15 seconds; full report within about a minute (targets, not yet measured in production) |
| Accuracy | Target ±0.5 band of a published examiner band. Not yet measured: a Cambridge 21 Test 5 Task 2 sample (examiner 7.5) scored 6.5 before the latest prompt fixes |
| Stability | Same essay, same bands; no band change from a changed word that does not change a criterion |
| Languages | Interface and explanations in Uzbek and English. Band descriptors come from the public IELTS version (May 2023) |
| Devices | Works at phone width (16px side gutter, no horizontal scroll), light and dark themes, installable PWA |
| Privacy | No analytics until consent is in place; no AI-detection claims; students' essays are never shown to other students |
| Cost | Every paid AI call is an owner decision; no test may run a paid AI call without the owner's yes |

## 9. Constraints and assumptions

- One owner plus AI-assisted development. Features must be simple to run and check alone.
- Students pay by card transfer; no card gateway is integrated.
- Local development uses the live Firebase project. Local tests must not write real data.

## 10. Risks

| Risk | Impact | Mitigation |
|------|--------|-----------|
| Scores drift from examiner bands | Students lose trust; refunds | Calibration set with published bands; prompt rules; code-side rounding; the same-essay rule |
| AI cost rises above plan prices | Losses on paid plans | `AI_COST_PER_REPORT_UZS` kept current; center prices never below cost; token budget per report |
| A paid AI call is run by mistake during tests | Money spent, no value | Offline tests by default; paid checks listed with `--dry` first; owner approval required |
| Center links leak to outsiders | Strangers join a center's class | 10-minute life; one live link per center; terminate control; a student can leave |
| Plaintext center and teacher passwords | Account takeover | Open: Phase 3.1 of the implementation plan |
| Sample answers from students include personal details | Privacy breach | Server removes obvious details; owner approves each sample |

Open questions for the owner are listed in the [implementation plan](06-implementation-plan.md#owner-decisions-needed).
