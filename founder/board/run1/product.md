# Product lens

Score: 4/10 | Vote: FUND IF

## What is strong

- The core is one clear thing: an AI report that gives IELTS band scores per criterion, sentence corrections and vocabulary with Uzbek meanings. The Uzbek explanation is a real difference from the sources I was given (Rustam.ai, Axiom, free tools).
- The free level test (`/level-test`, no sign-up, searchable) and the public sample answers are a distribution asset that does not need a sales team. They also cost little to run.
- The consented sample library is a data asset that grows with use, not just with spend.
- Scoring rules are enforced in code (band rounding, one-use report tokens, automatic refunds), so the student's money is protected even when the AI misbehaves.
- Staff panels are scoped by role, and the center portal limits what a center can see. Those are good seams to have early.

## What would kill it (the top 3, most dangerous first)

1. **The core promise is unproven.** The product sells a band score. Nobody has yet compared the AI band with examiners or teachers; the 30-essay comparison is listed as not done. If the band is off by half a band in a way students notice, paying students will leave and will not refer others. Everything else depends on this number.
2. **The first paid experience has a seam that waits a day.** A student pays by card transfer, sends a receipt to Telegram, and the owner confirms by hand within 24 hours. The student who has just decided to pay sits in limbo, and each receipt needs a human. This is where conversion is lost, and it is the moment the product's own principle ("never make money-related actions easy to trigger by accident") is hardest to keep.
3. **Scope is far larger than the one thing.** The inventory lists a writing product, a center portal with invite links and seat pricing, a teacher portal with earnings, a Telegram student bot with a daily word, a blog, a level test, a PWA, sample approvals and a score test. That is roughly six products for one developer, one real user and no paying students. Each seam (for example, the live database shared with local development and no staging) is a place where quality can slip unnoticed. The Product lens asks what to cut; the current build cuts nothing.

## The questions I would ask the founder

- In one sentence, what does a student get from WriteReady that they cannot get from Rustam.ai or a free checker? Say it without the word "and".
- Walk me through the first five minutes of a new student: from the landing page to the first band score. How many steps, and how long does it take?
- How accurate is the band today on your own reference essays, and what gap would make you stop charging? (Nobody has this number yet. No skill answers it; it needs the 30-essay comparison.)
- What share of paying students come back after their first paid month? Who measures it?
- How long does a receipt wait today, on average and at worst? Who handles it when you are away?
- Why build centers and teachers before a single student has paid? What did the one real user say they needed?
- What would you stop doing this month if you had to keep only three features?
- Who maintains this when you are ill for two weeks?

## Open numbers nobody has (and which skill answers them)

- Real AI cost per report. The code estimate (about 1,500 so'm) is not a measured bill. This drives every margin in the plan. Answer: `/founder-cfo`.
- Free-to-paid conversion and retention. Answer: `/founder-consumer` (buyer panel, simulated only) and then a real test; `/founder-launch` for the real test.
- Size of the reachable market (IELTS Writing takers in Uzbekistan, and how many would pay). Answer: `/founder-competitors` for public sources; `/founder-consumer` for the panel.
- Willingness to pay against Rustam.ai and Axiom. Answer: `/founder-pricing`.
- Cost to acquire a first 100 students. Answer: `/founder-marketing`.
- Accuracy of the band against examiners. No skill answers this. It needs the 30-essay study.
- Time to confirm a payment, and who does it. Answer: `/founder-ops`.

## If FUND IF: the conditions

1. **Write the one-sentence pitch** and make the writing loop (write, get a band, fix sentences) the first thing a student sees. Park the center portal, the teacher portal, the Telegram bot's extras, the blog and the score test behind a clear "later" list, and tell the founder which to park first.
2. **Measure the band before scaling.** Run the 30-essay comparison with a threshold agreed in advance. Do not spend on advertising until the band result is known.
3. **Measure one real month of AI cost** per report and per plan, and send it to `/founder-cfo`. Do not present margins that use the estimate as if it were measured.
4. **Shorten the first payment.** Track receipt-to-activation time for 30 days. Either bring it to a same-day target or show the student a clear status message while they wait. Automation is already on the next-steps list; it should move up.
5. **Get a staging place** before the next large feature, so that local work stops touching paying students' data.
6. **Track 10 paying students for 30 days** (retention and repeat reports) before any center sale. Centers should follow proof from students, not come before it.
