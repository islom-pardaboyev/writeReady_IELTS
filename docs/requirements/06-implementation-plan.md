# WriteReady IELTS: Implementation Plan

Status: 2026-10-25. Plan for what is left, in order. Nothing here changes the live site until the owner approves each step that deploys or spends money.

Companion documents: [PRD](01-product-requirements.md), [TRD](02-technical-requirements.md), [App flow](03-app-flow.md), [Design brief](04-design-brief.md), [Schema](05-background-schema.md).

---

## 0. Ground rules

1. **No paid AI call without the owner's yes.** Use offline tests and seeded data for previews. Use `--dry` before any paid script.
2. **Deploy code first, then publish `firestore.rules`.** Publishing rules before the code locks out staff.
3. **Nothing is called done until it is checked** in light and dark mode and at 375px, and the offline tests for the change pass.
4. **Local runs use the live Firebase project.** Use test accounts only; never write a real student's data.
5. **One change per commit,** with a clear message. Commit only when the owner asks.
6. **Writing modes stay as they are** (Mock, Practice, Quick write, Relax).

## 1. Where things stand

| Area | State |
|------|-------|
| Core product (writing, report, Human Check, plans, samples, blog, Telegram, centre portal) | Live |
| Center invite link | Committed and in production (per the Vercel deploy of commit 94f0ee5); not tried with a real phone, email code or real center |
| Center portal insights (attention list, trends, alerts) | Committed and in production; checked only in dark mode with mock data |
| AI feedback loader | Committed and in production; checked with a fake stream |
| Scorer fixes for long essays | Committed and in production; not retested on live AI (no calibration run yet) |
| Pentest fixes (tester login off without `TESTER_PASSWORD`) | Committed; check that `TESTER_PASSWORD` is set in Vercel if the tester login is still needed |
| Design docs | DESIGN.md does not yet describe the invite panel, attention list or trend chart |

Status note (corrected 2026-10-25): the earlier "uncommitted" notes are out of date. The repository is clean on `main` at 94f0ee5, and that commit is the latest production deployment. Phase 1 below now covers only the checks still open.

## 2. Phases

### Phase 1: Confirm the release (first)

**Goal:** confirm the production deploy matches `main` and close the open release checks. The steps 1.1 to 1.6 below were written before the work was committed; treat them as checks to run, not work to do.

| # | Task | Done when | Check |
|---|------|-----------|-------|
| 1.1 | Read the full diff of the uncommitted work, one feature at a time (invite link; insights; loader; scorer; security) | Each feature has one commit or one reviewed set | `git status` clean after commits; owner agrees the list |
| 1.2 | Run `npm run lint` and `npm run build` | Both pass | Build log has no errors |
| 1.3 | Run the offline tests for every feature (list in TRD section 9) | All pass | Test output saved in the PR or notes |
| 1.4 | Check the invite flow, attention list and loader on a seeded preview: light, dark, phone; with no real AI call | Screenshots show the states; no layout breaks | Screenshots sent to owner |
| 1.5 | Add `TESTER_PASSWORD` in Vercel if the tester login is still needed | Login works on production or the decision to drop the account is recorded | Owner confirms |
| 1.6 | Deploy the code to Vercel | Deployment is green; the site loads | Smoke test: home, pricing, sign-in page, one public sample |
| 1.7 | Publish `firestore.rules` in the Firebase console | Rules published after step 1.6 | Staff sign in again without errors |
| 1.8 | Ask staff to sign in again once | Confirmed | Owner confirms |

**Owner decision needed before 1.6:** whether to ship the centre invite link to real centres now, or keep it behind the admin for a first trial.

### Phase 2: Measure the scorer (needs an owner yes)

**Goal:** know how far the scores are from examiner bands, and whether the Phase 1 fixes helped.

| # | Task | Done when | Check |
|---|------|-----------|-------|
| 2.1 | Pick the calibration set: Cambridge samples with published per-criterion bands, mixed Task 1 and 2 (size is the owner's call) | Set written in `scripts/test-essays.ts` format, with sources | Owner reviews the list |
| 2.2 | Run `scripts/compare-band-scores.ts --dry` to show cost (last estimate: about 18 calls, about $1) | Cost shown from the dry run | Owner says yes |
| 2.3 | Run the real comparison (paid, after the yes) | Results saved | Per-criterion error table |
| 2.4 | Decide: accept the spread, or change the prompt ladders | A written decision, with the numbers | Owner decides |
| 2.5 | If a change is made, repeat 2.3 on the same set | Gap is smaller, and the same-essay rule still holds | Test-prompt-cache and lexical scaling tests pass |

**Exit:** average gap within ±0.5 on the set, or an agreed, written limit.

### Phase 3: Close the security gaps (owner decisions first)

| # | Task | Priority | Notes |
|---|------|----------|-------|
| 3.1 | Hash centre and teacher passwords; add a reset flow; remove plaintext from the admin view | High | Migration per schema section 6; test sign-in for each role |
| 3.2 | Rate-limit anonymous `/api/chat` and `/api/email-code` per IP and per address, with refusal when the counter fails | High | Add cases to `scripts/test-security-fixes.ts` |
| 3.3 | Enforce the CSP after browsing every page signed in and out | Medium | Rename `Content-Security-Policy-Report-Only`, then watch for reports |
| 3.4 | Clean up centre deletion (detach students, end invites) | Medium | Admin action; test with fake Firestore |

Each item: its own commit, its own offline test, and a note in `README.md` security notes.

### Phase 4: Finish the centre portal

| # | Task | Done when |
|---|------|-----------|
| 4.1 | Add the invite panel to the admin's centre screen (`CentersSection`) | Admin can see and terminate a centre's live link |
| 4.2 | Check the attention list and trends in light mode and at phone width | Screenshots reviewed; no overflow |
| 4.3 | Owner tests with one real centre and one real phone | Notes of what broke; fixes made |
| 4.4 | Tune the thresholds (7 days, 3-day grace, 0.5 band, 30 and 7 days, 3 seats) from the real use | Constants changed in `src/lib/centerInsights.ts`; tests updated |

### Phase 5: Update the docs

| # | Task | Done when |
|---|------|-----------|
| 5.1 | Update `DESIGN.md` for the invite panel, attention list, trend chart and the Relax work | Owner approves the wording |
| 5.2 | Update `README.md` for the centre invite link flow and the new routes | Routes table matches `src/` |
| 5.3 | Delete the `.impeccable/mocks/` files for the invite and other finished rounds, as the owner asked; keep `questions/` and `surfaces/` | Folder matches the owner's list |

### Phase 6: Measurement (after launch and consent)

| # | Task | Done when |
|---|------|-----------|
| 6.1 | Write the consent text and the analytics plan | Owner approves the text |
| 6.2 | Turn analytics on only after consent (`src/lib/consent.ts`) | Cookie notice matches what is collected |
| 6.3 | Measure report completion, tab opens and renewals (PRD G2, G4) | A monthly summary the owner can read |
| 6.4 | Update the AI cost per report (`AI_COST_PER_REPORT_UZS`) from real usage | Centre prices re-checked against cost |

### Phase 7: Later (not scheduled)

- Let code turn the model's evidence counts into bands (an idea, not a plan; needs a calibration result first).
- Payment gateway (replace card transfer). Needs a business decision.
- Teacher capacity and queue limits for Human Check.

## 3. Milestones

| Milestone | Includes | Gate |
|-----------|----------|------|
| M1: Built work released | Phase 1 | Owner approves the release |
| M2: Scorer measured | Phase 2 | Owner's yes on the paid run; written decision |
| M3: Security gaps closed | Phase 3, items 3.1 to 3.4 | Tests pass; owner signs off the risk |
| M4: Centres live | Phase 4 | One real centre has used the link and given feedback |
| M5: Docs current | Phase 5 | DESIGN.md and README match the live site |
| M6: Measured | Phase 6 | Consent in place |

## 4. Testing checklist (every release)

- [ ] `npm run lint`
- [ ] `npm run build`
- [ ] Offline tests for each changed area (list in `README.md`)
- [ ] Preview with seeded data: sign-in, dashboard, report (fake stream), pricing, centre portal, join page
- [ ] Light and dark mode; 375px wide; no horizontal scroll
- [ ] Practice and Spelling checks not pressed (they cost money)
- [ ] Report copy checked against the honesty rules in the design brief
- [ ] After deploy: rules published; staff asked to sign in again; one public sample loads

## 5. Risks to the plan

| Risk | Effect | Response |
|------|--------|----------|
| The uncommitted work conflicts with deploys | Delay | Phase 1 first; one feature at a time |
| Paid calibration run is not approved | Scores stay unmeasured | Ship with the stated limit (6.5 to 7.0 on the Cambridge sample) and say so |
| Real centres find the link hard to use | Low adoption | Phase 4.3 test before wider launch |
| Plaintext passwords exposed before 3.1 is done | Account takeover | Give centres and teachers a password reset as soon as 3.1 is in place; rotate the existing ones |
| No Java on the development machine | Firestore emulator tests do not run | Run them on a machine with Java 21 before any rules change |

## 6. Owner decisions needed

1. Ship the centre link to all centres, or trial with a few?
2. Approve the calibration run (about 18 AI calls, about $1)?
3. Who resets centre and teacher passwords once hashing is in?
4. Keep or remove the shared tester account?
5. Keep the 10-minute invite and 15-minute join window?
6. When to switch the CSP from report-only to enforced?
