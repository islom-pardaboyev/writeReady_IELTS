# What WriteReady does today (full inventory)

Date: 2026-10-12. Read from the code (`src/pages`, `src/components`, `api/`, `vercel.json`), not from the docs. Where a feature exists in code but not in `README.md` or `PRODUCT.md`, it is marked **(not in docs)**. "Partial" means the code has the start of it, not the full promise.

Prices are in so'm per month, as set in `src/lib/plans.ts`.

## 1. Students

### Writing (the core)
| Feature | Where | Notes |
|---|---|---|
| Four writing modes | `/writing/mock`, `/practice`, `/quick`, `/relax` | Mock is timed; Relax lets the student type their own question |
| AI report: band per criterion, overall band | `api/feedback.ts`, `api/pre-check.ts` | Overall band worked out in code with IELTS rounding (`api/_lib/bandScore.ts`) |
| Sentence-by-sentence corrections, grammar points, model answer | report page `/feedback/:id` | Explanations in Uzbek or English |
| Vocabulary with Uzbek meanings | report | |
| Task 1 chart sent with the essay | `src/lib/task1Chart.ts` | Image or PDF |
| Automatic refund for failed reports | `api/feedback.ts` | |
| Essay highlights | `src/lib/essayHighlights.ts` | |
| Draft saved automatically | `DraftSavedStatus` | |
| Download a report as PDF | `api/routes/reportPdf.ts`, dashboard | Last 3 reports on Basic, 10 on Premium (`src/lib/plans.ts`) |
| Sentence practice on the report page | `src/pages/FeedbackPage.tsx`, `api/check-practice.ts` | Student writes one sentence using a vocabulary or grammar point from their report; AI checks it. Paid plans only; capped at 30 a day |
| Help chatbot | `src/components/ui/ChatBot.tsx`, `api/chat.ts` | Haiku 4.5, under 150 words; refers money and bugs to @writeready_admin |
| Score test (admin only) | Admin, Settings | Marks an essay without spending a report or saving it |

### Account and plans
| Feature | Where |
|---|---|
| Free: 1 full report a week | `README.md` |
| Basic 19,000 / Standard 29,000 / Premium 49,000 a month; Customizable packs; Lifetime | `src/lib/plans.ts`, `/pricing` |
| Pay by card transfer, then send receipt to Telegram; activation within 24 hours | `src/pages/PricingPage.tsx` |
| Human Check balance (top-up from 50,000 so'm) | Pricing and Human Check dialogs |
| Account page: AI checks used this month, plan, balance | `/account` |
| Sign in: email, Google, email code | `/auth`, `/verify`, `api/_lib/routes/emailCode.ts` **(not in docs)** |
| Installable app (PWA) with update prompt | `index.html`, `src/components/ui/AppUpdater.tsx` **(not in docs)** |
| Dashboard: essays checked, best band, day streak, progress to next band, history | `/dashboard` **(not in docs)** |

### Human Check
| Feature | Where |
|---|---|
| Student asks a real teacher to review an essay | `/human-review/:id` |
| Price and platform fee set by admin | Admin, Settings |

### Sample answers (public, search-driven)
| Feature | Where |
|---|---|
| Band 7+ sample answers for each bank question, with chart, outline, vocabulary, grammar, related questions | `/questions/:task/:slug` |
| Student can share their own Band 7+ essay anonymously, with consent (at most 3 a day) | `src/components/feedback/SampleConsentCard.tsx`, `api/_lib/samples/consent.ts` |
| Admin approves or rejects each new sample in Telegram | `api/_lib/samples/review.ts` |

### Level test **(not in docs)**
| Feature | Where |
|---|---|
| Free English grammar test, 40 questions, A1 to C2, about 20 minutes, no sign-up | `/level-test`, `src/lib/levelTest*.ts` |
| Search-friendly title in English and an Uzbek line in the description | `src/lib/levelTestMeta.ts` |
| Nothing is saved on the server | `LevelTestPage.tsx` |

### Telegram bot for students **(not in docs)**
| Command or feature | Where |
|---|---|
| `/start`, `/help`, `/account`, `/check`, `/tips`, `/word`, `/invite`, `/contact`, `/cancel` | `api/_lib/studentBot.ts` |
| Daily English word (hourly job, Tashkent time) | `api/_lib/routes/botDaily.ts`, `vercel.json` |
| "Your free check is back" reminder | `api/_lib/studentBot.ts` |
| Link the Telegram account to the site: `/tg/:code` | `TelegramLinkPage.tsx` |
| Broadcast messages from admin | `api/_lib/routes/botBroadcast.ts` |

### Other student pages
- **FAQ** `/faq`, **Blog** `/blog`, **Privacy** `/privacy`, **Terms** `/terms`.
- **Maintenance page** shown to students when maintenance mode is on (`/api/maintenance`).
- **Announcements** shown on the site.

## 2. Learning centers

| Feature | Where |
|---|---|
| Center portal sign-in | `/center-admin`, `src/components/staff/StaffLogin.tsx` |
| Overview: places used, average band, AI reports today, contract end, last active | Center portal |
| Student list with search; status: active, ending soon, expired, no end date | Center portal |
| Student plan and contract dates | Center portal |
| Analytics: students by band score; reload | Center portal |
| Invite link: 10-minute link and QR code, students join with it | `/join/:token`, `InviteLinkPanel.tsx`, `api/_lib/centerInvite.ts` **(not in docs)** |
| Center can read its students' report scores only; cannot write anyone's profile | `api/center-student.ts` (in `README.md`) |
| Seat prices: volume discounts 10 to 40% from 1 to 100 seats; floor at AI cost | `src/lib/centerPricing.ts` **(not in docs)** |

## 3. Teachers

| Feature | Where |
|---|---|
| Teacher portal: reviews Waiting, Requested, Checked | `/teacher-portal` |
| Earnings: this month, last month, all time; "You earn" = price minus platform fee | `src/firebase/teachers.ts` |
| Upload the feedback document | Teacher portal |
| Notified in a Telegram chat when a review arrives | `api/notify-teacher.ts` (in `README.md`) |

## 4. Admin (owner)

Reached at `/admin`. Sections in `src/pages/writing/admin/`:

| Section | What you can do |
|---|---|
| Users | Find a user; all users; paying users; new today; change plan, balance, bonus, free weekly report |
| Prompts | Add Task 1 and Task 2 prompts (question bank); approve sample answers |
| Blog | Write and publish posts |
| Announcements | Post notices to students |
| Leaderboard | Bonus reports for leaders |
| Teachers | Add and manage teachers |
| Centers | Add learning centers; set plan, student limit, contract; invite link |
| Telegram bot | Broadcasts and bot settings |
| Settings | Human Check price, your fee per review, show Human Check to students, score test |
| Maintenance | Switch maintenance mode on, with a countdown; staff portals stay open |

Admin sign-in is server-checked (`api/staff-login.ts`), and the admin also needs the site owner's own signed-in session.

## 5. Strengths in the code (for the board and for marketing)

1. **Band rounding and refunds are enforced in code**, not left to the AI (`api/_lib/bandScore.ts`, `api/feedback.ts`).
2. **Uzbek explanations** in reports and in sample answers.
3. **Public, search-indexed pages** (sample answers and the level test) that cost nothing to run.
4. **A consented essay library** is built in: sharing with consent, a Band 7+ check, admin approval, and removal of obvious personal details. This is the start of the data asset the Monopoly lens asked about.
5. **Learning-center workflow**: invite links, seat limits, contract end dates and analytics, all in one place.
6. **Staff access is locked down**: role-based sign-in tokens, a centre sees only its own students, and rules are tested (`scripts/test-staff-rules.ts`).
7. **Test suite**: about 20 `test-*` scripts in `scripts/` covering scoring, centers, samples, the bot and the level test.

## 6. Hali bajarilmagan ishlar (keyingi qadamlar)

These are next steps, not defects. Each one is listed so it is not forgotten.

- AI bandni o'qituvchi bahosi bilan solishtirish: 30 ta esse (`scripts/compare-band-scores.ts` shu uchun).
- Staging muhiti: hozir bitta Firebase bazasi ishlatiladi. Sinov uchun alohida baza kerak.
- To'lovlarni avtomatik tasdiqlash: hozir har bir chek qo'lda tekshiriladi.
- Yordam chati va Terms o'rtasida qaytarish (refund) qoidasini bir xil qilish (`api/chat.ts` bilan Terms).
- Mavzuga oid akademik lug'at ro'yxatlari (sahifa ichida gap tuzish bor, lekin mavzu bo'yicha alohida lug'at bo'limi yo'q).
- `README.md` va `PRODUCT.md` ga daraja testi, Telegram bot va taklif havolasini qo'shish.

## 7. Not in this inventory

- Admin panel's internal details and the live database contents (not read).
- Real usage numbers and revenue (none exist yet).
- Human Check's current price (set in the admin, not in the repo).
