# CFO sources

| Number | Value | Source | Status |
|---|---|---|---|
| Plan prices and allowances | Basic 19,000 / 5; Standard 29,000 / 12; Premium 49,000 / 25 | `src/lib/plans.ts` | Fact (code) |
| AI cost of one full report | 1,100 so'm (about $0.09 at 12,500 so'm per $) | Estimate of 12 Oct 2026: about 10,000 prompt tokens in and about 7,500 out per report at Sonnet 5's $2 / $10 per million (`api/feedback.ts`, `scripts/compare-band-scores.ts`). The code's own figure in `src/lib/centerPricing.ts` is 1,500 (8 October 2026, "not a measured bill") | Estimate |
| AI cost of one free check (site weekly report, Telegram bot) | 440 so'm (about $0.035) | Same estimate: score-only marking, about 8,000 prompt tokens in and about 2,000 out (`scoreOnly` in `api/feedback.ts`; the bot calls it in `api/_lib/routes/telegram.ts`). The site and the bot share one free check a week | Estimate |
| Paying students now | None / 1 real user, not paying | You, 2026-10-12 | Fact (yours) |
| Advertising so far | None | You | Fact (yours) |
| Vercel, email, Firebase | 0 for now, free plans; may change when limits are exceeded | You | Fact, with a change expected |
| Domain | 27,000 so'm a year (2,250 a month) | You | Fact (yours) |
| Bank transfer fee | 0 | You | Fact (yours) |
| Your own pay | 0 | You (none taken) | Fact |
| Share of free users who pay | 10% | `founder/panel/results.md` (2 of 20 simulated; an upper bound) | **Assumption** |
| Free user writes one week in four | 477 so'm per free user a month | Assumption on the 440 so'm free-check estimate (x 13/12 weeks) | **Assumption** |
| Reports used by a payer | 6 of 12 (half) | Assumption | **Assumption** |
| Paying students per month | 10, flat | `founder/launch.md` Test A minimum success line | **Assumption, not a forecast** |
| Haiku 5.5 vs Haiku 4.5 price | $0.10 / $0.50 vs $1 / $5 per million tokens | [claude.com/pricing](https://claude.com/pricing), read 2026-10-12 | Fact (vendor page) |
| Vercel Hobby terms | "personal, non-commercial use" | [vercel.com/pricing](https://vercel.com/pricing), read 2026-10-12 | Fact (vendor page); confirm in the terms |
| Refunds | "Payments are final..." | `api/chat.ts` | Fact (help-chat text) |

## Not known

Usage per paying student; free users per week beyond one; the live Anthropic bill; Human Check price and payouts; Firebase and Vercel costs above the free limits; any salary or startup spend.
