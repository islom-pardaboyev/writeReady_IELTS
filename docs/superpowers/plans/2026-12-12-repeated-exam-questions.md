# Repeated exam questions — plan

**Spec:** `docs/superpowers/specs/2026-12-12-repeated-exam-questions-design.md`

**Constraints:** no test files in the repo (checks live in the scratchpad), no
writes to live Firestore, no real Telegram or AI calls, no commit unless asked.

1. **Rules** (`api/_lib/questionPoolRules.ts`, `src/lib/questionPool.ts`,
   `src/lib/promptCache.ts`): `appearedAt` on `PoolItem`, counted by `freshTime`;
   `returnedAfter(q, writtenAt, now)` for the 30-day rule.
2. **Student note** (`RepeatedNote`, Mock, Practice, Quick).
3. **Bot** (`api/_lib/questionInbox/inbox.ts`): a bank match keeps its `bankId`,
   always gets a preview, and a publish tap records `appearedAt` (exam date),
   unarchives, and applies the active limit. A Task 1 repeat reuses the bank chart.
4. **Admin** (`promptPool.ts`, `PromptsSection.tsx`): confirm, then record today.

Review focus: archived repeat with an old date under an active limit; previews
made before this change (no `bankId`); bank question deleted between preview and
tap; reports site failing and the tap being retried; Task 1 bank chart that is a PDF.
