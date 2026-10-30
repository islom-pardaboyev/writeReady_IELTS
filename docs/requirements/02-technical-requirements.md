# WriteReady IELTS: Technical Requirements Document (TRD)

Status: baseline written 2026-10-25 from the repository (`package.json`, `README.md`, `firestore.rules`, `DESIGN.md`) and recent work notes.
Companion documents: [PRD](01-product-requirements.md), [App flow](03-app-flow.md), [Design brief](04-design-brief.md), [Schema](05-background-schema.md), [Implementation plan](06-implementation-plan.md).

---

## 1. Stack

| Layer | Technology | Where |
|-------|-----------|-------|
| Front end | React 19, TypeScript (strict), Vite 8, React Router 7 | `src/` |
| Styling | Tailwind CSS v4, Radix UI primitives, shadcn-style components, Lucide icons | `src/index.css`, `src/components/` |
| Rich text | TipTap 3 (blog and admin editors) | `src/` |
| Animation | GSAP | `src/` |
| PDF and Word | jsPDF, html2canvas, docx | `src/lib/` |
| PWA | vite-plugin-pwa | `vite.config.*`, `scripts/build-pwa-icons.sh` |
| Back end | Vercel serverless functions, one file per endpoint, Node runtime | `api/` |
| Shared server code | `api/_lib/` (scoring, saved reports, samples, centers, Telegram bot) | `api/_lib/` |
| Auth and data | Firebase Auth, Cloud Firestore (client SDK in browser, Admin SDK on server) | `src/firebase/`, `api/_lib/` |
| AI | Anthropic SDK (`@anthropic-ai/sdk`) | `api/feedback.ts`, `api/chat.ts`, `api/_lib/samples/` |
| Email | Resend (sign-in codes) | `api/_lib/emailCode.ts` |
| Bots | Telegram Bot API (teacher and admin bot, student bot) | `api/telegram`, `api/_lib/studentBot.ts` |
| Validation | Zod 3 | where used |
| Hosting | Vercel (Production and Preview), Vercel cron | `vercel.json` |
| Tests | Plain `tsx` scripts, no test runner; Firebase emulators for two suites | `scripts/` |
| Lint | oxlint | `npm run lint` |

Node and package versions: see `package.json` (TypeScript 6, Vite 8, React 19.2).

## 2. Architecture

```
Browser (React SPA, PWA)
  │  Firebase Auth (sign-in) and Firestore (reads allowed by rules)
  │  fetch() to /api/* (essay reports stream back)
  ▼
Vercel
  ├── Static site (Vite build) + pre-rendered /questions pages + sitemap
  └── api/* functions (one file = one endpoint; api/combined.ts routes several)
        │  Firebase Admin SDK (bypasses rules)
        │  Anthropic API (claude-sonnet-5 reports; claude-haiku-5-5 chat, practice checks and samples)
        │  Resend (email codes), Telegram Bot API, Vercel deploy hook
        ▼
Firestore (one Firebase project shared by production and local development)
```

Key points:

- **The rules are the first line of defence in the browser; the server is the second.** Anything written only by the server has no client write rule on purpose (see `firestore.rules`). Server-only collections have no rule at all, so no browser can read them.
- **The overall band is computed in one shared file** (`api/_lib/bandScore.ts`, imported by the front end through `@shared/...`). The browser, the database and every chart use this file.
- **Streaming:** the feedback endpoint streams the report as JSON text; the browser reads it with `src/lib/reportStream.ts` and shows progress in `src/components/report/ReportLoader.tsx`.
- **Function limit:** Vercel Hobby allows 12 functions per deployment. Endpoints are grouped (for example `api/combined.ts`, `api/_lib/routes/*`) and registered in `vercel.json`. Adding an endpoint may need an existing one folded in.
- **Local development:** `vercel dev` (port 3000) runs the front end and the functions. `npm run dev` (Vite, port 5173) serves the site only; every API call returns 404.

## 3. Front-end structure

| Folder | Content |
|--------|---------|
| `src/pages/` | Routes (landing, dashboard, feedback, staff portals, public pages) |
| `src/pages/writing/` | Mock, Practice, Relax and Quick write |
| `src/pages/writing/admin/` | Admin panel sections |
| `src/components/` | UI, layout, feedback report, staff portal components |
| `src/firebase/` | Firestore and Auth helpers |
| `src/hooks/` | React hooks (feature flags, drafts, Human Check) |
| `src/lib/` | Plans, PDFs, report stream reading, writing record, centers, pricing, centers insights, invite client |

Route list: see `README.md` (Main routes). Notable routes: `/feedback/:id`, `/human-review/:id`, `/center-admin`, `/teacher-portal`, `/admin`, `/join/:token`, `/v/:code` (score-card check), `/questions/...`.

## 4. Back-end endpoints (main ones)

| Endpoint | Purpose | Auth |
|----------|---------|------|
| `api/pre-check` | Checks plan and allowance, takes one report, returns a token valid 3 minutes and usable once | Student Firebase ID token |
| `api/feedback` | Spends the token, checks the essay (sentence cap 100, refund budget 5 per day), calls Claude, streams the report, saves it | Token from pre-check |
| `api/check-practice` | Checks one practice sentence with AI | Student |
| `api/chat` | Help chat (Haiku), limited per user | Student; refuses when the limit cannot be checked |
| `api/staff-login` | Password sign-in for admin, centers and teachers; mints a custom token with a role claim | Password; slowed by repeated wrong tries |
| `api/email-code` | Sends and checks emailed sign-in codes (20 wrong codes per address per day) | Public, rate limited |
| `api/center-student` | Center's students: create (admin only), rename, remove, read scores | Center token |
| `api/center-invite` (`routes/centerInvite.ts`) | Create, status, terminate, peek, join, leave an invite link | Center token for create/status/terminate; student token for join/leave; peek public |
| `api/verify` | Public score-card check at `/v/:code` | Public |
| `api/report-pdf` | Re-downloads a sealed report as PDF | Student |
| `api/bot-link` | Opens a report or connect link from the student bot after sign-in | Student |
| `api/telegram` | Webhook for the teacher and admin bot; `?force=1` re-registers it | Telegram secret; cron secret for setup |
| cron | Scheduled jobs, called by Vercel with `CRON_SECRET` | Cron secret |
| Sample consent and approval | Student shares a Band 7+ essay; admin approves in Telegram; approval calls the deploy hook | Student / Telegram admin chat only |

## 5. Scoring pipeline (must hold)

1. **Pre-check** takes one allowance: monthly plan, bonus, or the free weekly report. It returns a signed token. Token = HMAC signed with `NONCE_SECRET`, 3 minutes, single use (`used_report_tokens`).
2. **Essay guard** (`api/_lib/essayGuard.ts`): refuses an essay with more than 100 sentences before any charge. Five refunds a day at most for reports the AI had already started.
3. **Marking** (`api/feedback.ts`): one model call, `claude-sonnet-5`. The prompt has two halves:
   - a **cached half** (band descriptors and method). It must be identical between calls; `scripts/test-prompt-cache.ts` checks it;
   - a **variable half** (the essay, word count, and the scaled Lexical Resource limits from `lengthLine()`).
4. **Evidence first, band second.** The model writes evidence, then reasoning, then bands.
5. **Overall band in code** (`api/_lib/bandScore.ts`, official IELTS rounding). The model's own total is ignored.
6. **Saved reports** (`api/_lib/savedReports.ts`): a saved report is reused for the same essay. A near-identical essay is anchored: its bands stay unless the changed words move a criterion. Saved reports are sealed with a server key.
7. **Refunds:** a failed or score-less report is refunded and not saved.
8. **Score test** (admin): same prompt as the free report, shows bands only, saves nothing, spends no allowance, still costs one AI call.
9. **Stock phrases** (`api/_lib/stockPhrases.ts`): a fixed list. Always-flagged phrases count as at most three word-choice errors; watch-list phrases count only when three or more appear together.
10. **Make it sound like you** does not change the band and is never an AI-detection result.

Open technical risk: scores on long Task 2 essays were low on one Cambridge sample (see the scorer notes under [Open items](#10-security-and-open-items)).

## 6. Data

Full schema: [05-background-schema.md](05-background-schema.md).

- Firestore is the only database. Keys in documents are camelCase or snake_case as they were first written; do not rename existing collections.
- Server-only collections: `saved_reports`, `score_locks`, `score_verifications`, `report_archive`, `bot_*`, `teacherAuth`, `centerInvites`, `used_report_tokens`, `login_limits`, `chat_limits`, `report_limits`, `user_reports`.
- Writes from the browser are limited by `firestore.rules` to fields listed in each rule (allow-lists with `hasOnly`).
- Counters (blog likes, comment likes) move by exactly one and only with the matching like document in the same batch.
- Balance can only go down, only with `lastReviewId`, and a Human Check review can be created only for that id.

## 7. Authentication and roles

- **Students:** password (email must be confirmed), Google, or emailed code (custom token, no claims). `signedIn()` in the rules and `api/_lib/emailGate.ts` enforce the confirmed-email rule.
- **Staff:** signed in through `api/staff-login.ts`, which mints a **custom token with a role claim**: `{ staff: 'admin' }`, `{ staff: 'center', centerId }` or `{ staff: 'teacher', teacherId }`. Staff are recognised only by these claims (`staffTokenOf` in `api/_lib/shared.ts`), never by email.
- **Admin panel** also needs the owner's signed-in session on the main site (`OWNER_EMAIL`).
- Staff tokens must not come from browser input. Only the server sets claims.

## 8. Environment variables

See the table in `README.md`. Required in production: `NONCE_SECRET`, `CRON_SECRET`, `ADMIN_LOGIN`, `ADMIN_PASSWORD` (20+ characters), `ANTHROPIC_API_KEY`, `FIREBASE_*` (Admin SDK), `RESEND_*`, Telegram tokens. Optional: `TESTER_PASSWORD` (12+ characters; enables the shared tester login), `SAMPLES_MODEL`, `ADMIN_TELEGRAM_CHAT_ID`, `VERCEL_DEPLOY_HOOK_URL`, `QUESTIONS_PRERENDER` (leave unset).

Rule: no secret in a `VITE_` variable. Delete `VITE_LOGIN`, `VITE_PASSWORD`, `VITE_IMGBB_API` if they exist.

## 9. Build, test and release

| Command | What it does |
|---------|-------------|
| `npm run dev` | Vite dev server (site only) |
| `vercel dev` | Site and API on port 3000 (use for anything that calls the API) |
| `npm run build` | `tsc -b` (strict type-check), `vite build`, then `scripts/prerender-questions.tsx` (question pages, JSON, chart images, sitemap) |
| `npm run lint` | oxlint |
| `npx tsx scripts/test-*.ts` | Offline tests (no AI, no money). List in `README.md`. |
| `npx tsx --tsconfig tsconfig.scripts.json scripts/...` | Tests that need the scripts config (report JSON, prompt cache, center pricing, prerender) |
| `scripts/compare-band-scores.ts --dry` | Shows the cost of a calibration run; without `--dry` it calls the paid API |

Release steps:

1. Run `npm run lint` and `npm run build`.
2. Run the offline tests that touch the change.
3. Deploy the code to Vercel first.
4. Publish `firestore.rules` in the Firebase console **after** the code is live (publishing rules first locks out staff; see the staff-role checklist in `README.md`).
5. Check a fresh report in the browser before telling students about it.

Emulator tests need Java 21 for the Firestore emulator. This machine has no Java, so `scripts/test-staff-rules.ts` and `scripts/test-email-code-auth.ts` have not been run here. The center invite tests use a fake Firestore (`scripts/lib/fakeFirestore.ts`).

## 10. Non-functional requirements and controls

| Area | Requirement | Current control |
|------|-------------|-----------------|
| Cost control | Paid calls only with owner approval during development | Dry-run flags; memory rule for the team |
| Abuse | Chat, bug reports, email codes, sign-in rate-limited | Limits in `chat_limits`, `login_limits`, email code rules; refuse when the limit cannot be read |
| Essay size | Max 100 sentences per report | Essay guard, before charge |
| XSS | Blog HTML cleaned before display | `src/lib/sanitizeHtml.ts` |
| Headers | Security headers in `vercel.json` | CSP is **Report-Only** until browsing is checked on every page |
| Links | `/feedback/...` links cannot start a report by themselves | `src/lib/feedbackIntent.ts`; the link carries the essay, so anyone can build one |
| Privacy | Analytics off until consent | `src/lib/consent.ts` |
| Accessibility | Keyboard focus ring, contrast ≥ 4.5:1 for text (the accent system keeps at least 5.4:1) | DESIGN.md |
| Performance | First score quickly; PDF generated in the browser | Streaming; Vercel regions as configured |

### Open items (from the 2026-10-14 pentest and later notes)

These are for the owner to decide or schedule. Each one is a real gap, not a hypothetical.

1. Center and teacher passwords are stored in plaintext and shown in the admin panel. Move to hashed passwords with a reset flow.
2. The CSP is still Report-Only. Enforce it after a full browse of signed-in and signed-out pages.
3. Anonymous `/api/chat` and `/api/email-code` can be run up from many IP addresses.
4. The shared tester account is off unless `TESTER_PASSWORD` is set in Vercel. If the tester login "stops working", that setting is missing.
5. Scorer: deploy the Lexical Resource and rule fixes and rerun the Cambridge sample set (needs an owner yes; about 18 AI calls).
6. Centers deleted by the admin still leave students attached.

## 11. Quality bar for changes

- A change to scoring, rules, or money needs an offline test in `scripts/` and a line in the release notes.
- A change to a `firestore.rules` allow-list needs a test case (see `scripts/test-security-fixes.ts` and `scripts/test-staff-rules.ts`).
- Front-end changes are checked in light and dark mode, and at phone width, before they are called done.
- UI copy in both Uzbek and English is checked by a native speaker before a launch; do not claim a feature in copy that the code does not do (for example, "you can leave this page" is not allowed in the report loader).
