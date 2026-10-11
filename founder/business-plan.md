# WriteReady IELTS (writeready.uz) · Business plan

**Verdict: Not yet**

- ✓ Each paying student-month on Standard earns $5375.00 before fixed costs (19% contribution).
- ✓ Year 1 operating profit: $617,935.
- ✗ 2 of 20 simulated buyers buy (10%, the bar is 25%).

| key number | |
| --- | ---: |
| Price | $29000.00 a paying student-month on Standard |
| Profit margin at plan | 18% per paying student-month on Standard |
| Break-even | 1 paying student-month on Standards a day |
| Year 1 operating profit | $617,935 |
| Startup spend | $0 |
| Cash needed before it pays for itself | $0 |
| Startup money earned back | month 1 |
| Buyer panel | 2 buy · 18 pass |

## The idea

- What it is: A web app that gives IELTS Writing learners instant AI feedback (band score per IELTS criterion, sentence-level corrections, vocabulary with Uzbek meanings, grammar points, a model answer) in Uzbek and English, with an optional paid review by a real teacher ("Human Check").
- Who it is for: IELTS Writing students, mostly in Uzbekistan, practising Task 1 and Task 2. Second customer: learning centers (e.g. Camelot LC) that enrol their own students through a center portal. Third group: teachers who review essays and earn per review.
- What it sells, at what price: Free = 1 AI analysis a week. Basic 19,000 UZS/month (5 analyses), Standard 29,000 (12), Premium 49,000 (25), Customizable monthly packs, Lifetime plan. Human Check is paid from a UZS balance (top-up minimum 50,000 UZS), configurable price with a platform fee; teachers earn the difference. Learning centers buy seats on one plan with volume discounts (10 / 25 / 50 / 100 seats: 10 / 20 / 30 / 40% off) on contract with an expiry; a price floor equals the AI cost of a full plan allowance.
- Where and how: Online, writeready.uz, installable PWA. Students find it through free public pages: Band 7+ sample answers (/questions, built from consented student essays) and, new, a free 40-question English level test (/level-test, A1 to C2, ~20 minutes, no sign-up, search-optimised in English and Uzbek) that leads to "Start writing" or "Create a free account". Centers enrol students with a 10-minute invite link / QR code (/join/<token>), new.
- Budget and constraints: Run by a single developer. No budget figure stated. The code records an estimated AI cost of about 1,500 UZS (~$0.12) per full report, dated 8 October 2026, from prompts and production logs, not a measured bill. One Firebase project shared by local and production; no staging. Staff panels English; student site English with Uzbek feedback.

## Summary

**The business.** WriteReady (writeready.uz) gives IELTS Writing candidates in Uzbekistan an AI-marked report with a band for each criterion, mistakes explained in Uzbek or English, and a model answer. It is built and live, run by one developer, with one real user and no advertising so far. It sells to students (19,000 / 29,000 / 49,000 so'm a month, one free report a week) and to learning centers by the seat.

**Verdict: Not yet.** One check fails, and the numbers behind the others are a planning case, not results.

- **Fails:** 2 of 20 simulated buyers buy (10%), against a bar of 25%. That panel is simulated and an upper bound, so this is a warning, not a measurement.
- **Passes, on assumptions:** each paying student on Standard leaves about 18,110 so'm a month (62%) and year 1 shows about 2.15 million so'm of profit at 10 paying students. Those rest on assumptions listed in `founder/cfo-sources.md`: half the reports used, 10% of free users paying, a 1,100 so'm per full report estimate (about 440 for a free check).

**What the numbers say in plain words.** The business costs almost nothing to run (2,250 so'm a month of fixed cost today), so the risk is revenue, not cost. Break-even is under one paying student. But at 10 paying students it earns about $14 a month, and **each paying student loses money only if fewer than about 2% of users pay** (at half use) because free checks cost about 440 so'm each.

**Where the board and the panel agreed.** All three board members voted "fund if" (average 5.3 out of 10); the panel passed for trust (11 of 18: nobody has shown the AI band matches an examiner) and habit (7 of 18: a teacher or a free tool already does it). They disagreed on how much of what is built to keep: Monopoly scored 4 as easy to copy; Product and Offers scored 6.

**The biggest risk.** Trust in the band, with no proof yet; and free-tier cost against paid conversion. Both are measured by the plan in `founder/launch.md`.

**What you need to start.** Almost no cash. Payments are manual card transfers with no bank fee; the cost is your time.

**What has to change for a verdict of Profitable:**
1. Real conversion and usage from the founding-member pass and the three pilot classes (26 October onward).
2. A measured cost per report from the Anthropic console.
3. `/founder-offer` for a named result and a guarantee.
4. A buy rate from real buyers at or above the bar, not from simulated ones.

**The one thing to do this week.** Send 30 real essays to two or three teachers to mark blind, due Friday 16 October, so the accuracy comparison exists before launch.

The panel is simulated buyers and the numbers are projections; real customers and real quotes confirm them. This is not financial, legal or tax advice.

## What the board said

Date: 2026-10-12. Re-run after the code update (free level test, invite link with QR, tiered center seat pricing, recorded AI cost estimate). Scored from the brief only; nobody on the board used the product, and no usage, revenue, traffic or center numbers exist.

### 1. The vote

**3 FUND IF, 0 FUND, 0 PASS. Average score: 5.3 / 10** (was 5.0).

| Lens | Score | Vote | Change |
|---|---|---|---|
| Offers | 6 | FUND IF | up from 5 |
| Monopoly | 4 | FUND IF | same |
| Product | 6 | FUND IF | same |

The update moved the board a little, and for one reason: the code now records an AI cost estimate and a margin floor for center seats, so the offer can at least be reasoned about. It did not move on the real problems: proof, focus, and measured numbers.

### 2. Risks more than one member raised (these go first)

1. **The AI band score is unproven against real examiners** (all three, still the top risk). Students and centers pay to be told a band. Nothing shows the AI matches a teacher or examiner, or that any student improved.
2. **Margin rests on an estimate, and the top of the ladder is thin** (all three). On the code's own figure of 1,500 UZS per report (about $0.12, "not a measured bill"), a fully used allowance leaves about 11,500 UZS of 19,000 on Basic (60%), 11,000 of 29,000 on Standard (38%) and 11,500 of 49,000 on Premium (23%), before payment fees and teacher payouts. Center discounts are floored at AI cost, so a full-use center seat can sell at zero gross margin.
3. **Focus: too many surfaces for one person, with no single "one thing"** (Product, Offers, Monopoly in part). Four modes, Human Check, sample pages, level test, center invite links, tiered seats, packs and a lifetime plan. The new level test tests general grammar, not IELTS Writing, so two members flagged it as off the core.
4. **Easy to copy; no evidence of a 10x edge over a general chatbot** (Monopoly, Offers). A prompt on a rented model with public band descriptors.
5. **Distribution is designed in but has no numbers** (Monopoly, Offers, Product). Sample pages, the level test and the center link have no traffic, conversion or center count behind them.
6. **Seams and no staging** (Product, Monopoly). Three payment paths, 10-minute invite and 15-minute completion windows, teacher handoff, one Firebase project for local and production.

### 3. Conditions (checklist for the rest of the pack)

**Proof**
- [ ] Compare AI bands with real examiner or teacher bands on a set of real essays; record and publish the gap (founder to supply).
- [ ] Blind comparison of the report against a general chatbot and a human teacher; show a gap buyers care about (founder; /founder-consumer for what buyers value).
- [ ] One center that pays, renews and will say so, with measured student results (seats used, renewals, a quote).
- [ ] A few real before/after band cases.

**Numbers**
- [ ] Measured AI cost per report from billing, split by Task 1 and Task 2 and including retries, replacing the 1,500 UZS estimate (/founder-cfo).
- [ ] Margin per plan and per center tier at 50% and 100% allowance use, after payment fees and teacher payouts; every tier above zero (/founder-cfo). Do not sell more Premium center seats until this is positive.
- [ ] Prices accepted by buyers and reasons for saying no (/founder-consumer, then /founder-pricing).
- [ ] Rivals, their prices and promises; market size; how many centers are in reach (/founder-competitors).
- [ ] One channel with a measured cost per paying student; level-test and sample-page visitor-to-signup-to-paid conversion (real data, then /founder-consumer, /founder-marketing).

**Offer and focus**
- [ ] Name the one thing (instant Uzbek-language IELTS Writing feedback) and write one sentence for the student and one for the center.
- [ ] One outcome promise with a guarantee the CFO can afford, tied to an exam date or target band, instead of "5 / 12 / 25 analyses" (/founder-offer, after /founder-cfo).
- [ ] Demote what does not serve the core, starting with the level test unless it leads straight into an IELTS Writing attempt; decide which mode is the front door.
- [ ] Check prices and tier discounts against the market before changing them (/founder-pricing).

**Experience and safety**
- [ ] Walk every handoff end to end: sign-up, invite link expiring mid-signup, seat limit reached, balance top-up, Human Check round trip and refund.
- [ ] Record where first-time students stop in the first five minutes.
- [ ] Staging environment or separate Firebase project.
- [ ] A second person or a documented handover able to run the service.

### 4. Where the members disagree

- **How bad the weakness is.** Monopoly scores 4: the product is a good incremental one with no moat and unproven channels. Offers and Product score 6: a sharp, deadline-driven pain, a concrete core moment, and care in places customers cannot see.
- **What the level test is.** Monopoly counts it as designed-in distribution, with a caution that its audience may not be the buyer. Product treats it as off the core and the first thing to demote. Offers asks the open question: does it pull people who buy a Writing product, or people who want a free quiz? Only conversion data settles this.
- **What the center channel is worth.** Monopoly calls it the strongest channel, with switching cost from seats and contract expiry. Offers sees the center offer as selling a result a center can show, but warns it is only worth something with one paying, renewing center behind it, and flags thin margin on deep tiers. Product sees extra seams (link windows, seat limits) to walk through.
- **Whether the asset is real yet.** Monopoly sees consented essays and teacher reviews as a possible proprietary corpus; Product sees the same sample pages mostly as a quality-controlled growth channel; neither claims it is a moat today.

### 5. The strongest version of this business the board can see

The strongest version is narrower than what is built: **the Uzbek-language IELTS Writing feedback that a center can stand behind**, sold first to learning centers (one sale brings a class, seat limits and contracts create switching cost) and experienced by their students as one fast, trustworthy report. It needs three things the code does not yet have: a published comparison of the AI band against teacher bands, a measured cost per report that keeps every seat tier above zero margin, and one named result with a guarantee (for example "your band target by your exam date, or extra reports free") in place of report-count tiers. Human Check becomes the proof behind the AI band, the public sample answers become the one acquisition channel, and the level test either leads students straight into a Writing attempt or goes quiet. This differs from what is pitched: the pitch is a platform with several entry doors and three customer types; the board sees one report, one first buyer and one proven number, with everything else earning its place after that works.

### Open questions and which skill answers them

| Open question | Skill |
|---|---|
| Measured cost per report; margin per plan and per center tier | /founder-cfo |
| Will buyers pay these prices, and why do they say no | /founder-consumer, then /founder-pricing |
| Rivals, their prices, market size, centers in reach | /founder-competitors |
| Accuracy vs examiners; real results; paying centers; traffic and conversion | Founder must supply from real data |

Memos: `founder/board/offers.md`, `founder/board/monopoly.md`, `founder/board/product.md`. Inputs: `founder/idea.md`, `founder/board/brief.md`.

## The competition

Researched 2026-10-12 from public pages only. Scope: worldwide, with extra weight on Uzbekistan. Data: `founder/competitors.csv`.

**How solid this is.** Prices come from vendor pages read today unless marked. Several pages could not be read (BandCheck returned 403, IELTS Buddy refused the connection, IELTSWritingPro's own site was not reached, so its prices are from third-party listings). Customer reviews are very thin: only Writing9 has a usable Trustpilot page (9 reviews). Nothing here is a measured market size. Conversion at 12,500 UZS per US dollar is the rate used in your own code (`src/lib/centerPricing.ts`).

### 1. The table (most direct first)

| Competitor | Type | Channel | Comparable price | Positioning (their words) | Rating |
|---|---|---|---|---|---|
| [Rustam.ai](https://rustam.ai/) | Direct | Telegram; Uzbek / Russian / English | Free: 3 writing reviews a day. Pro 129,000 UZS/month, unlimited | "IELTS at the speed of AI" | none found |
| [Axiom AI](https://axiom.uz/) | Direct | Web + app; UZS prices | Free: 3 checks. 49,000 UZS/month for 20 checks. Teacher plans from 199,000 UZS per 2 months (150 checks) | "Your Path to Writing Excellence!" | none found |
| [EEC AI IELTS Bot](https://t.me/eecieltsbot) | Direct | Telegram | Free | "FREE 24x7 unlimited speaking & writing Task 2 practice" | none found |
| [BandCheck](https://peerlist.io/theulugbek10/project/bandcheck) | Direct | Web; maker handle looks Uzbek (unconfirmed) | Free (not verified; page 403) | not read | none found |
| [LexiBot](https://www.lexibot.me/pricing/) | Direct | Web, global | Free 20 credits/week; $2.00/month for unlimited writing (prepaid $24/year, no auto-renew) | "Learn languages with LexiBot" | none found |
| [Writing9](https://writing9.com/) | Direct | Web, English | $14.99/month; $7.99/week | "Get ready for IELTS writing section in 7 days" | 2.7/5, 9 reviews |
| [IELTSWritingPro](https://www.getapp.com/all-software/a/ieltswritingpro/) | Direct | Web, English | $29.99/month (third-party listing) | not captured | 0 reviews |
| [Cathoven](https://www.cathoven.com/blog/get-prepared-for-ielts-writing-for-free) | Direct | Web | Free: 3 evaluations/month; paid price not shown | "A Free Preparation Plan for IELTS Writing" | none found |
| [ielts.international checker](https://www.ielts.international/si/ielts-ai-writing-checker) | Direct | Web, multi-language | Free, no sign-up | "Score your essay in 30 seconds" (translated) | none found |
| [IELTS Advantage](https://www.ieltsadvantage.com/?p=2137) | Indirect (human marking) | Web | $29.95 per essay; $99.95 for 5; about 48 h | "IELTS Writing Correction Service" | none found |
| [IELTS Buddy](https://www.ieltsbuddy.com/essay-correction.html) | Indirect | Web | $15 per essay (search listing; page not read) | not read | none found |
| Tashkent centers, e.g. [Cambridge Learning Centre](https://yandex.com/maps/org/cambridge_learning_centre/209029096465/) | Indirect | Classroom | 996,000 UZS listed; period unclear | n/a | none found |
| Private tutors, Uzbekistan | Indirect | 1-to-1 | 6-12 million so'm (a competitor's claim, [Rustam.ai](https://rustam.ai/)) | n/a | n/a |
| General AI chatbots | Substitute | Any | Not checked | n/a | n/a |

For reference, WriteReady today: Free 1 report/week; Basic 19,000 UZS (5 reports), Standard 29,000 (12), Premium 49,000 (25).

### 2. Price range (AI checkers, one month of paid use)

| | UZS per month | Note |
|---|---|---|
| Lowest | about 25,000 | LexiBot, $2.00/month at 12,500 UZS/$ |
| WriteReady Basic / Standard / Premium | 19,000 / 29,000 / 49,000 | 5 / 12 / 25 reports |
| Axiom Student Light | 49,000 | 20 checks |
| Median of the five monthly prices found | about 129,000 | Rustam Pro, unlimited |
| Highest | about 375,000 | IELTSWritingPro $29.99, third-party listing |

Five monthly prices: LexiBot ~25,000, Axiom 49,000, Rustam 129,000, Writing9 ~187,000, IELTSWritingPro ~375,000. The two Uzbek-market tools (Axiom, Rustam) sit at 49,000 and 129,000.

Per report, on entry plans: Axiom 49,000 / 20 = about 2,450 UZS; WriteReady Basic about 3,800, Standard about 2,420, Premium about 1,960. So WriteReady is not the cheapest per report on Basic, and Premium is only slightly cheaper than Axiom. Free tiers matter more: Rustam gives about 3 reviews a day free, Axiom 3 checks, EEC bot unlimited, ielts.international unlimited, against WriteReady's 1 per week.

Human marking costs far more: $29.95 per essay (IELTS Advantage), about 374,000 UZS at your rate. WriteReady's Human Check price is configurable and was not in the brief, so it cannot be compared yet.

### 3. Positioning map (text)

Axes: **how it is delivered** (AI only, left, to human marker, right) and **how close to Uzbekistan** (global, bottom, to Uzbek-market, top).

```
Uzbek-market  |  Rustam.ai (Telegram)      WriteReady (AI + Human Check
              |  Axiom AI (UZS prices)      + centers)  <- only one found
              |  EEC bot, BandCheck(?)      with both a teacher and AI
              |                             in an Uzbek context
              |  Tashkent centers (classroom, human)   Private tutors
--------------+----------------------------------------------------
Global        |  LexiBot, Writing9,         IELTS Advantage, IELTS Buddy,
              |  IELTSWritingPro, Cathoven, TED-IELTS (human, per essay)
              |  ielts.international
              |        AI only  ------------------>  human marker
```

Second view, **price vs. free**: the Uzbek AI checkers are priced 0 to 129,000 UZS and most give meaningful free use; WriteReady's free tier is the stingiest found.

### 4. Complaints, ranked

Customer evidence is thin. Only Writing9 had reviews I could read, and no theme has three or more reviews.

| Theme | Where | Evidence | Strength |
|---|---|---|---|
| Billing surprises and refunds refused | Writing9 | "They won't sent you any email with the invoice or anything to your email regarding the monthly charges." ([Trustpilot, Mar 2026](https://ca.trustpilot.com/review/writing9.com)); "they do not accept a refund." (May 2024); "It's a total scam!" (Jul 2026) | thin (3 reviews) |
| Essay deleted after not subscribing | Writing9 | "they deleted my essay after I didnt purchased their sub" (May 2026) | thin (1) |
| AI band differs from the examiner | Academic studies, not customers | A 2025 study found ChatGPT-3.5 "typically assigning lower scores compared to official raters"; a GPT-4 study found substantial reliability but "individual discrepancies and outliers" ([CiteDrive](https://www.citedrive.com/en/discovery/chatgpt-35-as-an-automatic-scoring-system-and-feedback-provider-in-ielts-exams)) | studies, small samples |
| Accuracy claims nobody can check | Vendor pages | ielts.international: "within band 0.5 of human examiners in most cases"; Axiom: "more precisely than GPT-4", "trained on 2,000 checked essays"; none show a test | claims only |
| Positive | Writing9 | "I can only recommend it." (Feb 2025); "this app very important for me becouse my english skill very bad." (Jan 2026) | thin |

Not found: any review of Rustam.ai, Axiom, LexiBot, IELTSWritingPro or Cathoven, and no Reddit threads. Run `/founder-consumer` to put real objections in front of simulated buyers, and ask your own users directly.

### 5. The gap

Plainly: **no gap is proven yet.** The Uzbek market is not empty. At least two Uzbek-oriented AI checkers (Rustam.ai, Axiom) already sell in so'm, one with a Uzbek interface and free daily use, and two global tools undercut your price per month. What the evidence does support:

1. **Nobody shows proof of accuracy.** Every vendor claims a score is "accurate"; none publishes a comparison with examiner marks. Neither do you yet. The first one to publish one owns the trust position. This is an open lane, but it has to be filled with your own data.
2. **Uzbek-language feedback is thinly claimed.** Rustam.ai lists an Uzbek interface and auto-detects the user's language, but I could not confirm that its corrections and vocabulary meanings come in Uzbek. Your report's Uzbek meanings are the same idea; they are not unique, and not yet shown to be better.
3. **AI plus a real teacher in one place, for Uzbekistan.** The human-marker services found are English-language, priced in dollars and take about two days. I did not find an Uzbek service that combines instant AI feedback with a paid teacher review. Whether students want that at your price is unknown (`/founder-consumer`, `/founder-pricing`).
4. **Learning centers.** Axiom sells "Teacher" plans and LexiBot sells "Instructor" and "Class" plans (up to 15 students), so the center and teacher channel is not empty. I found no one offering an invite link with seats and contract terms for centers, but I did not look inside their products.

### 6. The threat

- **Fastest to copy: Rustam.ai.** It already has the channel (Telegram, which Uzbek students use), the languages, the so'm pricing, a generous free tier and a speaking and mock-test layer you do not have. It can add a human teacher or a center plan faster than you can build a Telegram presence.
- **Cheapest: LexiBot** at $2.00 a month and **free tools** (ielts.international, EEC bot) set a floor that makes 19,000 UZS for 5 reports hard to defend on price alone.
- **Closest on the center channel: Axiom** with its UZS teacher plans.
- **The substitute: a general chatbot.** A student can paste an essay into one for free. Whether your report is better than that is still unproven.

### Open questions and which skill answers them

| Question | Skill |
|---|---|
| What buyers say about price, free limits and why they would pick or skip you | /founder-consumer, then /founder-pricing |
| Whether centers would pay and what they use now | /founder-consumer; ask centers directly |
| Your Human Check price against IELTS Advantage's $29.95 | /founder-pricing, /founder-cfo |
| Rustam.ai's and Axiom's real usage, quality and customer reviews | Try both with 10 of your own essays; read their Telegram channels |
| Prices at Tashkent centers | Call or message three centers |

## The buyer panel

**2 buy · 18 pass** (10% buy) out of 20 simulated buyers. Seed 186957, so the same cards can be dealt again.

These are simulated buyers, not customers. Use this to find objections and weak spots, then confirm the big ones with real people before you spend.

### By segment

| group | buyers | buy rate |
| --- | ---: | ---: |
| Young working adult paying for it themselves | 7 | 29%  (thin) |
| School or university student, family-funded | 10 | 0% |
| Applicant on a funded path (scholarship, visa, abroad) already paying for classes | 3 | 0%  (thin) |

### By buying behaviour

| group | buyers | buy rate |
| --- | ---: | ---: |
| Price comparer | 2 | 50%  (thin) |
| Deadline panic | 3 | 33%  (thin) |
| Teacher-loyal | 2 | 0%  (thin) |
| Center-led | 4 | 0%  (thin) |
| Free-first | 4 | 0%  (thin) |
| Already uses a general AI chat | 3 | 0%  (thin) |
| Wants proof first | 2 | 0%  (thin) |

### By income

| group | buyers | buy rate |
| --- | ---: | ---: |
| $5,000 and up | 9 | 22% |
| $2,000 to $5,000 | 11 | 0% |

### Why they pass

| reason | buyers | in their words |
| --- | ---: | --- |
| trust | 11 | "My teacher already marks my essays and I only really trust a human's mark. I would try the free weekly report as a draft check, but I would not pay for AI when I already have a teacher." (P001) · "One free full report every week is enough for me, and I already pay for classes. I would rather use the free one than put my card into something that charges me every month." (P003) |
| habit | 7 | "My center's teacher already checks my essays and I do what she says, so I don't have a reason to pay for another marker. I might try the free weekly report if I see it on Telegram, but I wouldn't pay." (P002) · "I already paste my essays into ChatGPT and ask for a band, and it costs me nothing extra. The free weekly report here is nice to try, but one a week is enough for me and I don't see why I'd pay on top of what I already use." (P004) |

### Why they buy

| reason | buyers | in their words |
| --- | ---: | --- |
| timing | 1 | "My exam is in a few weeks and I have one free report a week, but that is not enough to practise before the date. 19,000 so'm for 5 reports is cheap enough that I would just try it and write my essays fast." (P014) |
| need | 1 | "I use the free weekly report first to see if the marking is any good. If my classmates say it matches their real band, I would pay for Standard, because 5 reports is too few when I want to write a lot, and 29,000 for 12 is fine next to a teacher." (P015) |

### What would flip a no

- If my teacher or someone I trust said the AI band scores match real IELTS marks, or if a real teacher's check on the same essay was cheap enough to add to the plan.
- If my center teacher or classmates told me to use it, or the free report showed me mistakes my teacher missed so I could see it was really useful.
- A clear refund promise written down, or a one-time payment for a pack of reports with no auto-renewal, so nothing is charged again unless I choose.
- Proof that its band scores match real IELTS examiner scores better than ChatGPT, or the free report limit being higher so I can use it daily before paying.
- Proof that its scores match real exam results, for example students posting their AI band next to their actual IELTS band, or a result checked by a real examiner.
- Classmates in my group chat saying their AI band scores matched their real IELTS results, or a clearly cheap Human Check price I can see first.
- Proof that the band score matches real IELTS results better than ChatGPT, for example classmates who got the same band on the exam, and a free report that is clearly better than what ChatGPT gives me.
- A few more free reports in the first week (like 3), so I can see the Uzbek explanations and band scores are clearly better than the free chat before I pay anything.
- Seeing proof that the AI band scores match real examiner scores, for example results from students who then took the real exam, or a teacher double-checking the AI report inside the plan.
- If the free weekly report ran out right before my exam and I saw clearly that the Uzbek explanations were much better than the free AI chat, I might pay for one month of Basic.
- A one-time purchase instead of an automatic monthly charge, or a clear refund promise, plus proof that the AI scores match a teacher's marks.
- My class teacher telling us to use it, or seeing proof that its scores match real examiner scores or my teacher's marks on the same essays.

Buyers say they would buy **1.0 times** in the first month on average.

20 buyers gave all four price answers. Run founder-pricing's van_westendorp.py on the answers folder.

## Pricing

Date: 2026-10-12. Prices you gave: Basic 19,000, Standard 29,000, Premium ("pro") 49,000 so'm a month. All figures in so'm.

**Read this first.**
- The buyer answers come from a 20-buyer simulated panel, so they pick what to test; they are not proof (`founder/pricing-curve.md`).
- The margins below use **1,100 so'm of AI per full report (Sonnet 5, about $0.09), an estimate dated 12 October 2026 from the prompt sizes and token caps in `api/feedback.ts`; it is not a measured bill**. The code's own figure is 1,500. They are before payment fees, teacher payouts, hosting and tax, which are not known.
- Price was not why the panel passed. Of 18 who passed, 11 gave "trust" and 7 gave "habit"; none gave "price". Changing the price will not by itself move the buy rate.

### 1. The price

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

### 2. The ladder

The current good / better / best works in shape. What it lacks is a reason to step up that is not just "more reports".

- **Basic 19,000: the try-it plan.** 5 reports. Matches the panel's bargain point. Buyers who chose it said "19,000 for 5 reports is cheap enough that I would just try it" (P014, panel buyer).
- **Standard 29,000: the plan to push.** 12 reports. P015 would pay this, because "5 reports is too few when I want to write a lot". The upper edge of what buyers call acceptable is 35,042, so there is little room above it.
- **Premium 49,000: fix before leaning on it.** Two options to test, both worked from your cost estimate:
  - **Premium as is:** 49,000 for 25 reports. Margin 21,500 at full use.
  - **Premium lite:** 39,000 for 20 reports. Cost 22,000, margin 17,000 (44%, the same share as today), 1,950 so'm per report, and it sits closer to the top of the range.
  - Lowering the price without lowering the allowance is not safe: 39,000 for 25 reports leaves 11,500 at full use.
- **Human Check stays a separate, visible price.** Several buyers said they would pay a teacher or want "a clearly cheap Human Check price I can see first". Its price is configurable in your code and was not in the brief, so it cannot be compared with the market yet.

### 3. The opening offer

The panel's loudest price-adjacent asks were about risk, not amount:
1. **A written refund promise, or a one-time pack with no auto-renewal** (raised by five of the 20 as their main doubt: P003, P011, P013, P014, P020). Check how renewal works today. If monthly payments do not renew by themselves, say so plainly on the pricing page ("pay for 30 days, nothing renews"). If they do, a one-time 30-day pass at the same 19,000 and 29,000 is a terms change, not a discount. Competitor Writing9's most serious reviews are about surprise charges and refunds, so this is where trust can be won.
2. **3 free reports in the first week** (then back to 1 a week). Cost at your estimate is about 4,500 so'm once per new user. End date: run it for the first 4 weeks after any relaunch, so it does not become the permanent free tier.
3. **No "was X" price.** Do not invent a crossed-out price.

### 4. What to test with real buyers

The panel cannot say which of these wins. Use real signups.

| Test | A | B | What to count |
|---|---|---|---|
| Premium shape | 49,000 for 25 reports | 39,000 for 20 reports | Share of paying students who choose Premium; whether Standard sales fall |
| Entry price | Basic 19,000 for 5 | Basic 15,000 for 5 (the panel's median bargain; cost 5,500, margin 9,500 = 63%) | Free-to-paid conversion in the first 7 days |
| Terms | "Cancel any time" as now | "30 days, nothing renews" stated at the price | Paid conversions and refund requests |

How: show each variant to every other new signup (or alternate weeks if traffic is small), for a fixed run, and count paid conversions. No sample size is given here because there is no real conversion rate to size from; `founder/competitors.md` and `founder/board.md` both list real conversion as an open number. Change one thing at a time.

### 5. The panel's price objections, verbatim

1. "I would rather use the free one than put my card into something that charges me every month." (P003)
2. "I already paste my essays into ChatGPT and ask for a band, and it costs me nothing extra." (P004)
3. "…5 reports is too few when I want to write a lot, and 29,000 for 12 is fine next to a teacher." (P015)

### What this changes

- Prices stay: Basic 19,000 and Standard 29,000. No `numbers.json` change.
- Premium needs a test before any change; if you move it, update the plan table in `src/lib/plans.ts` and `api/_lib/shared.ts` together, as the code comments instruct.
- Next: `/founder-cfo` to replace the 1,100 so'm estimate with a measured cost and add fees and teacher payouts, then `/founder-offer` for the guarantee and the one named result.

## The numbers

Date: 2026-10-12. Replaces the earlier partial note. The tool's raw output prints "$"; every figure here is **so'm**. `$1 = 12,500 so'm` (the rate in your code).

### The honest starting point

You told me: **1 real user, nobody paying yet, no advertising yet**; Vercel, email and Firebase on free plans; domain 27,000 so'm a year; the Anthropic bill depends on users; your bank charges nothing for card transfers.

So **there is no revenue history to measure**. `numbers.json` is a **planning case**, not a forecast. Every input is listed in `founder/cfo-sources.md` with where it came from.

### What the case assumes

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

### What the tool says (base case)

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

### The line to watch: how many free users it takes to win one payer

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

### Three ways to improve it (each with its number)

1. **Raise conversion.** Going from 5% to 10% moves a Standard payer from 13,343 to 18,110 a month. That is the proof post, teacher recommendations and a clearer free-to-paid step; none costs money.
2. **Make the free check cheaper to give.** It is already the score-only marking (about 440 so'm against about 1,100 for a full report). Haiku 5.5 is listed at one tenth of Haiku 4.5's price (`founder/ops.md`). If a cheaper model can mark a free check acceptably, the 477 so'm per free user a month falls with it. Test quality first; the free report must still be the same marking (a stated promise on the pricing page).
3. **Hold usage down on the cheapest plans, or price by what is used.** Premium's 25 reports leave 21,500 at full use; each unused report is margin.

### Board money conditions (`founder/board.md`)

| Condition | Status |
|---|---|
| Measured AI cost per report | **Not met.** Still an estimate (about 1,100 so'm for a full report, about 440 for a free check); check the Anthropic console for the real figure. |
| Margin per plan after fees and payouts | **Partly met**: bank fee is 0; Human Check payouts not modelled; margin per plan in `founder/pricing.md`. |
| Free-tier cost vs conversion | **Open, and now the deciding number.** |

### Left for you to supply (and update the file)

- **Paying students and free actives** once the launch plan runs, to replace the 10-a-month and 9-free-per-payer assumptions.
- **Anthropic bill and reports covered**, to replace the 1,100 so'm estimate.
- **Vercel and Firebase**: when the free limits are crossed, add the cost as a fixed line. Vercel's Hobby plan is described as personal, non-commercial use; if you are charging students you may need Pro ($20/month plus per seat). Confirm in Vercel's terms.
- **Your own time.** A fixed line of 0 flatters the margin. Put a figure there when you take pay.

Not financial, tax or legal advice. An accountant should check your registration, tax and the use of a personal card for business income before real money moves.

## Marketing

Date: 2026-10-12.

### What this is built on, and what is missing

| Input | Status |
|---|---|
| `founder/panel/results.md` (20 simulated buyers, 2 buy) | Read. The buy rate is an upper bound; the segments are thin. |
| `founder/competitors.md` | Read. |
| `founder/pricing.md` | Read. |
| `founder/offer.md` | **Missing.** `/founder-offer` has not run, so there is no named result or guarantee yet. |
| `founder/numbers.json` | Planning case, updated 12 Oct 2026. The budget section uses the margins in `founder/cfo.md`, which rest on a 1,100 so'm per full report **estimate**, not a measured bill. |

WriteReady is already live, so "launch" below means the day you start this push with the new positioning. Day numbers are relative to it (L-14 = 14 days before). Put real dates in once you pick the day.

**The honest headline.** The panel's two reasons for passing were trust (11 of 18) and habit (7 of 18). Neither is fixed by advertising. The one thing that does move trust, proof that the AI band matches a teacher's mark, does not exist yet. So the first two weeks of this plan build that proof, and the rest of the plan should not spend money before it is in hand.

### 1. Evidence that drives the plan

- **Who bought:** both buyers were working adults paying for themselves, one with an exam date in a few weeks ("deadline panic") and one comparing plans. Students funded by family (10 of 20) and funded applicants (3 of 20) did not buy. Segments of 3 to 10 buyers are a hint, not a finding.
- **What would flip a no** (most repeated):
  1. Proof that scores match real exam results or a teacher's marks.
  2. A teacher or classmates saying use it.
  3. A refund promise or a no-auto-renew pack.
  4. About 3 free reports in the first week.
- **What the market does:** Rustam.ai lives in Telegram with 3 free reviews a day and a Uzbek interface; Axiom sells 49,000 so'm for 20 checks; free tools (EEC bot, ielts.international) exist. Nobody found publishes accuracy against examiners.

### 2. Positioning

Template: *For \<segment\>, who \<problem\>, WriteReady is the \<category\> that \<the gap\>, unlike \<nearest alternative\>.*

**Version A: the deadline candidate (acquisition)**
For IELTS candidates in Uzbekistan with an exam date who cannot wait days for a teacher's mark, WriteReady is the IELTS Writing checker that scores each of the four criteria against the official band descriptors and explains every mistake in Uzbek in minutes, unlike a general AI chat that gives a band with no IELTS rules behind it.
Supported by: both buyers; the two behaviours with a buyer were price comparers (1 of 2) and deadline panic (1 of 3), both very thin. Facts behind it: README (public descriptors in the prompt, overall band computed in code with IELTS rounding), the Uzbek vocabulary meanings.
Limit: "unlike a general AI chat" is a difference in method, not a claim that it is more accurate. Do not say "more accurate" until the comparison exists.

**Version B: the teacher's second pair of eyes (channel)**
For IELTS teachers and centers in Uzbekistan whose students write more essays than they can mark, WriteReady is the writing practice tool that gives each student a band per criterion between lessons and brings a whole class in with one link, unlike marking every essay by hand.
Supported by: the panel's center-led group (4 buyers, 0 bought) said their teacher's word decides, and "my class teacher telling us to use it" was a named flip. Also the invite-link feature that exists today. Competitors sell "Teacher" and "Instructor" plans too (Axiom, LexiBot), so this is not a clear gap.

**Version C: the checker that shows its homework (after proof)**
For candidates who do not trust an AI band, WriteReady is the IELTS Writing checker that publishes how far its bands are from a teacher's, unlike tools that only say they are accurate.
Supported by: the most repeated flip answer and the competitor evidence that nobody publishes this.
Limit: this version is **unusable until the comparison is done**. It is the strongest positioning available and the one that costs a founder-run test, not money.

**Recommendation:** use **A** to speak to individuals and **B** as the way you reach them (teachers and centers decide for many of them). Hold **C** until the proof exists, then lead with it.

### 3. Channels

| Channel | Why it fits this buyer | Rough cost | How you will know it worked |
|---|---|---|---|
| **Teachers and centers** (invite link and QR, one-page "try it with your class") | The strongest named flip: a teacher's say-so. One teacher reaches a whole class. The product already has the invite link. | Founder time; no cash | Students joined through links per center; share of them who write a second essay |
| **Telegram** (IELTS prep groups, your own channel, answers in comments) | Where Uzbek IELTS tools such as Rustam.ai and EEC already sell, and where the panel's habit lines placed students | Founder time | Signups from Telegram links (use a tagged link); posts shared |
| **Short video: Instagram Reels and TikTok** (the hooks below) | Students and candidates see this daily; cheap to make with screen recordings | Founder time | Saves, shares, link clicks, signups |
| **Sample answers and the level test** (already built) | Free search entry points, no ad spend | Already built; time to approve samples | Visitors to signup to first report (not measured yet) |

**Not doing, and why:**
- **Paid ads for now.** See section 6: at the margins the code estimates, a paid acquisition cannot pay back in the first month, and conversion and retention are unknown.
- **Influencer deals.** No cost or conversion data; if you later pay anyone, they must disclose it as an ad.
- **Google Ads.** Same reason as paid ads; the search entry points are already free.

### 4. The 30-day campaign (L-14 to L+16)

**L-14 to L-1: build the proof and the kit (no ads, no claims yet)**

| Day | Channel | What goes out / what you do |
|---|---|---|
| L-14 | Founder task | Pick 30 real essays (your consented students or volunteers) with a teacher's band. Mark them with WriteReady with no hints. Record both bands side by side. Do not choose essays to flatter the result. |
| L-13 to L-10 | Founder task | Finish the comparison. Write down the average gap, how often it is within 0.5, and the worst misses. This is the claim, whatever it turns out to be. |
| L-9 | Founder task | Fix anything the misses show, or note them honestly in the product. |
| L-8 | Teachers | Message 10 teachers or centers you know: a one-page "try WriteReady with one class this week, free" and the invite-link steps. Ask for one class, not a contract. |
| L-7 | Telegram | Join 5 IELTS groups. Answer questions for a week without links. |
| L-6 to L-4 | Video | Record 6 screen-recording clips (hooks 1, 2, 4, 6, 7, 10). Keep them under 30 seconds. |
| L-3 | Product | Decide the launch terms (see section 5): a one-time-pass wording that is true, and the 3-free-reports first week. Check the Terms say the same. |
| L-2 | Channel | Create a tagged link for each channel so signups can be counted. |
| L-1 | All | Schedule the first week. Write the proof post (hook 3) with the real numbers. |

**L to L+7: launch week**

| Day | Channel | Message |
|---|---|---|
| L | Telegram + video | Proof post (hook 3): "We checked N essays against a teacher's marks. Here is the gap." Put the true N and the true gap. |
| L+1 | Video | Hook 1: the same essay in a general AI chat and in WriteReady, side by side, no verdict said aloud; viewers compare. |
| L+2 | Teachers | Follow up the 10 teachers with their class's first results (counts only). |
| L+3 | Video | Hook 4: "The free weekly report is the full thing, not a demo." |
| L+4 | Telegram | Answer-in-comments day: take essays from the group and show the four-criteria breakdown (with the author's consent). |
| L+5 | Video | Hook 8: the deadline pitch with the plan prices. |
| L+6 | Level test | Post the free level test (no sign-up) with a link to try an IELTS essay after it. |
| L+7 | All | Count: signups, first reports, paid. Compare to section 6. |

**L+8 to L+16: learn and repeat**

| Day | Channel | Message |
|---|---|---|
| L+8 | Teachers | Ask each class teacher for one honest line about how it went; post only with their permission and their name. |
| L+9 | Video | Hook 6: teachers, invite your class with a link. |
| L+10 | Video | Hook 9: price per report (3,800 / 2,417 / 1,960 so'm), no comparison to competitors by name. |
| L+11 | Telegram | "Most common mistakes this week" from consented, anonymised essays (only with the sample-answer consent system). |
| L+12 | Video | Hook 5 or 10 depending on the terms you set. |
| L+13 | Product | Check the numbers in section 6; stop or change one channel. |
| L+14 | Teachers | Offer the 10 teachers a centers conversation if a class kept writing. |
| L+15 | Video | Hook 2: how a band is worked out. |
| L+16 | All | Review: what to keep, what to stop, what to test next (the pricing test table in `founder/pricing.md`). |

**When there is nothing new to say:**
- A short clip of how the report is built (the four criteria, the rounding rule).
- "One common mistake, one fix" in Uzbek, from public sample answers.
- A student-facing exam-day checklist.
- A question to the group: "Task 1 or Task 2: which one is harder?" (also teaches you what to write about).

### 5. Ten hooks (each answers a panel objection or reason)

Each states a fact the product can back today, or is marked as waiting on something.

| # | Objection or reason it answers | Format | Hook |
|---|---|---|---|
| 1 | "ChatGPT already does it for free" (3 buyers) | Video, first 3 seconds | "Paste the same essay into ChatGPT and into WriteReady. Compare what each says about your introduction." (an invitation, not a claim) |
| 2 | "I don't believe an AI band matches an examiner" (11 buyers, trust) | Video | "Here is how we work out your band: four criteria, the official descriptors, the IELTS rounding rule. No guessing." (README) |
| 3 | Same, strongest form | Post / video | "We checked [N] essays against a teacher's marks. [X]% landed within half a band. Here are the misses." **Only after the comparison; never with made-up numbers.** |
| 4 | "One free report a week is too little to judge" (at least 3 buyers: P004, P008, P019) | Video | "The free weekly report is the full report, not a demo. Same marking as paid." (README) |
| 5 | "Charged every month, no refund" (5 buyers) | Pricing page + post | State the real terms plainly. **Use "no auto-renew" only if true; the help chat today says payments are final and unused reports are not refunded.** |
| 6 | "My teacher or center already marks" (center-led, teacher-loyal) | Teacher post | "Teachers: scan a QR, your class joins. Your students get a band per criterion between lessons." (invite link, 10-minute window) |
| 7 | Why this over a global tool | Video | "Mistakes explained with Uzbek meanings: vocabulary, grammar points, a model answer." (README) |
| 8 | "Exam is in weeks" (deadline panic) | Ad / post | "Exam in 3 weeks? 12 reports for 29,000 so'm." (prices) |
| 9 | Price comparers | Post | "Per report: Basic 3,800, Standard 2,417, Premium 1,960 so'm." (arithmetic from plans) |
| 10 | "I'd rather pay a person than a machine" (teacher-loyal) | Video | "Keep your teacher. Use WriteReady for the 20 essays between lessons; send the best one to a real teacher with Human Check. You see the price before you pay." (PRODUCT.md) |

### 6. Budget and numbers

**Cash budget: none until the proof exists and real conversion is known.** The money you have is time, and the first two weeks are free work.

**The most you can pay to win a paying student.** From `founder/cfo.md` (estimate-based, before payment fees and hosting):

- What one paying student leaves a month: **about 15,800 so'm if they use every report, up to about 22,400 if they use half** (Standard).
- Panel's first-month purchases: 1.0 per buyer, among buyers; overall 2 of 20 bought, 10%. That is an upper bound.
- **Free checks cost money before anyone pays.** One free check is about 440 so'm. If 10 of every 100 triers pay (the panel's ceiling), you spend 100 × 440 = 44,000 so'm of AI on free checks to win 10 paying students, which is 4,400 per paying student, **under a third of one month's margin (15,800) before any ad spend.** At a 5% conversion it is 8,800.
- So the free tier is paid back within a payer's first month, but any ad spend on top has to fit too. A rule you can adopt as a policy (my suggestion, not a fact): keep total cost per paying student, free-check AI cost plus any spend, **under two months of margin, about 31,000 so'm**, and only spend once retention shows students pay for a second month.

**Three numbers to watch every week, and the level that means change something** (my proposed triggers):

| Number | Where from | Change something if |
|---|---|---|
| Free signup to paid conversion | Tagged links + the admin panel | Under 5% after 100 free actives |
| Cost per paying student (free-report AI cost + spend) | Anthropic bill ÷ paying students won | Above about 22,000 so'm |
| Paying students who pay a second month | Plans history | Under 50% |

Teacher channel counters: students joined per class and how many wrote a second essay.

### 7. Rules for this plan

- **No fake reviews, follower counts, testimonials, before/afters or "as seen on".** A teacher's quote goes out only with their name and permission.
- **Panel quotes are research.** They come from simulated buyers; never use them in an ad or post as customer words.
- **Do not promise a band.** Say it is an AI estimate and not an official IELTS result; the product's own pages should say the same.
- **Disclose any paid partnership** (a paid post or a free account given for a post).
- **Check advertising rules** for claims in Uzbekistan before running paid ads. This is not legal advice.

### Open before you start

- Run the 30-essay comparison (L-14 to L-10). Everything after depends on its result.
- Check the real terms before using hook 5, and make the Terms and the help chat say the same thing.
- `/founder-offer` for the named result and an affordable guarantee.
- Real counts for the three weekly numbers, so these triggers can be replaced with your own.

Next: `/founder-brand`, then `/founder-launch`.

## Brand

Date: 2026-10-12. Read first: `founder/idea.md`, `founder/marketing.md` (Version A positioning, first audience), `founder/competitors.md`, `founder/panel/results.md`, plus your own `DESIGN.md`, `PRODUCT.md` and `public/logo.png`.

**The short version.** You already have a name, a domain, a logo and a design system. This brand brief does not redo them. It states the promise and voice in one place, checks the name the way the skill asks, and flags the few spots where the brand and the facts disagree. I recommend **keeping the name WriteReady**.

Limits: I can run only public searches. Nothing here is a trademark opinion. A trademark lawyer in Uzbekistan must confirm any name, and nothing is registered until you register it.

### 1. The name

#### What I checked on WriteReady

| Check | Finding |
|---|---|
| Domain | `writeready.uz` is yours (in use). `writeready.com`, `writeready.app` and `writeready.org` all resolve to an address, so someone holds them (in use or parked; not known). `writeready.io` and `writeready.co` have no DNS record, which does not mean they are free; confirm at a registrar. |
| Search for the exact name | Web searches for "WriteReady" and "Write Ready" with IELTS or writing software found nothing using that name. That is not a trademark clearance. It also means the name has little search presence of its own beyond your site. |
| Confusion with competitors | Nearest names found: *Write Right for Exam* (an app for English exam writing), *Writing9*, *WriteWell Online*, *Write Right Now*. None is the same, but "Write Right for Exam" does the same job under a similar-sounding name. See `founder/competitors.md`. |
| Handles | Not checked. Instagram, TikTok, X, YouTube and Telegram handles need a manual look (these sites need a login or block automated checks). |
| Trademark | Not done. Search yourself (links below). |

#### Why keep it

- **It says the job.** "Write" plus "Ready" for the exam. Easy to say, spell and remember in English, which is the language of the exam.
- **A rename costs more than it gives.** The name is on the live domain, the install icon, the sitemap and every sample-answer page that search has started to index (`README.md`).
- **The risks are manageable.** It is two common words, so it is weak as a trademark and hard to own in search. The fix is the full name "WriteReady IELTS" in titles and a distinctive logo, which you already have.

#### If you ever do rename: ten candidates

Only worth it if the trademark check fails. Each reads as a sign and as an app icon.

| Name | Style | What it says | Risk |
|---|---|---|---|
| BandReady | Descriptive | You are ready for your band | `bandready.com` resolves to an address; `bandready.uz` has no DNS record |
| BandUp | Evocative | Go up a band | `bandup.uz` and `bandup.com` both resolve; common phrase |
| BandBoard | Invented | A board of your bands | `bandboard.uz` has no DNS record; unclear meaning |
| Bandly | Invented | Band, friendly | `bandly.com` is held; `bandly.uz` gave an error, retry |
| Yozuv | Uzbek word | "Writing" in Uzbek | `yozuv.uz` and `yozuv.com` both resolve; very generic |
| Esse | Uzbek loan word | "Essay" in Uzbek | Very generic; unchecked |
| EssayBand | Descriptive | Essay plus band | Reads as a generic tool; unchecked |
| Task Two | Descriptive | The Task 2 essay | Too narrow: it leaves Task 1 out |
| Ball | Uzbek word | "Score" in Uzbek | Common word; hard to search; unchecked |
| WriteReady (current) | Descriptive | As above | Weak trademark; confusion with similar names |

**Shortlist of three, if a rename were forced:** BandReady, BandUp, Yozuv. All three have domain conflicts or are generic, which is a reason to keep what you have.

#### The trademark check you must run yourself

- **Official search:** WIPO Global Brand Database, <https://branddb.wipo.int>, for the exact name and close spellings. For Uzbekistan, use the national Intellectual Property Agency's register; confirm its official site and whether it needs a local filer.
- **Classes to search (Nice classification):** 41 (education and training), 9 (downloadable software), 42 (software as a service).
- **Where else you sell:** if you plan to sell outside Uzbekistan, add each market's register (for example EUIPO, UKIPO, USPTO).

### 2. The promise, the tagline and the voice

#### The promise (one line, what a student can count on every time)

> **Know where your Writing band stands and exactly what to fix, in Uzbek or English.**

Each part is backed by the product: a band per criterion, corrections, vocabulary with Uzbek meanings, grammar points and a model answer (`README.md`). It does not promise a band on exam day, which the product cannot promise.

#### Tagline options

| Option | Why |
|---|---|
| **Your band, explained.** | Short, ties to the promise, and echoes the trust gap the panel raised. |
| **Write. Get marked. Fix it.** | Three steps, plain. |
| **Yozing. Tekshiring. Yaxshilang.** (Write. Check. Improve.) | Uzbek. Have a native speaker check the wording before use. |

**Recommended:** "Your band, explained." Stronger once the accuracy comparison in `founder/marketing.md` exists: then "Your band, explained, and checked against teachers" is true and special.

#### Voice: three adjectives

| Voice | Do | Don't |
|---|---|---|
| **Plain** | Short sentences. Say what the report contains. Use the student's words ("mistake", "fix"). | Education jargon, "AI-powered", "revolutionary", "unlock your potential". |
| **Exact** | Give numbers and name the criteria. Say what the free report is and what the paid one adds. | Promise a band or say "accurate" or "guaranteed" without the comparison to back it. |
| **Steady** | Calm about mistakes and about money. State prices and terms plainly. | Pressure ("last chance", fake urgency), or shame for a low score. |

#### Before and after, from `founder/pitch.md`

**Before:**
> WriteReady IELTS (writeready.uz) marks your IELTS Writing Task 1 and Task 2 essays with AI and shows the result in Uzbek and English: a band score for each IELTS criterion, sentence-by-sentence corrections, vocabulary with Uzbek meanings, grammar points and a model answer.

**After:**
> Write your Task 1 or Task 2 essay. You get a band for each of the four IELTS criteria, every mistake explained in Uzbek or English, and a model answer. One full report a week is free.

(Check how long a report really takes before adding a time like "in minutes".)

### 3. The look

This is already built. The facts, from `DESIGN.md` and `public/logo.png`:

#### Colour

| Colour | Hex | Job | Contrast (WCAG) |
|---|---|---|---|
| Ink blue | `#4f46e5` | Primary: buttons, links, the logo field | White text on it 6.29:1 (AA). On white 6.29:1. |
| Field ink | `#14132b` | Deep field behind bright cards; text on the colour fields | On amber 13.97:1, mint 14.18:1, lilac 12.53:1 (AAA). White on it 18.14:1. |
| Gold | `#f59e0b` | The slash in the logo; small accents | **2.15:1 on white. Never use it for text.** Text on gold: `#0f172a` at 8.31:1. |
| Fields | amber `#ffdf8a`, mint `#bdeedb`, lilac `#dcd0ff` | The "colour card" fields that organise a page | Use field ink on them |
| Dark mode | ink blue `#818cf8` on `#0f172a` | Dark-mode primary | 5.98:1 (AA) |

All the pairs I checked pass AA for body text. Gold is the one colour that does not; it is used only as a graphic in the logo.

#### Type

| Use | Face | Where to get it |
|---|---|---|
| Display and card titles | Wix Madefor Display, weight 800 | Google Fonts |
| Text and interface | Inter | Google Fonts |
| Figures (band numbers) | IBM Plex Mono | Google Fonts |
| The student's answer | Source Serif 4 (or Arial for exam look) | Google Fonts |

All four are open-source families on Google Fonts, normally under the SIL Open Font License. Confirm the licence text in the font files you ship.

#### Logo (current)

A white rounded "W" with an amber slash on an indigo rounded square (`public/logo.png`, `public/logo.svg`). Readable at 32px. The slash reads as a correction stroke or a tick, which suits an app that marks essays.

What to check:
- A single-colour (all white or all ink) version for dark photos and print.
- A horizontal lockup: icon + "WriteReady" in Wix Madefor Display 800, for headers and social banners.
- Whether it looks like another IELTS app's icon. I have not compared the logos of the competitors in `founder/competitors.md`; do it by eye before you print anything.

To generate lockup concepts with an image tool, mark them as concepts, not a finished logo.

### 4. The first five touchpoints

| Touchpoint | What it should say |
|---|---|
| **Homepage** | "Your band, explained." Under it: the three things you get (band per criterion, mistakes explained in Uzbek or English, a model answer), then "One full report a week is free." No claim of accuracy until the comparison exists. |
| **The report itself** | Header: the four criteria with the band for each and the overall band, with a line "This is an AI estimate, not an official IELTS result." |
| **Payment confirmation** | "You're on Standard: 12 reports until [date]. Prices and terms: [link]." State whether it renews, in the same words as the Terms. |
| **First social post** | The proof post from `founder/marketing.md` (hook 3), once the 30-essay comparison is done. Before that: how a band is worked out (four criteria, official descriptors, IELTS rounding). |
| **Reply to the first complaint** | "Thank you for telling us. Please send your account email and a screenshot to @writeready_admin on Telegram so we can look at it. We'll tell you what we find." Do not promise a refund, a plan change or a date in the first reply, which matches what the help chat is already told to do (`api/chat.ts`). |

### 5. Where the brand and the facts disagree

- **"Premium" or "pro".** You called the top plan "pro" when asking for pricing. The code, pricing page and panel call it **Premium**. Pick one and use it everywhere, including in Uzbek copy.
- **The tagline that sells trust needs proof.** "Your band, explained" is true today. Anything with "accurate", "match real exam" or "like an examiner" is not, until the comparison exists.
- **Terms and promise.** If you want a "steady" voice about money, the Terms ("payments are final") and the pricing page must say the same thing, and the voice must say it plainly rather than hide it.

Next: `/founder-ops` and `/founder-launch`.

## Operations

Date: 2026-10-12. Built from your repo (`vercel.json`, `api/`, `src/pages/PricingPage.tsx`, `README.md`, `PRODUCT.md`) and from public price pages read today. I did not use the product, the admin panel or your accounts, so anything about how you run it day to day is inferred from code and marked.

**Three facts from the code that change the plan**

1. **Payment is a manual card transfer.** The pricing page tells the student to transfer the amount to a card and send the receipt, with their sign-up email, to your Telegram account. It promises activation "within 24 hours of your message" (`src/pages/PricingPage.tsx`). There is no payment processor. That means every sale needs a human, and a deadline-panic buyer waits up to a day.
2. **The comments describe Vercel's free plan.** `api/_lib/routes/botDaily.ts` says "the free plan allows one daily job per hour". Vercel's pricing page says "Our Hobby plan is for personal, non-commercial use." A paid, public product on Hobby is a risk (see risk 3).
3. **One shared Firebase project and one person.** No staging environment (`PRODUCT.md`), one admin, and the same login holds payments, plans and student data.

No `founder/numbers.json` exists, so none was updated. For `/founder-cfo`: the payment fee line is probably **0 % for a processor, plus whatever your bank charges per transfer, plus your time**, and that needs your answer.

### 1. The daily cycle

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

### 2. Suppliers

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

### 3. People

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

### 4. Routines (SOPs)

#### A. Confirming a payment (the one that matters most)

1. A receipt arrives on Telegram with the sign-up email.
2. Open the bank app. Confirm the amount, the sender and the date match.
3. Find the account in the admin panel by email. Check the plan the student chose and the amount against the price list (19,000 / 29,000 / 49,000, or the custom pack).
4. Switch the plan on. Check the end date is one month on.
5. Reply on Telegram: the plan, the number of reports and the end date.
6. Write the receipt in a payments sheet: date, email, plan, amount, your initials. This is the bookkeeping.
7. If the amount is wrong or the receipt does not match: say so politely and ask for the correct transfer. Never switch a plan on a screenshot you have not matched to the bank.

Target: under 4 hours in the day, under 12 overnight.

#### B. A Human Check

I did not read the Human Check code path closely, so treat this as the routine to adopt and check it against how the teacher portal really works.

1. The student's balance covers the price shown before they confirm.
2. The teachers' Telegram chat is notified; one teacher takes it.
3. The teacher uploads the feedback document within an agreed time (decide one, for example 24 hours).
4. If nobody takes it, or it is late: you assign it or refund the balance.
5. Teacher earnings are the price minus the platform fee (`src/firebase/teachers.ts`).

#### C. Approving a sample answer

1. Read the essay. Check it contains no names, school or phone number.
2. Approve only if it is Band 7 or higher and consented. Reject otherwise.
3. Approved samples go live on the next deploy; do not deploy for each one.

#### D. A complaint ("my band looks wrong", "I paid but have no plan")

1. Reply within a day. Do not promise a refund, a change or a date in the first reply (the help chat is already told the same).
2. Ask for the account email and a screenshot.
3. Look up the report: was it refunded automatically? Is the plan on?
4. Decide: fix, explain, or escalate. Write down what you found.
5. If it is a payment where money was taken and the plan never switched on, switch it on at once; the Terms name this as a case that is refunded or fixed.

#### E. A bad day: the site is down or the AI fails

1. Check Vercel's deployment errors and Anthropic's status.
2. If students are affected for more than 15 minutes, switch maintenance mode on (it keeps the staff portals open and shows a countdown).
3. Post one line on Telegram.
4. Failed reports are refunded automatically; check a few.
5. After: write what happened and what changed.

#### F. Weekly reorder

Nothing is physical. The weekly "reorder" is: top up your Anthropic balance if prepaid, renew anything expiring in the next 30 days (domain, email plan), and check Resend's daily cap against signups.

### 5. Tools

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

### 6. Licences, permits and insurance (Uzbekistan: confirm everything)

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

### 7. Risk register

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

### What to do first

1. Check which Vercel plan you are on (**risk 3**).
2. Write SOP A into a note someone else could follow, and name a second person (**risk 1**).
3. Set up the payments sheet today (**risk 2**).
4. Create a second Firebase project for development (**risk 4**).
5. Answer the CFO's payment-fee and cost questions; the bank transfer fee, the Anthropic bill and the Vercel plan feed `numbers.json`.

Next: `/founder-launch`.

## Launch plan

Written Monday 2026-10-12. WriteReady is already live, so "launch" means the day you start the push in `founder/marketing.md` with the new positioning, the proof post and a founding-member offer.

**Target date: Monday 26 October 2026 (L).** This is the earliest realistic date I can give, not a date you told me. It leaves 14 days for the marketing calendar's build phase. **If the 30-essay accuracy comparison is not back by Tuesday 20 October, move L to Monday 2 November.** Launching without it removes the strongest hook (see "Critical path").

Gaps in the pack that this plan has to work around:
- `founder/offer.md` is missing (`/founder-offer` has not run), so there is no named result or guarantee yet.
- `founder/numbers.json` is a planning case: break-even is under one paying student, and the cost per report is still an estimate (about 1,100 so'm for a full report).
- Open questions from `founder/ops.md`: your Vercel plan, a second Firebase project, the bank transfer fee.

### 1. Test before you spend

You are not about to sign big costs: the product is built and cash spend is near zero. The test is therefore about **whether real people pay, and whether teachers bring their classes**, before you spend time and money on paid reach. Two cheap tests run in parallel from launch day, each with a success line written now.

#### Test A: founding-member pass (students, subscription test)

**What the buyer sees:** a 30-day pass, paid up front by card transfer, no renewal, at the plan prices already in `founder/pricing.md`. Add 3 extra reports for founding members, which costs about 4,500 so'm of AI each at the estimate, and a plain line that nothing renews. Open from L to L+14 (Monday 9 November), then closed so it does not train buyers to wait.

**Do not say** "guaranteed", "accurate" or a band promise.

| | Level |
|---|---|
| **Success** | At least **5 of every 100 free users who open a report** in the 14 days buy a pass (5%), **and** at least **10 passes in total**. |
| **Weak** | 2 to 4 of every 100, or fewer than 10 passes. Not a no; go to `/founder-offer` and test the free report size and the terms next. |
| **Failure** | Fewer than 2 of every 100 after 100 free actives. Panel buyers (10%, an upper bound) overstated demand; stop acquisition, fix trust and offer before reach. |

Compare with the panel: 2 of 20 bought (10%). Real buyers coming in at half that (5%) is a good result; well under 2% means the panel flattered the product, and you trust the real buyers.

#### Test B: three pilot classes (centers, service test)

**What teachers see:** one class, a free two-week trial through the invite link (the 10-minute link and QR), with counts reported back to the teacher. No contract, no price in the pilot. Ask each teacher for a yes or no on paying for next term at the end.

| | Level |
|---|---|
| **Success** | 3 pilot classes recruited by L; in each, at least **60% of joined students write a second essay** within 14 days; **at least 2 of 3** teachers say they would pay or recommend it. |
| **Failure** | Fewer than 2 classes recruited by L-3, or under 30% second essays. The center channel is not ready; do not build more for centers yet. |

Why: the panel's center-led group (4 buyers, 0 bought) said a teacher's word flips them, which is exactly what this tests.

### 2. The countdown (12 October to 26 October)

Owner **You** means you; **Teacher/volunteer** means someone you ask; **Second person** means the person you must name under `founder/ops.md` risk 1 (not yet named).

#### Week 1: Mon 12 to Sun 18 October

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

#### Week 2: Mon 19 to Sun 25 October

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

#### The critical path

These slip the launch date if they slip:

1. **Teachers' marks on the 30 essays** (due Fri 16) to the comparison (Sun 18). The proof post and the Version C positioning depend on it.
2. **The terms decision** (Thu 15). Hook 5 and the founding pass wording depend on it, and any refund promise needs the CFO's numbers.
3. **Three pilot classes** (by Tue 20). Test B has no result without them.

Everything else is flexible by a few days.

### 3. Launch day: Monday 26 October (Tashkent time, UTC+5)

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

### 4. The first 30 days (26 October to 25 November)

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

### Open before L

- Terms decision and wording (Thu 15).
- The comparison result, whatever it is (Sun 18).
- `/founder-offer` and `/founder-cfo` outputs.
- A named second person.

Next: `/founder-plan` compiles everything into the business plan.

## Not done yet

- The offer: run /founder-offer

_The panel is simulated buyers and the numbers are projections from your inputs. Confirm demand with real customers and costs with real quotes before you spend. Not financial, legal or tax advice._
