# WriteReady IELTS: Implementation Plan

Written 2026-10-25. What is left, in order. Nothing here changes the live site until the owner approves each step that deploys or spends money.

---

## Ground rules

1. **No paid AI call without the owner's yes.** Use offline tests and seeded data for previews. Use `--dry` before any paid script.
2. **Deploy code first, then publish `firestore.rules`.** Publishing rules before the code locks out staff.
3. **Nothing is called done until it is checked** in light and dark mode and at 375px, and the offline tests for the change pass.
4. **Local runs use the live Firebase project.** Use test accounts only; never write a real student's data.
5. **One change per commit,** with a clear message. Commit only when the owner asks.
6. **Writing modes stay as they are** (Mock, Practice, Quick write, Relax).

## Phase 1: Close the release checks

The center invite link, center portal insights, the AI feedback loader, the long-essay scorer fixes and the pentest fixes are committed and deployed. Still open:

| # | Check | Done when |
|---|-------|-----------|
| 1.1 | Invite flow, attention list and loader on a seeded preview: light mode and phone width (only dark mode was checked) | Screenshots show no layout breaks |
| 1.2 | `TESTER_PASSWORD` in Vercel, if the tester login is still needed | Login works on production, or the account is dropped |
| 1.3 | `firestore.rules` in the Firebase console matches the repo | Staff sign in without errors |

## Phase 2: Measure the scorer (needs an owner yes)

**Goal:** know how far the scores are from examiner bands, and whether the long-essay fixes helped.

| # | Task | Done when |
|---|------|-----------|
| 2.1 | Pick the calibration set: Cambridge samples with published per-criterion bands, mixed Task 1 and 2 | Set written in `scripts/test-essays.ts` format, with sources; owner reviews it |
| 2.2 | Run `scripts/compare-band-scores.ts --dry` to show the cost (last estimate: about 18 calls, about $1) | Owner says yes |
| 2.3 | Run the real comparison | Per-criterion error table saved |
| 2.4 | Accept the spread, or change the prompt ladders | A written decision, with the numbers |
| 2.5 | If the prompt changed, repeat 2.3 on the same set | Gap is smaller; prompt-cache and lexical-scaling tests pass |

**Exit:** average gap within ±0.5 on the set, or an agreed, written limit.

## Phase 3: Close the security gaps (from the 2026-10-14 pentest)

| # | Task | Priority | Notes |
|---|------|----------|-------|
| 3.1 | Hash center and teacher passwords (stored in plaintext and shown in the admin panel); add a reset flow | High | Migration in schema section 6; test sign-in for each role; then rotate the old passwords |
| 3.2 | Rate-limit anonymous `/api/chat` and `/api/email-code` per IP and per address (today they can be run up from many IPs) | High | Add cases to `scripts/test-security-fixes.ts` |
| 3.3 | Enforce the CSP (now Report-Only) after browsing every page signed in and out | Medium | Rename the header in `vercel.json`, then watch for reports |
| 3.4 | Clean up center deletion: deleted centers still leave students attached | Medium | Detach students, end invites; test with the fake Firestore |

Each item: its own commit, its own offline test, and a line in the README security notes.

## Phase 4: Finish the center portal

| # | Task | Done when |
|---|------|-----------|
| 4.1 | Add the invite panel to the admin's center screen (`CentersSection`) | Admin can see and terminate a center's live link |
| 4.2 | Owner tests with one real center and one real phone | Notes of what broke; fixes made |
| 4.3 | Tune the attention thresholds (7 days, 3-day grace, 0.5 band, 30 and 7 days, 3 seats) from real use | Constants changed in `src/lib/centerInsights.ts`; tests updated |

## Phase 5: Docs and cleanup

| # | Task | Done when |
|---|------|-----------|
| 5.1 | Describe the invite panel, attention list and trend chart in `DESIGN.md` | Owner approves the wording |
| 5.2 | Delete finished rounds in `.impeccable/mocks/`, as the owner asked; keep `questions/` and `surfaces/` | Folder matches the owner's list |

## Phase 6: Measurement (after consent)

| # | Task | Done when |
|---|------|-----------|
| 6.1 | Write the consent text and the analytics plan | Owner approves the text |
| 6.2 | Turn analytics on only after consent (`src/lib/consent.ts`) | Cookie notice matches what is collected |
| 6.3 | Measure report completion, tab opens and renewals (PRD G2, G4) | A monthly summary the owner can read |
| 6.4 | Update `AI_COST_PER_REPORT_UZS` from real usage | Center prices re-checked against cost |

## Later (not scheduled)

- Let code turn the model's evidence counts into bands (needs a calibration result first).
- Payment gateway to replace card transfer (a business decision).
- Teacher capacity and queue limits for Human Check.

## Release checklist

- [ ] `npm run lint` and `npm run build`
- [ ] `npx tsc -p tsconfig.api.json --noEmit`
- [ ] Offline tests for each changed area
- [ ] Preview with seeded data: sign-in, dashboard, report (fake stream), pricing, center portal, join page
- [ ] Light and dark mode; 375px wide; no horizontal scroll
- [ ] Practice and Spelling checks not pressed (they cost money)
- [ ] Copy checked against the honesty rules in the design brief
- [ ] Deploy code, then publish `firestore.rules`; staff sign in again; one public sample loads; one fresh report checked

## Owner decisions needed

1. Ship the center invite link to all centers, or trial with a few?
2. Approve the calibration run (about 18 AI calls, about $1)?
3. Are the plan and seat-block prices still right?
4. Keep the 10-minute invite and 15-minute join windows?
5. Which attention-list thresholds should change after real centers use it?
6. Who resets center and teacher passwords once hashing is in?
7. Keep or remove the shared tester account?
8. When to switch the CSP from Report-Only to enforced?
9. When should analytics start, and what consent text is needed?
10. Should Lifetime have a published price?
