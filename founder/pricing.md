# Pricing: WriteReady IELTS

Date: 2026-10-12. Prices you gave: Basic 19,000, Standard 29,000, Premium ("pro") 49,000 so'm a month. All figures in so'm.

**Read this first.**
- The buyer answers come from a 20-buyer simulated panel, so they pick what to test; they are not proof (`founder/pricing-curve.md`).
- The margins below use **1,100 so'm of AI per full report (Sonnet 5, about $0.09), an estimate dated 12 October 2026 from the prompt sizes and token caps in `api/feedback.ts`; it is not a measured bill**. The code's own figure is 1,500. They are before payment fees, teacher payouts, hosting and tax, which are not known.
- Price was not why the panel passed. Of 18 who passed, 11 gave "trust" and 7 gave "habit"; none gave "price". Changing the price will not by itself move the buy rate.

## 1. The price

**Keep Basic at 19,000 and Standard at 29,000. Do not raise anything. Premium at 49,000 is the weak rung.**

| Plan | Price | Reports | AI cost if all used | Left before fees | Per report | Where buyers put it |
|---|---:|---:|---:|---:|---:|---|
| Basic | 19,000 | 5 | 5,500 | 13,500 (71%) | 3,800 | Almost exactly the panel's "same number say bargain as say expensive" point (19,097). 3 of 20 call it a bargain, 1 calls it getting expensive, none too expensive. |
| Standard | 29,000 | 12 | 13,200 | 15,800 (54%) | 2,417 | Inside the range (8,088 to 35,042). 8 of 20 call it getting expensive, none too expensive. |
| Premium | 49,000 | 25 | 27,500 | 21,500 (44%) | 1,960 | **Above the top of the range (35,042).** All 20 call it at least getting expensive; 9 of 20 call it too expensive. |

Panel's acceptable range: **8,088 to 35,042**. Medians: too cheap 7,000, a bargain 15,000, getting expensive 30,000, too expensive 50,000.

Against competitors (`founder/competitors.md`, prices at 12,500 so'm per dollar where in dollars):

| Competitor | Monthly | Note |
|---|---:|---|
| LexiBot | about 25,000 | unlimited writing, prepaid for a year |
| Axiom AI (Uzbek) | 49,000 | 20 checks; about 2,450 per check |
| Rustam.ai (Uzbek) | 129,000 | unlimited; 3 free reviews a day |
| Writing9 | about 187,000 | unlimited |

On a per-report basis Premium (1,960) is a little cheaper than Axiom (2,450), Standard (2,417) is level with it, and Basic (3,800) is dearer. The nearest local rival's 20-check plan costs the same 49,000 as your 25-report Premium, so Premium is not out of line with the market. It is out of line with what these buyers said they would pay.

Two further points on margin:
- **Premium has the thinnest cushion.** Used in full, 27,500 of 49,000 goes to AI. AI cost alone cannot make it lose money (the 25-report allowance caps it at 27,500), but payment fees and any other costs come out of the remaining 21,500.
- **The free tier costs you about 440 so'm per active user per week** (the score-only check; the site's weekly report and the Telegram bot's check share one allowance), roughly 1,900 so'm a month if used every week. Giving 3 free checks in the first week (what two buyers asked for) costs about 1,300 so'm once per new user at the same estimate.

## 2. The ladder

The current good / better / best works in shape. What it lacks is a reason to step up that is not just "more reports".

- **Basic 19,000: the try-it plan.** 5 reports. Matches the panel's bargain point. Buyers who chose it said "19,000 for 5 reports is cheap enough that I would just try it" (P014, panel buyer).
- **Standard 29,000: the plan to push.** 12 reports. P015 would pay this, because "5 reports is too few when I want to write a lot". The upper edge of what buyers call acceptable is 35,042, so there is little room above it.
- **Premium 49,000: fix before leaning on it.** Two options to test, both worked from your cost estimate:
  - **Premium as is:** 49,000 for 25 reports. Margin 21,500 at full use.
  - **Premium lite:** 39,000 for 20 reports. Cost 22,000, margin 17,000 (44%, the same share as today), 1,950 so'm per report, and it sits closer to the top of the range.
  - Lowering the price without lowering the allowance is not safe: 39,000 for 25 reports leaves 11,500 at full use.
- **Human Check stays a separate, visible price.** Several buyers said they would pay a teacher or want "a clearly cheap Human Check price I can see first". Its price is configurable in your code and was not in the brief, so it cannot be compared with the market yet.

## 3. The opening offer

The panel's loudest price-adjacent asks were about risk, not amount:
1. **A written refund promise, or a one-time pack with no auto-renewal** (raised by five of the 20 as their main doubt: P003, P011, P013, P014, P020). Check how renewal works today. If monthly payments do not renew by themselves, say so plainly on the pricing page ("pay for 30 days, nothing renews"). If they do, a one-time 30-day pass at the same 19,000 and 29,000 is a terms change, not a discount. Competitor Writing9's most serious reviews are about surprise charges and refunds, so this is where trust can be won.
2. **3 free reports in the first week** (then back to 1 a week). Cost at your estimate is about 4,500 so'm once per new user. End date: run it for the first 4 weeks after any relaunch, so it does not become the permanent free tier.
3. **No "was X" price.** Do not invent a crossed-out price.

## 4. What to test with real buyers

The panel cannot say which of these wins. Use real signups.

| Test | A | B | What to count |
|---|---|---|---|
| Premium shape | 49,000 for 25 reports | 39,000 for 20 reports | Share of paying students who choose Premium; whether Standard sales fall |
| Entry price | Basic 19,000 for 5 | Basic 15,000 for 5 (the panel's median bargain; cost 5,500, margin 9,500 = 63%) | Free-to-paid conversion in the first 7 days |
| Terms | "Cancel any time" as now | "30 days, nothing renews" stated at the price | Paid conversions and refund requests |

How: show each variant to every other new signup (or alternate weeks if traffic is small), for a fixed run, and count paid conversions. No sample size is given here because there is no real conversion rate to size from; `founder/competitors.md` and `founder/board.md` both list real conversion as an open number. Change one thing at a time.

## 5. The panel's price objections, verbatim

1. "I would rather use the free one than put my card into something that charges me every month." (P003)
2. "I already paste my essays into ChatGPT and ask for a band, and it costs me nothing extra." (P004)
3. "…5 reports is too few when I want to write a lot, and 29,000 for 12 is fine next to a teacher." (P015)

## What this changes

- Prices stay: Basic 19,000 and Standard 29,000. No `numbers.json` change.
- Premium needs a test before any change; if you move it, update the plan table in `src/lib/plans.ts` and `api/_lib/shared.ts` together, as the code comments instruct.
- Next: `/founder-cfo` to replace the 1,100 so'm estimate with a measured cost and add fees and teacher payouts, then `/founder-offer` for the guarantee and the one named result.
