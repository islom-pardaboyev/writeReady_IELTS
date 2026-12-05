# Ask AI assistant: smaller limits, topic rules, fuller knowledge (2026-12-05)

## Why
The assistant (api/chat.ts, src/components/ui/ChatBot.tsx) runs on the site's
Anthropic key. The owner wants it cheap and on-topic, and it was missing many
of the site's features, so it guessed or said it did not know.

## Decided with the owner
- Visitors (not signed in) get the assistant back: **4 messages a day** per IP.
  Signed-in students: **15 a day** per account.
- The panel shows how many are left as a small bar ("9 of 15 left today").
- One message is at most **70 words**; the input shows a word counter and will
  not send past it. The server refuses longer ones too.
- Replies are capped at about 400 output tokens (was 1500): the main cost.
- Topics: IELTS Writing and this site only. Refused in one polite line:
  grading a whole essay (point to Get AI feedback), other subjects, other
  IELTS skills as tutoring, which AI or model is better, adult content, image
  generation, writing essays for them. Checking one sentence or a short
  paragraph (within 70 words) stays allowed.
- The system prompt gains the missing features: Telegram bot, Mini App,
  level test, sample answers, sample report, recent exam questions, promo
  codes, results page, blog, exam screen tools, Relax photo OCR, question
  order, what the site does not cover, account changes, phone use, report
  time and rounding, the chat's own limits. Every fact is checked in code.

## Approaches considered
1. Limits in the existing Firestore counters, remaining count returned with
   each reply plus a cheap usage read when the panel opens (picked: reuses
   chat_limits, no new storage, no AI call to read the count).
2. Count in the browser only: easy to reset, not a limit. Rejected.
3. Rejecting off-topic with a separate cheap classifier call: doubles calls.
   Rejected; the system prompt handles it in the same call.

## Calls I made (owner can correct)
- Site-wide ceilings stay: visitors 200 messages a day in total, all
  messages 2000 a day in total.
- The usage read is `GET /api/chat`, which counts nothing.
- The visitor limit is per hashed IP, as before; a learning centre behind one
  IP shares 4, which is fine because its students sign in.
