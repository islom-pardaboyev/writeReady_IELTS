# Support the project: how it works (2026-12-05)

The owner's decisions:
- The admin confirms each gift before it shows.
- USD amounts are shown, but the transfer is in UZS.
- The wall shows name, message and time, with no amounts.

The page follows his design (the "Keep WriteReady free for every student" screen).

## What the visitor does

1. **Choose an amount.**
   - UZS presets: 25 000, 50 000, 100 000, 250 000, 500 000, or "Other amount".
   - The USD switch shows $2, $5, $10, $20, $50, each with "≈ 63 500 UZS" next to it.
   - The card is Uzcard, so the transfer is always in UZS. The rate is set by the admin in Settings.
   - Limits: from 5 000 UZS up to 50 000 000 UZS.
2. **Transfer to the card.**
   - The same card as /pricing (9860 1666 5596 7700, I. Pardaboyev), with a Copy button.
   - "Send exactly 50 000 UZS".
   - A line: "Pay from Payme, Click or any Uzcard, Humo, Visa or Mastercard app."
3. **Tell us it was you.**
   - Name and email are required. Message is optional, up to 200 characters.
   - If the visitor is signed in, name and email are filled in for them.
   - Under the form: "On the wall you'll appear as Kamron I." (first name and the first letter of the surname).
4. **"I've sent 50 000 UZS".**
   - The button is disabled until there is a name and a valid email.
   - After sending, the card turns into: "Thank you! We'll check the transfer and add you to the wall, usually within a day."

## What happens behind it

- **`POST /api/support`** (a route inside `api/combined.ts`, so no new Vercel function):
  - Checks the amount, name, email and message.
  - A hidden honeypot field stops bots, plus at most 5 sends per hour from one address.
  - Saves `supporters/{id}`: `status: 'pending'`, `amountUZS`, `currency` + `shownAmount` (when USD was picked), `name`, `email`, `message`, `createdAt`, `uid` (if signed in).
  - Firestore rules allow no direct access from the browser.
- **The bot tells the admins** (`TELEGRAM_ADMIN_IDS`): "💛 50 000 UZS from Kamron Istamov (email), message: …". It has three buttons:
  - **Confirm**: the money arrived; the gift goes on the wall.
  - **Confirm, hide message**: goes on the wall as "Supported quietly".
  - **Reject**: the money never came.
- **On confirm:**
  - `status: 'confirmed'` and `confirmedAt` are saved.
  - A short thank-you email goes out through Resend (the welcome email's sender).
  - The action is written to `admin_log`.
- **`GET /api/support-wall`** (cached for 60 s):
  - Returns the number of confirmed supporters.
  - Returns the newest 20 confirmed ones as `{ shownName: "Kamron I.", message | null, confirmedAt }`.
  - Never returns an amount or an email.

## Admin panel

- **A new section, Admin → Supporters:**
  - Tabs for pending, confirmed and rejected.
  - The same three actions as in the bot.
  - Remove from wall takes a confirmed gift off the wall, for example on the giver's request; Revenue still counts it. Delete removes the gift and its Revenue and Activity log entry, for a test or a mistake.
- **Revenue page:** a separate "Donations" line, not mixed into plan revenue.
- **Settings:** the USD → UZS rate.

## Honest-page rules

- The wall shows only real, confirmed people.
- The count ("214 supporters") is the real number.
- Until there is a first supporter, the wall reads: "Be the first name on the wall."
- The design's sample names (Dilnoza R., Jasur T. and others) are never shown.
- The email is used only for the thank-you note and is never shown.

## Order of work

1. The API, rules and bot buttons.
2. The page from the design.
3. The admin section, the Revenue line and the Settings rate.

At every step: no real payments or real Telegram sends in testing, only fake data.
