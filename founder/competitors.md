# Competitors: WriteReady IELTS

Researched 2026-10-12 from public pages only. Scope: worldwide, with extra weight on Uzbekistan. Data: `founder/competitors.csv`.

**How solid this is.** Prices come from vendor pages read today unless marked. Several pages could not be read (BandCheck returned 403, IELTS Buddy refused the connection, IELTSWritingPro's own site was not reached, so its prices are from third-party listings). Customer reviews are very thin: only Writing9 has a usable Trustpilot page (9 reviews). Nothing here is a measured market size. Conversion at 12,500 UZS per US dollar is the rate used in your own code (`src/lib/centerPricing.ts`).

## 1. The table (most direct first)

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

## 2. Price range (AI checkers, one month of paid use)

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

## 3. Positioning map (text)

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

## 4. Complaints, ranked

Customer evidence is thin. Only Writing9 had reviews I could read, and no theme has three or more reviews.

| Theme | Where | Evidence | Strength |
|---|---|---|---|
| Billing surprises and refunds refused | Writing9 | "They won't sent you any email with the invoice or anything to your email regarding the monthly charges." ([Trustpilot, Mar 2026](https://ca.trustpilot.com/review/writing9.com)); "they do not accept a refund." (May 2024); "It's a total scam!" (Jul 2026) | thin (3 reviews) |
| Essay deleted after not subscribing | Writing9 | "they deleted my essay after I didnt purchased their sub" (May 2026) | thin (1) |
| AI band differs from the examiner | Academic studies, not customers | A 2025 study found ChatGPT-3.5 "typically assigning lower scores compared to official raters"; a GPT-4 study found substantial reliability but "individual discrepancies and outliers" ([CiteDrive](https://www.citedrive.com/en/discovery/chatgpt-35-as-an-automatic-scoring-system-and-feedback-provider-in-ielts-exams)) | studies, small samples |
| Accuracy claims nobody can check | Vendor pages | ielts.international: "within band 0.5 of human examiners in most cases"; Axiom: "more precisely than GPT-4", "trained on 2,000 checked essays"; none show a test | claims only |
| Positive | Writing9 | "I can only recommend it." (Feb 2025); "this app very important for me becouse my english skill very bad." (Jan 2026) | thin |

Not found: any review of Rustam.ai, Axiom, LexiBot, IELTSWritingPro or Cathoven, and no Reddit threads. Run `/founder-consumer` to put real objections in front of simulated buyers, and ask your own users directly.

## 5. The gap

Plainly: **no gap is proven yet.** The Uzbek market is not empty. At least two Uzbek-oriented AI checkers (Rustam.ai, Axiom) already sell in so'm, one with a Uzbek interface and free daily use, and two global tools undercut your price per month. What the evidence does support:

1. **Nobody shows proof of accuracy.** Every vendor claims a score is "accurate"; none publishes a comparison with examiner marks. Neither do you yet. The first one to publish one owns the trust position. This is an open lane, but it has to be filled with your own data.
2. **Uzbek-language feedback is thinly claimed.** Rustam.ai lists an Uzbek interface and auto-detects the user's language, but I could not confirm that its corrections and vocabulary meanings come in Uzbek. Your report's Uzbek meanings are the same idea; they are not unique, and not yet shown to be better.
3. **AI plus a real teacher in one place, for Uzbekistan.** The human-marker services found are English-language, priced in dollars and take about two days. I did not find an Uzbek service that combines instant AI feedback with a paid teacher review. Whether students want that at your price is unknown (`/founder-consumer`, `/founder-pricing`).
4. **Learning centers.** Axiom sells "Teacher" plans and LexiBot sells "Instructor" and "Class" plans (up to 15 students), so the center and teacher channel is not empty. I found no one offering an invite link with seats and contract terms for centers, but I did not look inside their products.

## 6. The threat

- **Fastest to copy: Rustam.ai.** It already has the channel (Telegram, which Uzbek students use), the languages, the so'm pricing, a generous free tier and a speaking and mock-test layer you do not have. It can add a human teacher or a center plan faster than you can build a Telegram presence.
- **Cheapest: LexiBot** at $2.00 a month and **free tools** (ielts.international, EEC bot) set a floor that makes 19,000 UZS for 5 reports hard to defend on price alone.
- **Closest on the center channel: Axiom** with its UZS teacher plans.
- **The substitute: a general chatbot.** A student can paste an essay into one for free. Whether your report is better than that is still unproven.

## Open questions and which skill answers them

| Question | Skill |
|---|---|
| What buyers say about price, free limits and why they would pick or skip you | /founder-consumer, then /founder-pricing |
| Whether centers would pay and what they use now | /founder-consumer; ask centers directly |
| Your Human Check price against IELTS Advantage's $29.95 | /founder-pricing, /founder-cfo |
| Rustam.ai's and Axiom's real usage, quality and customer reviews | Try both with 10 of your own essays; read their Telegram channels |
| Prices at Tashkent centers | Call or message three centers |
