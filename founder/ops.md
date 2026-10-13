# Operations: WriteReady IELTS

Date: 2026-10-12. Built from your repo (`vercel.json`, `api/`, `src/pages/PricingPage.tsx`, `README.md`, `PRODUCT.md`) and from public price pages read today. I did not use the product, the admin panel or your accounts, so anything about how you run it day to day is inferred from code and marked.

**Three facts from the code that change the plan**

1. **Payment is a manual card transfer.** The pricing page tells the student to transfer the amount to a card and send the receipt, with their sign-up email, to your Telegram account. It promises activation "within 24 hours of your message" (`src/pages/PricingPage.tsx`). There is no payment processor. That means every sale needs a human, and a deadline-panic buyer waits up to a day.
2. **The comments describe Vercel's free plan.** `api/_lib/routes/botDaily.ts` says "the free plan allows one daily job per hour". Vercel's pricing page says "Our Hobby plan is for personal, non-commercial use." A paid, public product on Hobby is a risk (see risk 3).
3. **One shared Firebase project and one person.** No staging environment (`PRODUCT.md`), one admin, and the same login holds payments, plans and student data.

No `founder/numbers.json` exists, so none was updated. For `/founder-cfo`: the payment fee line is probably **0 % for a processor, plus whatever your bank charges per transfer, plus your time**, and that needs your answer.

## 1. The daily cycle

Steps marked **(student sees)** are visible to a customer.

| # | Step | Who | Notes |
|---|---|---|---|
| 1 | Students write and get reports all day | System **(student sees)** | `api/pre-check.ts` takes one report off the allowance, `api/feedback.ts` marks it with Claude Sonnet; failures are refunded automatically |
| 2 | Hourly Telegram bot job: daily word, "your free check is back", expired links, admin broadcasts | System (cron in `vercel.json`, Tashkent hours) **(student sees)** | Needs `CRON_SECRET` and the bot token |
| 3 | A student pays: transfers money and sends a receipt on Telegram | Student **(student sees)** | The receipt arrives in your Telegram |
| 4 | Check the transfer arrived, then switch the plan on in the admin panel | **You** | Promised within 24 hours **(student sees)** |
| 5 | Human Check essays: a teacher is notified, reviews, uploads feedback | Teachers | Notified through the teachers' Telegram chat; the student sees the result |
| 6 | New sample answers: Approve or Reject in Telegram | **You** | One tap each; approved pages go live with the next deploy |
| 7 | Support: bug, band that looks wrong, billing, missing plan | **You** via @writeready_admin | The help chat points everything it cannot answer here |
| 8 | Look at costs, errors, new signups | **You** | Anthropic spend, Vercel errors, signups, paid conversions |
| 9 | Deploy and check nothing broke | **You** | One production project shared with local development; the build also writes the sample pages |
| 10 | Weekly: teacher payouts, center follow-ups, reorder nothing | **You** and teachers | Teachers' earnings are tracked in the teacher portal |

## 2. Suppliers

Prices are from each supplier's public page today. Check them again before relying on them.

| Input | Supplier | Public price | Minimums and terms | Notes |
|---|---|---|---|---|
| AI marking | Anthropic API ([pricing](https://claude.com/pricing)) | **Sonnet 5.5: $2 in / $10 out per million tokens** (cache read $0.10). **Haiku 5.5: $0.10 in / $0.50 out.** Legacy Haiku 4.5: $1 / $5. Sonnet 5 (legacy): $2 / $10, cache read $0.20. Batch: 50% off. | Pay as you go | Your code calls `claude-sonnet-5` for reports and `claude-haiku-4-5` for practice checks and the help chat. See the saving below. |
| Hosting and functions | Vercel ([pricing](https://vercel.com/pricing)) | Hobby $0 ("for personal, non-commercial use"). Pro $20/month plus $20 per developer seat. | Monthly | See risk 3 |
| Database and sign-in | Firebase ([pricing](https://firebase.google.com/pricing)) | Firestore no-cost quota per day: 50K reads, 20K writes, 1 GiB stored. Authentication: 50K monthly active users at no cost. Above that, Google Cloud rates (not listed on that page). | Blaze needed above the quotas | Reads and writes per student session were not measured |
| Email codes | Resend ([pricing](https://resend.com/pricing)) | Free: 100 emails a day, 3,000 a month. Pro: $20/month for 50,000. | Monthly | Sign-up codes use `RESEND_API_KEY`; the free 100-a-day cap limits sign-ups on a busy day |
| Telegram bot | Telegram Bot API | Price not checked here | n/a | Bot token is in your environment |
| Taking payments | A bank card in an individual's name (cardholder shown on the page) | Bank's transfer fee: **not known** | n/a | See "Licences" and risk 2 |
| Domain | Registrar of `writeready.uz` | Not checked | Yearly renewal | Renewal date is a single point of failure; put it on a calendar |

**One saving the price page shows.** Practice checks and the help chat run on Haiku 4.5 at $1 / $5 per million tokens. Haiku 5.5 is listed at $0.10 / $0.50, one tenth. Switching those two routes would cut their model cost by 90 % on the listed prices. The quality of practice checks must be tested on a sample first. Reports stay on Sonnet; your constant is already at Sonnet's price. The saving does not appear in the 1,100 so'm per report figure, which is for a full report only.

## 3. People

Today: you (developer, admin, support, marketing, payments), teachers (Human Check), center admins (self-serve).

**Weekly rota at the planned volume (my proposal; no volume is known yet)**

| When | What | Who |
|---|---|---|
| Every morning, 15 min | Open Telegram: receipts to confirm, sample approvals, complaints | You |
| Same evening, 15 min | Repeat; clear any receipt older than 12 hours | You |
| Monday, 45 min | The weekly numbers from `founder/marketing.md`: free to paid, cost per paying student, second-month rate; Anthropic spend vs reports | You |
| Wednesday, 30 min | Teachers' queue: oldest waiting Human Check; payouts | You with the teachers |
| Friday, 30 min | Center check-in: students joined, who wrote a second essay | You |
| Monthly, 1 hour | Costs, renewals (domain, plans), backup test | You |

**The slow first month** is the same rota with fewer receipts. The load is time-of-day, not volume: a receipt at 23:00 still needs an answer inside the 24 hours the page promises.

**The people risk:** every step above is you. There is no second person who can confirm a payment, approve a sample or answer a complaint. Wage and payroll are unknown; teachers are paid per review (price minus platform fee), a legacy default platform fee of 5,000 so'm is in `src/firebase/teachers.ts`. Payroll and tax treatment of teachers' payments vary by country and arrangement; flag them for an accountant.

## 4. Routines (SOPs)

### A. Confirming a payment (the one that matters most)

1. A receipt arrives on Telegram with the sign-up email.
2. Open the bank app. Confirm the amount, the sender and the date match.
3. Find the account in the admin panel by email. Check the plan the student chose and the amount against the price list (19,000 / 29,000 / 49,000, or the custom pack).
4. Switch the plan on. Check the end date is one month on.
5. Reply on Telegram: the plan, the number of reports and the end date.
6. Write the receipt in a payments sheet: date, email, plan, amount, your initials. This is the bookkeeping.
7. If the amount is wrong or the receipt does not match: say so politely and ask for the correct transfer. Never switch a plan on a screenshot you have not matched to the bank.

Target: under 4 hours in the day, under 12 overnight.

### B. A Human Check

I did not read the Human Check code path closely, so treat this as the routine to adopt and check it against how the teacher portal really works.

1. The student's balance covers the price shown before they confirm.
2. The teachers' Telegram chat is notified; one teacher takes it.
3. The teacher uploads the feedback document within an agreed time (decide one, for example 24 hours).
4. If nobody takes it, or it is late: you assign it or refund the balance.
5. Teacher earnings are the price minus the platform fee (`src/firebase/teachers.ts`).

### C. Approving a sample answer

1. Read the essay. Check it contains no names, school or phone number.
2. Approve only if it is Band 7 or higher and consented. Reject otherwise.
3. Approved samples go live on the next deploy; do not deploy for each one.

### D. A complaint ("my band looks wrong", "I paid but have no plan")

1. Reply within a day. Do not promise a refund, a change or a date in the first reply (the help chat is already told the same).
2. Ask for the account email and a screenshot.
3. Look up the report: was it refunded automatically? Is the plan on?
4. Decide: fix, explain, or escalate. Write down what you found.
5. If it is a payment where money was taken and the plan never switched on, switch it on at once; the Terms name this as a case that is refunded or fixed.

### E. A bad day: the site is down or the AI fails

1. Check Vercel's deployment errors and Anthropic's status.
2. If students are affected for more than 15 minutes, switch maintenance mode on (it keeps the staff portals open and shows a countdown).
3. Post one line on Telegram.
4. Failed reports are refunded automatically; check a few.
5. After: write what happened and what changed.

### F. Weekly reorder

Nothing is physical. The weekly "reorder" is: top up your Anthropic balance if prepaid, renew anything expiring in the next 30 days (domain, email plan), and check Resend's daily cap against signups.

## 5. Tools

The smallest stack. Most of it already exists.

| Job | Tool | Why |
|---|---|---|
| Payments | Card transfer (today) | Works; costs nothing; costs you time and has risk 2 below. Look at an online card or wallet provider only after you have real volume and an entity to contract with; fees and onboarding rules need their price pages. |
| Plans and students | Your admin panel | Exists |
| Bookkeeping | One spreadsheet: date, email, plan, amount, bank reference | Needed for tax and for disputes; copy of SOP A step 6 |
| Errors | Vercel logs, a weekly look | Exists |
| Staging | A second Firebase project and a Vercel preview | Not yet; board condition |
| Backups | Firestore export on a schedule | Not found in the repo; check the Firebase console |
| Status messages | Your Telegram channel | Exists |

## 6. Licences, permits and insurance (Uzbekistan: confirm everything)

Rules differ and change. This is a list of what to check, not advice, and not a statement of what applies to you. Confirm each with the authority or a local lawyer or accountant.

| Item | Why it may apply | Where to confirm |
|---|---|---|
| Business registration (sole proprietor or company) | You take money for a service. The payment card is in an individual's name, which is common but worth discussing. | [my.gov.uz](https://my.gov.uz) |
| Tax registration and the tax regime for your income | Revenue from students, and from centers | [soliq.uz](https://soliq.uz) (State Tax Committee) |
| Receipts and cash-register rules for online services | You issue none today | State Tax Committee |
| Personal-data rules | You hold names, emails, essays and results of students, some of them under 18. Uzbekistan's personal data law has had a rule about where citizens' data is stored; your database is on Firebase. | [lex.uz](https://lex.uz): the Law on Personal Data; ask a lawyer whether the storage rule applies to you |
| Terms, privacy policy and consent | You have terms and privacy pages | Review with the law above |
| Education or teaching licence | You offer teacher review of essays. Whether that counts as an educational service is unknown. | Ministry responsible for education licences; ask a lawyer |
| Advertising rules | You will run posts and ads | Advertising law on lex.uz |
| Trademark | See `founder/brand.md` | National IP agency; WIPO database |
| Insurance | Rarely used for a small online service; consider professional liability if centers contract with you | An insurer |
| Contract with each learning center | Seats, contract end, payment status, what happens at the end | A written agreement; a lawyer's template |

## 7. Risk register

Likelihood and severity are my judgement from the code, not data.

| # | What goes wrong | Likelihood | How bad | Plan |
|---|---|---|---|---|
| 1 | **You are unavailable for a week** (illness, exam period, travel) and receipts, approvals and complaints stop | High over a year | High | Appoint one trusted person with limited admin access; write SOP A and D in a shared note; set an auto-reply on the Telegram account |
| 2 | **Payment fraud or a mistake**: a fake receipt, a wrong amount, a plan switched on without payment | Medium | Medium | SOP A step 2 and 7: match to the bank, never to a screenshot; keep the payments sheet; reconcile weekly |
| 3 | **Vercel Hobby is rejected for commercial use**, or the free limits are hit | Medium | High (site off) | Move to Pro ($20/month plus per seat) before volume; check the limits page for functions and cron |
| 4 | **Production data is broken by a development change** (one shared Firebase project, no staging) | Medium | High | A second Firebase project for development; never test against live students; backup export on a schedule |
| 5 | **Anthropic API outage, rate limit or price change** | Medium | High | Reports fail and are refunded; keep maintenance-mode wording ready; watch the pricing page monthly; do not hard-code a single model if you can avoid it |
| 6 | **AI cost per report is higher than 1,100 so'm**, or a student's longer essay or Task 1 chart costs far more | Medium | Medium | Measure from the Anthropic bill; set an alert on daily spend |
| 7 | **Resend free cap (100 a day)** blocks sign-up codes on a busy day | Medium | Medium | Move to the $20 plan before a campaign day |
| 8 | **A student's band looks wrong and goes public** (a bad review, a Telegram post) | Medium | Medium | Publish the accuracy comparison from `founder/marketing.md`; SOP D within a day; say plainly it is an estimate |
| 9 | **Personal-data or privacy complaint** (a student's essay appears in a sample) | Low | High | Consent flow exists; check redaction before every approval; confirm the legal rule in section 6 |
| 10 | **Slow 24-hour activation loses deadline buyers** | High | Medium | Aim for same-day; show a status after the receipt is sent; consider a payments option that switches a plan on by itself once volume justifies it |

## What to do first

1. Check which Vercel plan you are on (**risk 3**).
2. Write SOP A into a note someone else could follow, and name a second person (**risk 1**).
3. Set up the payments sheet today (**risk 2**).
4. Create a second Firebase project for development (**risk 4**).
5. Answer the CFO's payment-fee and cost questions; the bank transfer fee, the Anthropic bill and the Vercel plan feed `numbers.json`.

Next: `/founder-launch`.
