# Free full reports and bot PDF: implementation plan

**Spec:** ../specs/2026-12-05-free-full-reports-bot-pdf-design.md

**Constraints:** no test files in the repo (throwaway scripts in the scratchpad);
api/ code must also pass with strictNullChecks off; no commits; no paid AI calls.

## 1. PDF on the server
- `src/lib/feedbackPdfDoc.ts`: the whole drawing code, no browser APIs.
  `buildFeedbackPdf(options, assets: PdfAssets): Promise<jsPDF>`.
- `src/lib/feedbackPdf.ts`: browser wrapper; `downloadFeedbackPdf` unchanged.
- Imports along that chain are relative with `.js`, so Node can load them.
- `api/_lib/reportPdfServer.ts`: `renderReportPdf(...) : Promise<Buffer>`
  (fonts and logo from public/, chart through sharp). vercel.json includeFiles.
- Check: build a PDF in Node from `sampleReport.ts` data and look at the pages.

## 2. Free = full report, every 30 days
- `api/_lib/freeReport.ts` (no imports, shared with the site): `FREE_EVERY_DAYS`,
  `nextFreeReportAt(freeUsage): number` (0 = ready). Stored as
  `users/{uid}.freeUsage.at`, a field clients already cannot write.
- `api/_lib/credits.ts`: `consumeCredit` and `refundCredit` moved out of the
  routes so the bot spends exactly like the site. Free refunds restore `at`.
- pre-check: free token, not limited; 100/day cap. feedback.ts: always full.
- Free PDF history 1 (reportArchive.ts, plans.ts).
- Practice "Check with AI" locked in the UI for free reports.

## 3. Bot
- studentBot.ts: task choice, photo step, allowance from credits.ts, invites
  capped at 1 a month, full marking, PDF with caption, saved to the account.
- telegram.ts: full marking inside the webhook (no new dependency). Telegram
  redeliveries of the same update are ignored (claim).
- botLink / TelegramLinkPage: a linked report opens as full, Task 1 included.

## 4. Wording
Pricing, landing, FAQ, dashboard, account, sidebar, assistant prompt, Terms,
llms.txt, no-JS page text, bot messages, Mini App, admin cost figures.

## 5. Verify
`tsc -b`, `tsc -p tsconfig.api.json`, non-strict api check, lint, build,
scratchpad runs of allowance and bot flow with fake Firestore/Telegram/AI,
browser look in light and dark.

## Review focus
- A student loses a report when marking, PDF or sending fails.
- Two taps on "Check" spend two reports.
- A photo arrives as a file, or without a caption, or is not a chart.
- The Vercel function cannot load the shared PDF code or its fonts.
- A center or lifetime student in the bot is charged wrongly.
