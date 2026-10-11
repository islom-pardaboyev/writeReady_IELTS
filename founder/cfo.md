# CFO note: WriteReady IELTS

Date: 2026-10-12. Replaces the earlier partial note. The tool's raw output prints "$"; every figure here is **so'm**. `$1 = 12,500 so'm` (the rate in your code).

## The honest starting point

You told me: **1 real user, nobody paying yet, no advertising yet**; Vercel, email and Firebase on free plans; domain 27,000 so'm a year; the Anthropic bill depends on users; your bank charges nothing for card transfers.

So **there is no revenue history to measure**. `numbers.json` is a **planning case**, not a forecast. Every input is listed in `founder/cfo-sources.md` with where it came from.

## What the case assumes

| Input | Value | Where it comes from |
|---|---:|---|
| Plan priced | Standard, 29,000 so'm a month | The plan `founder/pricing.md` says to push |
| Reports a paying student uses | 6 of 12 (half) | **Assumption**; no usage data exists |
| AI cost per full report | 1,100 so'm (about $0.09) | Estimate, 12 Oct 2026, from the prompt sizes and token caps in `api/feedback.ts` (Sonnet 5 at $2 / $10 per million tokens); **not a measured bill** |
| Free checks given away per payer | 9 free users × 477 so'm a month = 4,290 | **Assumption**: 10% of free users pay (the panel's own ceiling), each free user writes about one week in four. A free check is the score-only marking, about 440 so'm; the site's weekly report and the Telegram bot's check share one allowance, so it is counted once |
| Bank fee | 0 | You |
| Fixed costs | 2,250 so'm a month (domain only) | You: the rest is on free plans |
| Your own pay | 0 | You take none today |
| Paying students | 10 a month, flat for 12 months | The launch plan's Test A minimum success line, **held flat; not a forecast** |

## What the tool says (base case)

| | Value |
|---|---:|
| Price per paying student-month | 29,000 |
| AI cost used (6 reports) | 6,600 |
| Free-tier cost carried per payer | 4,290 |
| **Left per paying student-month (contribution)** | **18,110 (62%)** |
| Fixed costs | 2,250 a month |
| Break-even | **less than 1 paying student** (2,250 ÷ 18,110) |
| Year 1 revenue at 10 payers | about 3.48 million |
| **Year 1 operating profit** | **about 2.15 million so'm (about $172)** |
| Startup spend | 0 so'm |
| Cash needed before it pays for itself | 0 |

Plain reading: this business is almost free to run, so **the risk is revenue, not cost**. At 10 paying students it earns about 179,000 so'm a month (about $14). It becomes a business only if paying students number in the hundreds, which depends on the real conversion and retention, and neither exists yet.

What-ifs from the tool (year 1 profit, so'm): price -10%: about 1.80 million; volume -20%: about 1.71 million; unit costs +15%: about 1.95 million.

## The line to watch: how many free users it takes to win one payer

The contribution hinges on the free tier. Each free user who writes a check costs about 440 so'm of AI (the score-only marking), about 477 so'm a month at one week in four. A full report costs about 1,100. Contribution per paying student-month, Standard, free users writing one week in four:

| Share of users who pay | Free users per payer | Payer uses 25% of reports | 50% | 100% |
|---|---:|---:|---:|---:|
| 20% | 4 | 23,793 | 20,493 | 13,893 |
| 10% (base case) | 9 | 21,410 | **18,110** | 11,510 |
| 7.5% | 12 | 19,980 | 16,680 | 10,080 |
| 5% | 19 | 16,643 | 13,343 | 6,743 |
| 3% | 32 | 10,447 | 7,147 | 547 |
| 2% | 49 | 2,343 | -957 | -7,557 |

**The business loses money per paying student below about 2% conversion** (at half use), and below about 3% if payers use every report. The launch plan's success line (5% of free actives pay) now sits **above** that line, so the free tier no longer decides it. Real conversion is still the number the first 30 days must find.

This table is arithmetic on assumptions, not a measurement. It is the reason to measure conversion and usage first.

## Three ways to improve it (each with its number)

1. **Raise conversion.** Going from 5% to 10% moves a Standard payer from 13,343 to 18,110 a month. That is the proof post, teacher recommendations and a clearer free-to-paid step; none costs money.
2. **Make the free check cheaper to give.** It is already the score-only marking (about 440 so'm against about 1,100 for a full report). Haiku 5.5 is listed at one tenth of Haiku 4.5's price (`founder/ops.md`). If a cheaper model can mark a free check acceptably, the 477 so'm per free user a month falls with it. Test quality first; the free report must still be the same marking (a stated promise on the pricing page).
3. **Hold usage down on the cheapest plans, or price by what is used.** Premium's 25 reports leave 21,500 at full use; each unused report is margin.

## Board money conditions (`founder/board.md`)

| Condition | Status |
|---|---|
| Measured AI cost per report | **Not met.** Still an estimate (about 1,100 so'm for a full report, about 440 for a free check); check the Anthropic console for the real figure. |
| Margin per plan after fees and payouts | **Partly met**: bank fee is 0; Human Check payouts not modelled; margin per plan in `founder/pricing.md`. |
| Free-tier cost vs conversion | **Open, and now the deciding number.** |

## Left for you to supply (and update the file)

- **Paying students and free actives** once the launch plan runs, to replace the 10-a-month and 9-free-per-payer assumptions.
- **Anthropic bill and reports covered**, to replace the 1,100 so'm estimate.
- **Vercel and Firebase**: when the free limits are crossed, add the cost as a fixed line. Vercel's Hobby plan is described as personal, non-commercial use; if you are charging students you may need Pro ($20/month plus per seat). Confirm in Vercel's terms.
- **Your own time.** A fixed line of 0 flatters the margin. Put a figure there when you take pay.

Not financial, tax or legal advice. An accountant should check your registration, tax and the use of a personal card for business income before real money moves.
