# Free full reports, and PDF essay checks in the Telegram bot

Approved in chat on 2026-12-05.

## Intent
Free users get the same feedback as paid users: same model, same prompt, same
report. The bot checks Task 1 and Task 2 and answers with the report PDF.

## Rules
- Free (site or bot): 1 full report, the next 30 days after it. A connected
  account has one allowance for both. A Telegram account without a site account
  has its own.
- Invites: at most 1 extra report a month.
- Paid user in the bot: spends a plan report, then bonus reports.
- Free reports have no practice checking ("Check with AI"). Paid, bonus and
  pack reports keep it. The latest free PDF stays downloadable.
- Old score-only reports can be upgraded with a free report, same bands.
- Everyone has a fresh free report at launch.
- Site-wide limit: 100 free reports a day.
- A failed report, PDF or send uses nothing up.

## Bot flow
Check my essay → Task 1 or Task 2. Task 1: chart photo, question (a photo
caption counts), answer. Task 2: question, answer. "Working on it, a few
minutes." Then one message: the PDF, captioned with the overall band and the
four criterion bands.

## Approaches
- A (picked): the server builds the PDF with the website's own PDF code.
- B: a second PDF for the bot. Rejected: the designs would drift apart.
- C: a link, PDF made on the phone. Rejected: no PDF arrives in the chat.

## Not doing
No commit or deploy unless asked. No real AI or real Telegram runs without
asking. Essay checks stay paused until switched on in Admin → Telegram bot.
