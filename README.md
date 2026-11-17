# WriteReady IELTS

**Live site:** [writeready.uz](https://www.writeready.uz)

WriteReady IELTS gives IELTS Writing students AI feedback on Task 1 and Task 2 essays, in **Uzbek and English**. A student writes an essay and, within about a minute, gets an estimated band for each official IELTS criterion, sentence-by-sentence corrections, vocabulary with Uzbek meanings, grammar points and a model answer. Students can also send an essay to a human teacher (**Human Check**), and learning centers can enrol their own students through a center portal.

- [Screenshots](#screenshots)
- [Features](#features)
- [Stack](#stack)
- [Getting started](#getting-started)
- [Environment variables](#environment-variables)
- [How essays are scored](#how-essays-are-scored)
- [Project layout](#project-layout)
- [Tests and checks](#tests-and-checks)
- [Deployment](#deployment)
- [Security notes](#security-notes)
- [Troubleshooting](#troubleshooting)
- [Documentation](#documentation)

---

## Screenshots

Light mode, captured 17 November 2026. The signed-in screens show sample data.

| | |
| --- | --- |
| ![Home page](docs/screenshots/home.png) <br> **Home page.** Four writing modes, a free level test, and the sample-answer library. | ![Practice mode](docs/screenshots/practice.png) <br> **Practice mode.** The question on the left, the essay on the right, timer and word count as in the computer-based exam. |
| ![AI feedback report](docs/screenshots/feedback.png) <br> **AI feedback report.** Estimated overall band, the four criteria, and a "fix this first" list. | ![Student dashboard](docs/screenshots/dashboard.png) <br> **Student dashboard.** Current band, next best step, recent analyses and a 14-day activity strip. |
| ![Sample answers](docs/screenshots/questions.png) <br> **Sample answers.** Real exam questions with Band 7+ answers, outlines, Uzbek vocabulary and grammar notes, open to everyone. | |

---

## Features

| Area | Who | What it does |
| --- | --- | --- |
| Writing modes | Students | **Mock exam** (timed), **Practice**, **Relax** (own question, including Task 1 charts), **Quick write** |
| AI feedback report | Students | Criterion bands, sentence corrections, readability notes, vocabulary, collocations, grammar, model answer. Downloads as PDF |
| Free report | Students | One score-only report a week, scored with the same rules |
| Human Check | Students, teachers | A teacher reviews the essay and uploads feedback. Paid from the student's UZS balance |
| Level test | Students | A short test to find a starting level |
| Sample answers | Public, search engines | Band 7+ answers at `/questions`, published after the owner approves them in Telegram |
| Learning centers | Centers | Buy seats on a plan, enrol students, see their report scores |
| Admin panel | Owner | Prompts, plans and balances, announcements, centers, teachers, blog, sample approval, maintenance mode |
| Telegram | Students, owner | Student bot (it can mark essays too), bug reports, teacher notifications, daily messages |

**Plans** (prices in UZS a month; source: `src/lib/plans.ts`): Free, Basic 19,000 (5 reports), Standard 29,000 (12), Premium 39,000 (20), Customizable (5–20 reports, priced from a table), Lifetime. `PricingPage.tsx` repeats the prices by hand, so update both.

---

## Stack

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS v4, React Router 7, installable as a PWA (`vite-plugin-pwa`).
- **Backend:** Vercel serverless functions in `api/` (one file per endpoint, plus `api/combined.ts`, which serves the smaller ones).
- **Data and sign-in:** Firebase Auth and Firestore (rules in `firestore.rules`), with the Firebase Admin SDK on the server.
- **AI:** Anthropic Claude API (`@anthropic-ai/sdk`).
- **Email:** Resend, for sign-in codes.
- **Telegram:** a student bot and a staff bot, plus notifications.

---

## Getting started

### Prerequisites

- **Node.js and npm.** The project is run on Node 24. `package.json` does not pin a version.
- **Vercel CLI**, signed in and linked to the project. Install it with `npm i -g vercel`. The repo's `.vercel/` folder records the existing link; if it is missing, run `vercel link`.
- **Access to the Firebase project and the environment variables** (see below). Ask the owner.

### 1. Install

```bash
npm install
```

### 2. Set up the environment

Either pull the Development variables from Vercel:

```bash
vercel env pull .env.local
```

or create `.env.local` by hand, using the names in [Environment variables](#environment-variables).

`.env` and `.env.local` are git-ignored. Never commit them.

### 3. Run the app and the API

```bash
vercel dev
```

This serves the site and the `api/` functions together, at the URL it prints (port 3000 by default). **Use this for everything.** Locally, the `api/` endpoints (sign-in codes, essay reports, Human Check, cron and Telegram routes) are served only by `vercel dev`.

```bash
npm run dev
```

This runs Vite alone. Pages render, but **every `/api/...` request returns 404**. Use it only for work on pages that do not call the API.

> **Local development uses the real Firebase project.** The app has no emulator switch: the Firebase variables decide which project you read and write. Use a test project or test accounts. Each essay you mark calls the Claude API and costs money, so mark real essays only when you need to.

---

## Environment variables

Names only. Never commit values. Set them in Vercel for Production and Preview, and in `.env.local` for local work.

**Public (built into the browser code, so they are not secret):**

| Name | Purpose |
| --- | --- |
| `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`, `VITE_FIREBASE_MEASUREMENT_ID` | Firebase web config |

Never give a secret a `VITE_` prefix. Vite writes those values into the public JavaScript.

**Server, required:**

| Name | Used by | Purpose |
| --- | --- | --- |
| `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` | `api/_lib/shared.ts`, the prerender script | Firebase Admin service account |
| `ANTHROPIC_API_KEY` | `api/feedback.ts`, `api/check-practice.ts`, `api/chat.ts`, Telegram marking, sample generation | Claude API |
| `NONCE_SECRET` | `api/_lib/seal.ts` and the endpoints that use it | Derives the keys that seal reports and verification codes. The API throws without it. Changing it makes sealed reports unreadable |
| `CRON_SECRET` | `api/_lib/cronAuth.ts` | Required on Vercel, in every environment including previews. Without it, cron and webhook calls are refused |
| `ADMIN_LOGIN`, `ADMIN_PASSWORD` | `api/staff-login.ts` | Admin panel sign-in. Use a long random password (20+ characters) |
| `OWNER_EMAIL` | `api/staff-login.ts` | The owner's own account. The admin panel also needs that signed-in session. Defaults to the owner's address in code |
| `RESEND_API_KEY`, `RESEND_FROM` | `api/_lib/routes/emailCode.ts` | Sign-in code emails |
| `TELEGRAM_TOKEN` | `api/report.ts`, `api/notify-teacher.ts` | Staff bot token |
| `CHAT_ID` | `api/report.ts` | Chat that receives bug reports |
| `TELEGRAM_TEACHERS_CHAT_ID` | `api/notify-teacher.ts` | Chat for teacher notifications |
| `TELEGRAM_STUDENT_BOT_TOKEN` | `api/_lib/telegramApi.ts` | Student bot token |
| `TELEGRAM_ADMIN_IDS` | `api/_lib/studentBot.ts`, `api/_lib/samples/review.ts` | Comma-separated IDs allowed to use the bot's `/admin` command |

**Server, optional:**

| Name | Purpose |
| --- | --- |
| `ADMIN_TELEGRAM_CHAT_ID` | Where new sample answers are sent for approval. Defaults to the first ID in `TELEGRAM_ADMIN_IDS` |
| `SAMPLES_MODEL` | Model for sample titles and study notes. Default `claude-haiku-5-5` |
| `VERCEL_DEPLOY_HOOK_URL` | Deploy hook for `main`. Approving a sample calls it to rebuild the public pages. Anyone with this URL can start builds, so keep it secret |
| `TESTER_PASSWORD` | Password for the shared tester account. At least 12 characters. Unset, the tester account is switched off |
| `PUBLIC_HOSTS` | Comma-separated domains the `api/not-found.ts` helper may fetch the app from. Default `writeready.uz,www.writeready.uz` |
| `QUESTIONS_PRERENDER` | Set to `skip` to build without reading published samples (the `/questions` pages come out empty) |

**Set by Vercel automatically:** `VERCEL_ENV`, `VERCEL_URL`.

**Used only by the emulator tests:** `FIREBASE_AUTH_EMULATOR_HOST`, `FIRESTORE_EMULATOR_HOST`, `GCLOUD_PROJECT`.

**Not read by the code:** `VITE_LOGIN`, `VITE_PASSWORD`, `VITE_IMGBB_API` (removed, so delete them from Vercel if they are still there), and `GEMINI_API_KEY` (an old `.env` entry).

---

## How essays are scored

1. **Pre-check** (`api/pre-check.ts`). The server checks the student's plan and takes one report from their allowance: the monthly plan, a bonus, or the free weekly report. It returns a one-use token, valid for 3 minutes.
2. **Marking** (`api/feedback.ts`). The server spends the token, sends the essay (and the chart, for Task 1) to `claude-sonnet-5` (`ALLOWED_MODEL`), and streams the report back to the browser.
3. **The prompt.** It contains the official IELTS public band descriptors (`scripts/ielts-official-band-descriptors.md`, May 2023 version) and a step-by-step method. The model writes its evidence for each criterion first, then the band that evidence supports, so the same essay gets the same bands.
4. **The overall band is worked out in code**, in `api/_lib/bandScore.ts`. The model's own overall is never used. `normalizeScores` takes the mean of the four criteria, rounded to the nearest half band, with .25 and .75 rounding up (6.25 → 6.5, 6.75 → 7.0). `ScorePatch` in `api/feedback.ts` replaces the scores in the stream with these values. The site imports the same file through the `@shared/bandScore` alias.
5. **Failures are refunded.** A report that fails, or comes back without usable scores, is refunded and is not saved.
6. **Same essay, same report.** A saved report is reused when the same essay is sent again. A nearly identical edit keeps the earlier bands unless the changed words clearly move a criterion (`api/_lib/savedReports.ts`).
7. **The free weekly report** uses the same prompt and scoring. It leaves out the extra sections.

Other Claude calls: the practice-sentence check (`api/check-practice.ts`) and the help chat (`api/chat.ts`) use `claude-haiku-5-5`. Sample generation uses `SAMPLES_MODEL`. The student Telegram bot marks essays with the same `startMarking` as the web app.

**Calibration.** `scripts/test-essays.ts` holds reference essays with expected bands. `scripts/compare-band-scores.ts` marks them with the live prompt. This **costs money** (see [Tests and checks](#tests-and-checks)). Run it after any prompt change.

---

## Project layout

```
api/                      Serverless functions (one file per endpoint)
  feedback.ts             Essay marking; streams the report
  pre-check.ts            Takes one report from the allowance; signs the token
  check-practice.ts       Practice-sentence checks
  chat.ts                 Help chat
  combined.ts             Serves the smaller endpoints (routes in vercel.json)
  staff-login.ts          Admin, center and teacher sign-in
  center-student.ts       Center enrolment and student changes
  verify.ts               Score-card verification
  _lib/                   Shared server code
    bandScore.ts          Band rules (no imports; also used by the site as @shared/bandScore)
    stockPhrases.ts       Word lists for Lexical Resource
    savedReports.ts, charges.ts, essayGuard.ts, emailCode.ts, emailGate.ts, seal.ts
    routes/               Handlers behind combined.ts (Telegram, email codes, samples, PDFs, ...)
    samples/              Sample-answer consent, generation and approval
src/
  App.tsx                 Routes
  pages/                  Public pages, feedback, dashboard, staff portals
  pages/writing/          Mock, Practice, Relax and Quick write
  pages/writing/admin/    Admin panel sections
  components/             UI and layout
  firebase/               Firebase client setup
  hooks/, contexts/, lib/ Hooks, React contexts, plans, pricing, PDFs, reports
scripts/                  Tests, calibration, build helpers, question prerender
docs/requirements/        Product, technical, flow, design, schema and plan documents
firestore.rules           Firestore security rules (published by hand, see Deployment)
vercel.json               Rewrites, security headers, function time limits, cron jobs
vite.config.ts            Vite, PWA, and @shared routing for vercel dev
DESIGN.md, PRODUCT.md     Design system and product context
```

### Main routes

| Route | Page |
| --- | --- |
| `/` | Landing page |
| `/auth` | Sign in and sign up |
| `/dashboard` | Student dashboard and report history |
| `/writing/mock`, `/writing/practice`, `/writing/relax`, `/writing/quick` | Writing modes |
| `/feedback/:id` | A feedback report |
| `/human-review/:id` | A Human Check review |
| `/level-test` | Level test |
| `/pricing`, `/account` | Plans and account |
| `/faq`, `/blog`, `/blog/:slug`, `/privacy`, `/terms` | Public information |
| `/questions`, `/questions/:taskType/:slug` | Public sample answers |
| `/join/:token` | Learning-center invite link |
| `/tg/:code` | Telegram account link |
| `/v`, `/v/:code` | Score-card verification |
| `/center-admin` | Learning-center portal |
| `/teacher-portal` | Teacher portal |
| `/admin` | Admin panel |

---

## Tests and checks

There is no `npm test`. The checks are below.

### npm scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Vite dev server, no API (use `vercel dev`) |
| `npm run build` | Type-checks with `tsc -b`, runs `vite build`, then `scripts/prerender-questions.tsx` (question pages and `sitemap.xml`) |
| `npm run preview` | Serves the built files, no API |
| `npm run lint` | oxlint |
| `npm run og:image` | Builds the Open Graph image (`scripts/build-og-image.sh`) |
| `npm run pwa:icons` | Builds the PWA icons (`scripts/build-pwa-icons.sh`) |

Two more checks, outside the npm scripts:

- `npx tsc -p tsconfig.api.json --noEmit` type-checks `api/`. The build does not check it.
- The prerender step needs the `FIREBASE_*` variables. Without them, a local build creates an empty question list. A production build without them fails, unless `QUESTIONS_PRERENDER=skip` is set.

### Offline tests

These need no network, no emulator and no AI. Run each with `npx tsx`:

```bash
npx tsx scripts/test-seo.ts                 # titles, descriptions, sitemap, robots, favicons
npx tsx scripts/test-links.ts               # every internal link leads to a route
npx tsx scripts/test-stock-phrases.ts       # stock-phrase lists
npx tsx scripts/test-lexical-scaling.ts     # Lexical Resource limits for longer essays
npx tsx scripts/test-reductive-words.ts
npx tsx scripts/test-writing-trace.ts       # writing record (time and pasted share)
npx tsx scripts/test-security-fixes.ts      # sentence cap, refund budget, staff tokens, cron secret
npx tsx scripts/test-email-code.ts          # email codes and the email gate
npx tsx scripts/test-student-bot.ts         # Telegram student bot
npx tsx scripts/test-score-store.ts         # saved reports and score-card verification
npx tsx scripts/test-samples.ts             # sample answers: consent, credit, approval
npx tsx scripts/test-center-insights.ts     # center overview and attention list
npx tsx scripts/test-center-invite.ts
npx tsx scripts/test-center-pool.ts
npx tsx scripts/test-charges.ts
npx tsx scripts/test-mock-exam.ts
npx tsx scripts/test-plan-cycle.ts
npx tsx scripts/test-practice-clock.ts
npx tsx scripts/test-level-test.ts
npx tsx scripts/test-score-consistency.ts
npx tsx scripts/test-center-invite-flow.ts  # invite link through the real route, in-memory database
npx tsx --tsconfig tsconfig.scripts.json scripts/test-report-json.ts      # reading a report past JSON slips
npx tsx --tsconfig tsconfig.scripts.json scripts/test-report-stream.ts    # reading a report while it streams
npx tsx --tsconfig tsconfig.scripts.json scripts/test-prompt-cache.ts     # cached part of the marking prompt
npx tsx --tsconfig tsconfig.scripts.json scripts/test-center-pricing.ts   # center quotes never below AI cost
npx tsx --tsconfig tsconfig.scripts.json scripts/test-prerender.tsx       # built question pages, head tags, sitemap
```

Two tests need the Firebase emulators. The top of each file says how to start them:

- `scripts/test-email-code-auth.ts`: Auth emulator.
- `scripts/test-staff-rules.ts`: Auth and Firestore emulators. The Firestore emulator needs Java 21.

### Paid checks

`scripts/compare-band-scores.ts` calls the Claude API on every reference essay. Run it with `--dry` first to see the estimated cost. Nothing is sent with `--dry`. Use `--limited` to grade only the score-only form, and `--runs=N` to repeat each essay.

---

## Deployment

- **Hosting:** Vercel. `vercel.json` sets the rewrites, the security headers, the time limits for `feedback.ts` (300 s) and the other functions, and the cron jobs. The build is `npm run build`.
- **Environments:** set variables for Production and Preview. Preview deployments use the same live database and AI keys, so they need the same secrets, including `CRON_SECRET`.
- **Cron:** `/api/bot-daily` runs every hour from 01:00 to 18:00 UTC, as set in `vercel.json`.
- **Firestore rules are not deployed by Vercel.** The repo has no `firebase.json`. When `firestore.rules` changes, publish it in the Firebase console (Firestore → Rules). Deploy code that works with both the old and new rules before publishing the rules.
- **Telegram webhook.** After the bot token changes, re-register the webhook:

  ```bash
  curl -H "Authorization: Bearer $CRON_SECRET" "https://www.writeready.uz/api/telegram?force=1"
  ```

- **Sample answers.** Approving a sample in Telegram calls `VERCEL_DEPLOY_HOOK_URL`, which rebuilds the public pages. Samples go live with the next build. To take one down, set its `status` to `rejected` in the Firebase console, then redeploy.
- **Content-Security-Policy** is sent as **Report-Only** in `vercel.json`, so it cannot break the site. After browsing every page while signed in and out, rename the header to `Content-Security-Policy` to enforce it.

---

## Security notes

- **Staff sign-in** runs on the server (`api/staff-login.ts`). Repeated wrong guesses are slowed down.
- **Roles come from the sign-in token**, never from an email address: `{ staff: 'admin' }`, `{ staff: 'center', centerId }` or `{ staff: 'teacher', teacherId }`. Only the server writes these claims (`staffTokenOf` in `api/_lib/shared.ts`).
- **Teacher logins** are kept in `teacherAuth`, which no browser can read.
- **Centers** change their students only through `api/center-student.ts`, and only within their paid places.
- **Email codes:** 20 wrong codes per address a day (`api/_lib/emailCode.ts`). A password account needs a confirmed email to use the site or the API (`api/_lib/emailGate.ts`).
- **One credit, one report.** Each report token works once. Reports with more than 100 sentences are refused before they are charged (`api/_lib/essayGuard.ts`).
- **Secrets stay on the server.** `NONCE_SECRET` has no default: the code throws rather than use a known key. Admin credentials are not `VITE_` variables.
- **`/feedback/...` links** do not start a report by themselves unless the writing page just opened them (`src/lib/feedbackIntent.ts`). The link carries the whole essay, so anyone can build one.
- **Blog posts** are stored as HTML and cleaned before display (`src/lib/sanitizeHtml.ts`).
- **Tester account:** off unless `TESTER_PASSWORD` is set to at least 12 characters. Five wrong passwords per network per hour are allowed.

---

## Troubleshooting

| Symptom | Likely cause |
| --- | --- |
| Every `/api/...` call returns 404 | You are running `npm run dev`. Use `vercel dev` |
| Sign-in code email never arrives | `RESEND_API_KEY` or `RESEND_FROM` is missing |
| "NONCE_SECRET is not set" | `NONCE_SECRET` is missing from the environment |
| Cron or Telegram webhook call returns 401 | `CRON_SECRET` is missing, or the request does not send it as a bearer token |
| `/questions` is empty locally | Expected without `FIREBASE_*` variables, or with `QUESTIONS_PRERENDER=skip`. The live site has the pages |
| Production build fails with "FIREBASE_* variables are missing" | Set the `FIREBASE_*` variables, or `QUESTIONS_PRERENDER=skip` |
| Admin panel refuses the password | `ADMIN_LOGIN` and `ADMIN_PASSWORD` must match Vercel; the owner must also be signed in on the main site |

---

## Documentation

| File | What it covers |
| --- | --- |
| [`docs/requirements/01-product-requirements.md`](docs/requirements/01-product-requirements.md) | Product requirements: users, scope, functional requirements, plans, risks, open questions |
| [`docs/requirements/02-technical-requirements.md`](docs/requirements/02-technical-requirements.md) | Stack, architecture, endpoints, scoring rules, data, auth, environment, release |
| [`docs/requirements/03-app-flow.md`](docs/requirements/03-app-flow.md) | Site map, user flows and error paths |
| [`docs/requirements/04-design-brief.md`](docs/requirements/04-design-brief.md) | Creative direction, colour, type, layout and components |
| [`docs/requirements/05-background-schema.md`](docs/requirements/05-background-schema.md) | Firestore collections, relationships, indexes and the rules the schema must keep |
| [`docs/requirements/06-implementation-plan.md`](docs/requirements/06-implementation-plan.md) | Ground rules, status, phases, release testing checklist, owner decisions |
| [`DESIGN.md`](DESIGN.md) | Design system: colour tokens, type and components |
| [`PRODUCT.md`](PRODUCT.md) | Product context for design work: platform and users |
| [`scripts/ielts-official-band-descriptors.md`](scripts/ielts-official-band-descriptors.md) | The official IELTS band descriptors used by the scoring prompt |

The `docs/requirements/` files are a snapshot written in October 2026. If they disagree with the code, the code is right; update the document.
