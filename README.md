# WriteReady IELTS

**Live site:** [writeready.uz](https://www.writeready.uz)

WriteReady IELTS gives IELTS Writing students instant AI feedback on Task 1 and Task 2 essays, explained in **Uzbek and English**. A student writes an essay, and within a minute gets an estimated band for each official IELTS criterion, sentence-by-sentence corrections, vocabulary and topic collocations with Uzbek meanings, grammar points and a model answer. A student can also send an essay to a real teacher (**Human Check**). Learning centers enrol their own students through a center portal.

![The public pricing page](docs/screenshots/pricing.png)

---

## Contents

1. [What the product does](#what-the-product-does)
2. [Screens](#screens)
3. [How an essay is scored](#how-an-essay-is-scored)
4. [The feedback report, section by section](#the-feedback-report-section-by-section)
5. [Plans and credits](#plans-and-credits)
6. [Public sample answers (/questions)](#public-sample-answers-questions)
7. [Stack and AI models](#stack-and-ai-models)
8. [Project layout](#project-layout)
9. [Running locally](#running-locally)
10. [Environment variables](#environment-variables)
11. [Scripts and offline checks](#scripts-and-offline-checks)
12. [Security notes](#security-notes)
13. [Deployment checklists](#deployment-checklists)

---

## What the product does

| Area | For whom | What it does |
| --- | --- | --- |
| Writing modes | Students | **Mock exam** (timed), **Practice**, **Quick write**, **Relax** (type your own question, including a Task 1 chart). |
| AI feedback | Students | A full report per essay: band scores, criterion feedback, corrections, vocabulary, collocations, grammar, model answer. |
| Human Check | Students and teachers | A real teacher reviews the essay, uploads a feedback document, and is paid per review. |
| Level test | Students | A short test to find a starting level. |
| Sample answers | Public, search engines | Band 7+ answers to bank questions, approved by the admin before they are published. |
| Learning centers | Centers and their students | A center buys places on a plan and enrols its students; the center sees their scores. |
| Admin panel | Owner | Prompts, plans and balances, announcements, centers, teachers, blog, sample approval, maintenance mode. |
| Telegram | Students and the owner | Student bot, bug reports, teacher notifications, and sample-answer approval. |

---

## Screens

**Pricing** (public)

![Pricing page with four plans](docs/screenshots/pricing.png)

**Sample answers index** (public, search-friendly)

![Band 7+ sample answers list](docs/screenshots/questions.png)

**Sample answers on a phone**

![Sample answers index at phone width](docs/screenshots/questions-mobile.png)

**FAQ** (public)

![FAQ page](docs/screenshots/faq.png)

The signed-in screens (writing modes, the feedback report, the dashboard, the center portal) need an account and real data, so they are not in this list. Screenshots live in `docs/screenshots/`. To add one, save it there and link it with a relative path, as above.

---

## How an essay is scored

1. **Pre-check** (`api/pre-check.ts`). The server checks the student's plan and takes one report from their allowance: the monthly plan, a bonus, or the free weekly report. It returns a signed token, valid for 3 minutes and usable once.
2. **Marking** (`api/feedback.ts`). The server spends the token, sends the essay (and, for Task 1, the chart) to Claude, and streams the report back to the browser.
3. **The prompt.** It contains the official IELTS Writing band descriptors (public version, May 2023, kept in `scripts/ielts-official-band-descriptors.md`) and a step-by-step method that turns the evidence into a band. The model writes its evidence first and its band reasoning second, so the same essay gets the same bands run after run.
4. **Overall band in code.** The overall band is always calculated in `api/_lib/bandScore.ts` with the official IELTS rounding. The model's own sum is never used. The browser, the database and every chart use this same file.
5. **Failures are refunded.** A report that fails, or comes back without real scores, is refunded automatically and never saved.
6. **Free weekly report.** It uses exactly the same scoring rules as a paid report. It only leaves out the extra sections (score-only).

**Score test (admin only).** Admin → Settings → Score test adds a "Test scores" button to every writing mode, for one chosen account. It marks an essay with the free report's prompt and shows only the band scores. It spends no report, saves nothing and marks fresh every time. Each run is still one paid AI call.

**Same essay, same score.** A saved report is reused when the same essay is sent again (`api/_lib/savedReports.ts`). A nearly identical earlier version is "anchored": its bands are kept unless the changed words clearly move a criterion. This keeps scores stable when a student makes small edits.

---

## The feedback report, section by section

A full report opens on the feedback page (`/feedback/:id`) and downloads as a PDF. Each part below is produced by the same report, and each is optional when the essay does not need it.

| Section (tab) | What it shows | Where it is built |
| --- | --- | --- |
| **Your essay** | The essay with each sentence marked by type (word choice, grammar, coherence, structure), and a better version of the weak sentences. | `sentenceAnalysis` |
| **By criterion** | Strengths and issues for Task Achievement / Response, Coherence & Cohesion, Lexical Resource and Grammatical Range & Accuracy. | `feedback` |
| **Readability** | Places where an examiner has to slow down, with the student's own sentence and an easier version. Plus **Make it sound like you** (below). | `readability`, `ownVoice` |
| **Sample answer** | A band 8–9 answer to the student's own question, built on their ideas. | `sampleResponse` |
| **Vocabulary** | 8–15 precise words or phrases that fix something the student actually wrote, each with its Uzbek meaning and an example from the essay. Followed by **Topic collocations** (below). | `vocabulary`, `topicCollocations` |
| **Grammar** | Mistakes to fix (from the essay) and structures to add, each with the student's sentence and a corrected one. | `grammar` |
| **Spelling** | Spelling mistakes in the essay. | Essay text |
| **Practice** | Each vocabulary word and grammar point becomes a prompt: write a sentence, then check it with AI. | `checkPracticeSentence` (`api/check-practice.ts`) |

### Topic collocations

High-level collocations a Band 8–9 writer would use **on this exact topic**, whether or not the student wrote anything near them. Eight to twelve items, mostly noun collocations (for example *a marked decline*, *a heavy financial burden*). Each item has its Uzbek translation, a short English meaning and a new example sentence. They are output only and never change the score.

### Make it sound like you

This is **not** an AI detector. It does not say, hint or guess whether an essay was written by AI, a tool or another person.

It lists 0–5 passages in the student's own essay that an examiner could read as **templated or generic**: a stock opener or closer, a broad claim with no example, a run of sentences with the same shape, or an example with no detail from the student's own life. Each item shows:

- a short name for the pattern,
- the exact words from the essay,
- one sentence on how an examiner reads that passage,
- a more personal rewrite idea, using a local detail.

If the essay already reads as the student's own, the list is empty and the section does not appear. It never changes the band.

Why not a detector: classifiers flag simple, correct English by second-language writers as machine-made, and there is no ground truth to check a percentage against. A wrong accusation costs a paying student more than the feature is worth.

### Stock phrases (Lexical Resource only)

Memorised or over-formal phrases from IELTS lists (*it is readily apparent that*, *in this day and age*, *a plethora of*) are found by a **word list in code** (`api/_lib/stockPhrases.ts`), so the same essay always gets the same result. They are split into two tiers:

- **Always flagged:** phrases that are never natural in a student essay. Counted as at most three word-choice errors, and named in the Lexical Resource feedback.
- **Watch list:** phrases that are fine once. Only three or more of them together count, as one "template habit".

Ordinary academic phrases (*in terms of*, *with regard to*, *on balance*) are never flagged. A phrase the question itself uses is never flagged. The list is covered by `scripts/test-stock-phrases.ts`.

### Writing record for Human Check

When a student sends an essay for Human Check, their browser also sends how that essay was written: total characters, characters pasted in, and writing time (`src/lib/writingTrace.ts`). The teacher sees it as a hint, for example "34 min of writing, 2% pasted in". Much pasted text is shown in amber. This is counted in the student's browser, so it is a hint, not proof.

---

## Plans and credits

| Plan | Price (UZS / month) | AI analyses / month |
| --- | --- | --- |
| Free | 0 | 1 per week (score-only report) |
| Basic | 19,000 | 5 |
| Standard | 29,000 | 12 |
| Premium | 39,000 | 20 |
| Lifetime | — | effectively unlimited |

- Paid for one month at a time, by card transfer. Nothing renews automatically.
- Students also hold a **UZS balance**, which pays for Human Check. Human Check has a configurable price and platform fee; the teacher earns the difference.
- **Learning centers** buy places per plan (`learningCenters/{id}.seatPlans`) and give each student one. The price is the sum of the plan blocks, with a bulk discount on the total, and each block is never priced under its AI cost (`src/lib/centerPricing.ts`).
- The AI cost of one full report is an estimate in `src/lib/centerPricing.ts` (`AI_COST_PER_REPORT_UZS`). Update it once real usage numbers are in.

---

## Public sample answers (`/questions`)

Every bank question gets a public, search-friendly page at `/questions/<task1|task2>/<slug>`, with Band 7+ sample answers, the question, the chart (Task 1), an outline, vocabulary with Uzbek meanings, grammar highlights, related questions and the question's source.

1. **Student answers.** When an essay on a bank question is marked Band 7 or higher, the feedback page asks the student to share it anonymously (`src/components/feedback/SampleConsentCard.tsx`). The server checks the band from the student's saved report, removes obvious personal details, and allows at most three shares a day (`api/_lib/samples/consent.ts`).
2. **Approval.** New samples go to `ADMIN_TELEGRAM_CHAT_ID` with ✅ Approve / ❌ Reject. Only presses from that chat are accepted (`api/_lib/samples/review.ts`).
3. **Publishing.** `npm run build` ends with `scripts/prerender-questions.tsx`, which writes the static pages, their JSON, the chart images and `sitemap.xml`. An approved sample goes live with the next deploy.

To take a sample down, set its `status` to `rejected` in the Firebase console, then redeploy.

Locally, `/questions` is empty unless the build has read the published samples. The real pages exist on the live site.

---

## Stack and AI models

- **Frontend:** React 19 and TypeScript, Vite, Tailwind CSS v4, installable as a PWA.
- **Backend:** Vercel serverless functions in `api/` (one file per endpoint).
- **Data and sign-in:** Firebase Auth and Firestore, with `firestore.rules`.
- **Email:** Resend, for sign-in codes.
- **Telegram:** a teacher and admin notification bot and a student bot.

| Use | Model |
| --- | --- |
| Essay reports (full and score-only), practice checks | `claude-sonnet-5` (`ALLOWED_MODEL` in `api/feedback.ts`) |
| Help chat | `claude-haiku-4-5` (`api/chat.ts`) |
| Sample-answer titles and study notes | `claude-haiku-4-5` by default (`SAMPLES_MODEL`) |

---

## Project layout

```
api/                    Vercel functions (one file = one endpoint)
  _lib/                 Shared server code
    bandScore.ts        Official rounding and band rules (no imports, shared with the site via @shared/...)
    stockPhrases.ts     Stock-phrase lists for Lexical Resource
    samples/            Sample-answer consent, review and generation
src/
  pages/                Routes: landing, dashboard, feedback, writing modes, staff portals
  pages/writing/        Mock, Practice, Relax and Quick write
  pages/writing/admin/  Admin panel sections
  components/           UI, layout and staff-portal components
  firebase/             Firestore and Auth helpers
  hooks/                React hooks (e.g. Human Check)
  lib/                  Plans, PDFs, feedback reading, writing record, centers, pricing
scripts/                Offline tests, reference essays, build helpers, prerender
docs/screenshots/       Screenshots used in this README
firestore.rules         Security rules (the live copy is in the Firebase console)
vercel.json             Routing and security headers
```

### Main routes

| Route | Page |
| --- | --- |
| `/` | Landing page |
| `/auth` | Sign in and sign up |
| `/dashboard` | The student's dashboard and report history |
| `/writing/mock`, `/writing/practice`, `/writing/relax`, `/writing/quick` | The four writing modes |
| `/feedback/:id` | A feedback report |
| `/human-review/:id` | A Human Check review |
| `/level-test` | The level test |
| `/pricing`, `/account` | Plans and the student's account |
| `/faq`, `/blog`, `/privacy`, `/terms` | Public information pages |
| `/questions`, `/questions/:taskType/:slug` | Public sample answers |
| `/center-admin` | Learning-center portal |
| `/teacher-portal` | Teacher portal (Human Check) |
| `/admin` | Admin panel |
| `/join/:token` | Learning-center invite link |
| `/v/:code` | Score-card verification |

---

## Running locally

```bash
npm install
```

```bash
vercel dev
```

`vercel dev` serves the site and the `api/` functions on http://localhost:3000. Use it for anything that calls the API (essay reports, sign-in codes, Human Check). `npm run dev` serves the site only, and every API call returns 404.

> **Local development uses the same Firebase project as production.** Anything you save locally changes the live site. Use test accounts and test data, and never run a paid report on a real essay you do not need.

---

## Environment variables

Set in Vercel (Production and Preview) and in a local `.env` file, which is never committed.

| Name | Used by |
| --- | --- |
| `VITE_FIREBASE_*` | Firebase web config (public by design) |
| `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` | Firebase Admin SDK in `api/` |
| `ANTHROPIC_API_KEY` | Essay reports, practice checks and the help chat |
| `NONCE_SECRET` | Signs report tokens. Required: the API refuses to run without it |
| `ADMIN_LOGIN`, `ADMIN_PASSWORD` | Admin panel sign-in. Use a long random password (20+ characters) |
| `OWNER_EMAIL` | Optional. The site owner's own account, which must also be signed in on the main site to open the admin panel |
| `CRON_SECRET` | **Required in production.** Any long random string. Vercel's scheduler sends it with every cron call, and the Telegram webhook setup refuses a call without it |
| `TELEGRAM_TOKEN`, `CHAT_ID`, `TELEGRAM_TEACHERS_CHAT_ID` | Bug reports and teacher notifications |
| `TELEGRAM_STUDENT_BOT_TOKEN`, `TELEGRAM_ADMIN_IDS` | The student Telegram bot, and who may use its `/admin` command |
| `RESEND_API_KEY`, `RESEND_FROM` | Sign-in code emails |
| `ADMIN_TELEGRAM_CHAT_ID` | Optional. Where the bot sends sample answers for approval. Not set: the first id in `TELEGRAM_ADMIN_IDS` |
| `SAMPLES_MODEL` | Optional, default `claude-haiku-4-5`. Writes an approved sample's title and study notes |
| `VERCEL_DEPLOY_HOOK_URL` | A Vercel deploy hook for `main`. Approving a sample calls it so the public pages are rebuilt. Secret: anyone with it can start builds |
| `QUESTIONS_PRERENDER` | Optional. `skip` builds without reading the samples (the question pages come out empty). Leave unset |

Never put a secret in a `VITE_` variable: those are built into the public JavaScript. Delete any `VITE_LOGIN`, `VITE_PASSWORD` or `VITE_IMGBB_API` from Vercel and `.env`.

---

## Scripts and offline checks

```bash
npm run build   # type-check (strict), build, then the question pages
npm run lint    # oxlint
```

**Offline tests** (no AI calls, no money):

```bash
npx tsx scripts/test-seo.ts                           # titles, descriptions, sitemap, robots, favicons, analytics paths
npx tsx scripts/test-links.ts                         # every internal link and navigation target leads to a route
npx tsx scripts/test-stock-phrases.ts                 # stock-phrase lists and their wording
npx tsx scripts/test-center-insights.ts               # center overview and attention list
npx tsx scripts/test-lexical-scaling.ts               # Lexical Resource limits for longer essays
npx tsx scripts/test-writing-trace.ts                 # the writing record (time and pasted share)
npx tsx scripts/test-security-fixes.ts                # sentence cap, refund budget, staff tokens, cron secret, links
npx tsx scripts/test-email-code.ts                    # email codes and the email gate
npx tsx scripts/test-student-bot.ts                   # the Telegram bot
npx tsx scripts/test-score-store.ts                   # saved reports and score-card verification
npx tsx scripts/test-samples.ts                       # sample answers: consent, credit, approval
npx tsx --tsconfig tsconfig.scripts.json scripts/test-report-json.ts    # reading a full report past the AI's JSON slips
npx tsx --tsconfig tsconfig.scripts.json scripts/test-prompt-cache.ts   # the cached half of the marking prompt
npx tsx --tsconfig tsconfig.scripts.json scripts/test-center-pricing.ts # center quotes never under the AI cost
npx tsx --tsconfig tsconfig.scripts.json scripts/test-prerender.tsx     # built question pages, head tags and sitemap
```

Some tests need emulators: `scripts/test-email-code-auth.ts` needs the Firebase Auth emulator, and `scripts/test-staff-rules.ts` needs the Auth and Firestore emulators (the Firestore emulator needs Java 21). The top of each file says how to start them.

**Paid AI checks** (these call the Claude API and cost money; run only on purpose):

- `scripts/compare-band-scores.ts` grades the reference essays in `scripts/test-essays.ts` with the live prompt. Use `--dry` to see the cost first.

---

## Security notes

- **Staff sign-in** goes through `api/staff-login.ts`, which checks passwords on the server and slows repeated wrong guesses. The admin also needs the owner's signed-in session on the main site.
- **Staff are known by the role in their sign-in token**, never by their email: `{ staff: 'admin' }`, `{ staff: 'center', centerId }` or `{ staff: 'teacher', teacherId }`. Only the server can put claims in a token (`staffTokenOf` in `api/_lib/shared.ts`).
- **Teacher logins** are kept in `teacherAuth`, a collection no browser can read.
- **Centers** change their students only through `api/center-student.ts`. It refuses once the center's paid places are used, and checks that a profile belongs to the caller's center before it changes anything. A center can read its students' report scores through the same endpoint, but no center can read `feedback_reports` directly.
- **Email-code sign-in** allows 20 wrong codes per address per day (`api/_lib/emailCode.ts`).
- **No address is trusted by its ending.** A password account must have a confirmed email to use the site or the API (`api/_lib/emailGate.ts`, and `signedIn()` in `firestore.rules`).
- **One credit, one report.** Each report token works once. A report is refused before it is charged if it has more than 100 sentences, and only five refunds a day are given for reports the AI had already started (`api/_lib/essayGuard.ts`).
- **Help-chat and bug-report limits** refuse the request when they cannot be checked, instead of letting it through.
- **`/feedback/...` links** do not start a report by themselves, unless the tab's own writing page just opened them (`src/lib/feedbackIntent.ts`). The link carries the whole essay, so anyone can build one.
- **Blog posts** are stored as HTML and cleaned before they are shown (`src/lib/sanitizeHtml.ts`).
- **Analytics is off.** `src/lib/consent.ts` says it must wait for consent, and the cookie notice promises no tracking.
- **Security headers** are set in `vercel.json`. The full Content-Security-Policy is sent as **Report-Only** so it cannot break the site. After browsing every page, signed in and out, rename `Content-Security-Policy-Report-Only` to `Content-Security-Policy`.

---

## Deployment checklists

### Staff-role change (October 2026)

Do these in order. Nothing here touches student data.

1. Deploy the code first. Under the old rules everything keeps working.
2. Publish `firestore.rules` in the Firebase console (Firestore → Rules). Publishing the rules before the code locks every staff member out.
3. Staff sign in again once. A tab left open across the deploy shows "sign in again" until it is reloaded.
4. Recommended: Firebase console → Authentication → Settings → User actions → turn **Email enumeration protection** on.

### Earlier security change

1. Add `CRON_SECRET` in Vercel (Production).
2. Set a new `ADMIN_PASSWORD` (20+ random characters). Delete `VITE_LOGIN`, `VITE_PASSWORD` and `VITE_IMGBB_API`.
3. If any center students exist, confirm their emails once (`npx tsx scripts/verify-center-students.ts`, then `--apply`). It does nothing without `--apply`.
4. Deploy.
5. Publish `firestore.rules`.
6. Reconnect the Telegram bot only if you change its token:
   `curl -H "Authorization: Bearer $CRON_SECRET" "https://www.writeready.uz/api/telegram?force=1"`

### Feedback report changes (topic collocations, make it sound like you, stock phrases)

- These fields are **new**. They appear only in reports created after the deploy. Older saved reports, and reports reused from the same essay, do not get them.
- To see them on an essay you already marked, change one word in it so it is no longer the same essay, then mark it again.
- Check a fresh report in the browser before telling students about it, especially that the "Make it sound like you" section never claims the essay was written by AI.
