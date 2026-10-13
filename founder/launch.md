# Launch plan: WriteReady IELTS

Written Monday 2026-10-12. WriteReady is already live, so "launch" means the day you start the push in `founder/marketing.md` with the new positioning, the proof post and a founding-member offer.

**Target date: Monday 26 October 2026 (L).** This is the earliest realistic date I can give, not a date you told me. It leaves 14 days for the marketing calendar's build phase. **If the 30-essay accuracy comparison is not back by Tuesday 20 October, move L to Monday 2 November.** Launching without it removes the strongest hook (see "Critical path").

Gaps in the pack that this plan has to work around:
- `founder/offer.md` is missing (`/founder-offer` has not run), so there is no named result or guarantee yet.
- `founder/numbers.json` is a planning case: break-even is under one paying student, and the cost per report is still an estimate (about 1,100 so'm for a full report).
- Open questions from `founder/ops.md`: your Vercel plan, a second Firebase project, the bank transfer fee.

## 1. Test before you spend

You are not about to sign big costs: the product is built and cash spend is near zero. The test is therefore about **whether real people pay, and whether teachers bring their classes**, before you spend time and money on paid reach. Two cheap tests run in parallel from launch day, each with a success line written now.

### Test A: founding-member pass (students, subscription test)

**What the buyer sees:** a 30-day pass, paid up front by card transfer, no renewal, at the plan prices already in `founder/pricing.md`. Add 3 extra reports for founding members, which costs about 4,500 so'm of AI each at the estimate, and a plain line that nothing renews. Open from L to L+14 (Monday 9 November), then closed so it does not train buyers to wait.

**Do not say** "guaranteed", "accurate" or a band promise.

| | Level |
|---|---|
| **Success** | At least **5 of every 100 free users who open a report** in the 14 days buy a pass (5%), **and** at least **10 passes in total**. |
| **Weak** | 2 to 4 of every 100, or fewer than 10 passes. Not a no; go to `/founder-offer` and test the free report size and the terms next. |
| **Failure** | Fewer than 2 of every 100 after 100 free actives. Panel buyers (10%, an upper bound) overstated demand; stop acquisition, fix trust and offer before reach. |

Compare with the panel: 2 of 20 bought (10%). Real buyers coming in at half that (5%) is a good result; well under 2% means the panel flattered the product, and you trust the real buyers.

### Test B: three pilot classes (centers, service test)

**What teachers see:** one class, a free two-week trial through the invite link (the 10-minute link and QR), with counts reported back to the teacher. No contract, no price in the pilot. Ask each teacher for a yes or no on paying for next term at the end.

| | Level |
|---|---|
| **Success** | 3 pilot classes recruited by L; in each, at least **60% of joined students write a second essay** within 14 days; **at least 2 of 3** teachers say they would pay or recommend it. |
| **Failure** | Fewer than 2 classes recruited by L-3, or under 30% second essays. The center channel is not ready; do not build more for centers yet. |

Why: the panel's center-led group (4 buyers, 0 bought) said a teacher's word flips them, which is exactly what this tests.

## 2. The countdown (12 October to 26 October)

Owner **You** means you; **Teacher/volunteer** means someone you ask; **Second person** means the person you must name under `founder/ops.md` risk 1 (not yet named).

### Week 1: Mon 12 to Sun 18 October

| Date | Task | Owner | Critical path? |
|---|---|---|---|
| Mon 12 | Check your Vercel plan; decide whether to move to Pro before volume (`ops.md` risk 3) | You | |
| Mon 12 | Pick 30 essays (consented students or volunteers) and send them to 2 to 3 teachers to mark blind. Ask for marks by **Fri 16**. | You, teachers | **Yes** |
| Tue 13 | Message 10 teachers or centers: the one-page "try WriteReady with one class" and the invite-link steps. Aim for 3 yes. | You | **Yes** (Test B) |
| Tue 13 | Set up the payments sheet; write payment confirmation (SOP A) into a shared note | You | |
| Wed 14 | Create a development Firebase project (`ops.md` risk 4) | You | |
| Wed 14 | Run `/founder-offer`: decide the named result and an affordable guarantee | You | |
| Thu 15 | Send me the seven CFO numbers (paying students, free actives, reports used, bank fee, bills, Human Check price, other costs); run `/founder-cfo` for the real break-even | You | |
| Thu 15 | Decide the terms wording: are payments final, do plans renew, is there a refund? Make the help chat, pricing page and Terms say the same | You | **Yes** (hook 5) |
| Fri 16 | Teachers' marks due. Mark the same 30 essays with WriteReady with no hints. | You, teachers | **Yes** |
| Sat 17 to Sun 18 | Compare: average gap, share within half a band, worst misses. Write the numbers down as they are. | You | **Yes** |

### Week 2: Mon 19 to Sun 25 October

| Date | Task | Owner | Critical path? |
|---|---|---|---|
| Mon 19 | Name the second person and give limited admin access; hand over SOP A and D | You | |
| Mon 19 | Join 5 IELTS Telegram groups; answer questions all week without links (`marketing.md` L-7) | You | |
| Tue 20 | **Go/no-go on the date.** Is the comparison done? If not: move L to Mon 2 Nov and shift this table by 7 days. | You | **Yes** |
| Tue 20 | Check the Haiku 5.5 option for practice checks on a sample of 20 (`ops.md`); decide yes or no | You | |
| Wed 21 | Record six clips: hooks 1, 2, 4, 6, 7, 10 (`marketing.md`) | You | |
| Wed 21 | Upgrade Resend if you expect more than 100 sign-ups on launch day (`ops.md` risk 7) | You | |
| Thu 22 | Create tagged links per channel (Telegram, video, each teacher) | You | |
| Thu 22 | Write the proof post with the true numbers (hook 3) | You | **Yes** |
| Fri 23 | Soft open: give 10 friends or past users the founding pass and watch them use it. Fix what stops them. | You, volunteers | |
| Sat 24 | Check: maintenance mode works; staff portals open; Telegram bot token valid; backup export exists | You | |
| Sun 25 | Schedule launch-week posts; set the Anthropic spend alert | You | |

**Not on this list because you have not told me they apply:** hiring, a physical location, packaging, signage, supplier orders.

### The critical path

These slip the launch date if they slip:

1. **Teachers' marks on the 30 essays** (due Fri 16) to the comparison (Sun 18). The proof post and the Version C positioning depend on it.
2. **The terms decision** (Thu 15). Hook 5 and the founding pass wording depend on it, and any refund promise needs the CFO's numbers.
3. **Three pilot classes** (by Tue 20). Test B has no result without them.

Everything else is flexible by a few days.

## 3. Launch day: Monday 26 October (Tashkent time, UTC+5)

| Time | What | Who |
|---|---|---|
| 08:00 | Check the site, sign-up, a free report and a payment confirmation end to end on your own test account. Check Anthropic and Vercel status. | You |
| 09:00 | Post the proof post (hook 3) on Telegram, and the clip on Instagram and TikTok, each with its tagged link. Open the founding pass. | You |
| 09:30 | Message the pilot teachers: "your class link is live, here are the steps". | You |
| 10:00 to 13:00 | Answer comments and group questions. Confirm every receipt that arrives (SOP A). | You |
| 13:00 | First counts: sign-ups, first reports, passes sold. Write them down. | You |
| 14:00 to 18:00 | Answer comments; one follow-up clip (hook 1). Confirm receipts. | You |
| 18:00 | Tell the second person what is outstanding; they cover the evening. | You, second person |
| 21:00 | Day count: sign-ups, reports, passes, complaints, AI spend. Pin the day's lesson. | You |

**If something breaks** (from `founder/ops.md`):

| Problem | Do this |
|---|---|
| The site is down or reports fail | Check Vercel and Anthropic; switch maintenance mode on if it lasts more than 15 minutes; post one line; failed reports refund themselves |
| Sign-up codes not arriving | Resend's daily cap; upgrade or send by hand to waiting students |
| Receipt volume piles up | Second person takes SOP A; reply with a time rather than silence |
| A student says the band looks wrong | SOP D; do not argue; ask for the essay and the email; say it is an estimate |
| Anthropic spend rises faster than sign-ups | Check for abuse or retries; pause the founding bonus reports |

## 4. The first 30 days (26 October to 25 November)

**Numbers to track weekly** (from `founder/marketing.md` and `founder/cfo.md`; the break-even needs `numbers.json`, which does not exist yet):

| Number | Where from | Change something if |
|---|---|---|
| Free users to paid (founding pass or plan) | Tagged links + admin panel | Under 5% after 100 free actives |
| Cost per paying student (free-report AI cost + spend) | Anthropic bill ÷ paying students | Above about 22,000 so'm |
| Paying students who buy a second month | Plan history | Under 50% at day 30 |
| Second essay within 14 days, per pilot class | Admin panel by class | Under 30% in any class |
| Time to confirm a receipt | Your payments sheet | Over 24 hours, or you missed any |
| AI cost per report from the bill | Anthropic bill ÷ reports | Above 1,100 so'm (the estimate) |
| Paying students against break-even | CFO run | Not computable until `numbers.json` exists |
| Complaints and refund requests | Telegram | More than 3 a week about the same thing |

**Reviews**

| Day | Date | Questions to answer |
|---|---|---|
| **7** | Mon 2 Nov | How many free users reached a report? How many paid, from which channel? How many pilot classes joined and wrote a second essay? Did any receipt take over 24 hours? Did the proof post change the comments (what did people argue with)? |
| **14** | Mon 9 Nov | Did Test A hit its success line? Did Test B? Which channel is cheapest per paying student? Close the founding pass. What did the first 5 complaints have in common? |
| **30** | Wed 25 Nov | How many paid a second month? What is the real cost per report and the margin per plan (rerun `/founder-cfo` with real numbers)? Which one channel and which one segment to double down on? Which surface (a mode, the level test, a plan) to cut? Do you run again, change the offer, or stop? |

At each review, decide **one** change and write it down. Do not change price, offer and channel in the same week, or you cannot see which one worked.

## Open before L

- Terms decision and wording (Thu 15).
- The comparison result, whatever it is (Sun 18).
- `/founder-offer` and `/founder-cfo` outputs.
- A named second person.

Next: `/founder-plan` compiles everything into the business plan.
