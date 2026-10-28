# WriteReady IELTS: Design Brief

Status: 2026-10-25. The source of truth for tokens and components is `DESIGN.md` (its front matter holds the tokens and the component table). This brief says what the design must do and why. If the two disagree, fix `DESIGN.md` and tell the owner.

Companion documents: [PRD](01-product-requirements.md), [TRD](02-technical-requirements.md), [App flow](03-app-flow.md), [Implementation plan](06-implementation-plan.md).

---

## 1. Design goal

WriteReady should look like a professional education platform that is also specific to IELTS writing. A student should see their work and the feedback on it at once. The design should feel calm and trustworthy, not like a game.

Owner's words (2026-10-10): "like the professional education platforms" with "a sense of IELTS writing".

## 2. Creative direction: "Colour Cards"

Every page is a clean white (or near-black) ground. The product itself, a band score, a marked sentence, a better word, sits in a white card on a field of flat colour: indigo, amber, mint or lilac.

Chosen on 2026-10-10 over a bolder blue direction (after two rounds of PNG mock-ups). A second round on 2026-10-11 chose the **band card** layout for the AI feedback report. Both choices are recorded in `DESIGN.md`.

The direction must beat the current site on polish, not only differ from it. New options are compared against the live page first.

## 3. Audiences and what changes between them

| Audience | Treatment |
|----------|-----------|
| **Students** | Fuller expression: home colour cards, dashboard indigo band card with mint, amber and lilac figures, pricing as four plan cards, the report page with band card and tabs. |
| **Staff** (owner, centers, teachers) | Same materials tuned for operating: a light grouped sidebar, a searchable record list with the selected record open beside it, number tiles on the same colour fields, flat hairline panels with 22px corners. |
| **The four writing modes** (Mock, Practice, Quick write, Relax) | **Outside this system.** Keep their own screens: Inter throughout, their own blue and violet, no display face, no colour fields. Nothing in this brief is a reason to restyle them. |

## 4. Brand and voice

- **Name:** WriteReady IELTS (short: WriteReady). Domain: writeready.uz.
- **Languages:** Uzbek first for explanations; English for IELTS terms and the interface where Uzbek is not yet written. Both must read naturally.
- **Tone:** direct, specific, encouraging without flattery. Say what is wrong and show the fix.
- **Honesty rules in copy:**
  - Never say the essay was written by AI, and never imply a detector.
  - Never promise a band. Say "estimated band".
  - Never say a student can leave a loading page, or give a time left, unless the code guarantees it.
  - Never say a guarantee the owner has not stated.

## 5. Colour

Token values live in `src/index.css` (`:root` for light, `.dark` for dark). The list below is the design intent.

| Role | Light | Dark | Use |
|------|-------|------|-----|
| Ink Blue (brand ink) | `#4f46e5` | `#818cf8` | The one voice: primary button, selection, focus, links. Solid indigo appears only for the primary action, the current selection and keyboard focus. |
| Ink Wash | `#eef2ff` | `#312e81` | Selection tint (active nav, selected row, active chip) |
| Paper | `#f8f9fa` | `#0f172a` | Page ground |
| Sheet White | `#ffffff` | `#1e293b` | Panels, inputs, dialogs |
| Slate Mist | `#f1f5f9` | `#273449` (staff dark) | Hover, skeletons, empty-state wells |
| Hairline | `#e2e8f0` | `#334155` | Every border |
| Ink Black | `#0f172a` | `#f1f5f9` | Headings, body text |
| Slate Gray | `#475569` | `#94a3b8` | Meta, hints, placeholders |
| Field Amber | `#ffdf8a` | `#4a390b` | Colour field |
| Field Mint | `#bdeedb` | `#103c2e` | Colour field |
| Field Lilac | `#dcd0ff` | `#30256a` | Colour field |
| Field Ink | `#14132b` | `#f5f5f5` | Text on fields |
| Emerald / Amber / Red | state tints (see DESIGN.md) | | State only: done, waiting, wrong or about to be destroyed |
| Upgrade Gold | `#f59e0b` | same | Student upsell and the band highlight only. Never on staff screens. |
| Accent inks | Ocean, Teal, Violet, Berry, Graphite | lighter variants | Student choice on My account. Staff always use indigo. |

**Rules (from DESIGN.md, binding):**

- **One Ink Rule:** solid indigo marks only the primary action, the selection and focus. Two solid indigo buttons side by side: one must be outline.
- **State-Only Rule:** emerald, amber and red speak only about state. Plan tiers use secondary, info, purple or outline badges.
- **One Field Rule:** a card sits on at most one field; a field never sits inside another. Only indigo takes white text.
- **Meaning Stays Rule:** a student's accent changes the ink, never a meaning. Band colours and criterion colours keep their plain names, so no accent can make band 6 look like band 7.

## 6. Typography

| Face | Use |
|------|-----|
| **Wix Madefor Display** (800) | Headings only: hero, section titles, card titles, staff page titles. Tight tracking. |
| **Inter** | Everything else: body, labels, buttons, table text, badges. The four writing modes use Inter throughout. |
| **IBM Plex Mono** (tabular) | Every number: band scores, counts, money, IDs, stat figures. |
| **Source Serif 4** | Optional answer typeface the student may choose. Loaded only when used. |
| **Arial** | Mock exam answer look only. |

Scale (summary; DESIGN.md has the full table):

- Hero display: fluid 38 to 68px, 800, −0.035em.
- Section: fluid 28 to 42px.
- Card title: 18 to 20px.
- Body: 14px, 20px line height. Long text capped at 65ch.
- Caption: 12px. Figures: Plex Mono 24px semibold (stat tiles), 18px in lists.

Answer text in the writing modes: 14, 16, 18 or 20px (16 default), line height 1.5, 1.7 or 2 (1.7 default).

## 7. Layout and grid

- **Student pages:** 1280px container on home and pricing (16px gutter on phones, 24px from 640px). Dashboard column 1160px: profile header, then a 5 and 7 split (band card left; figures and activity right), then mode cards and report cards in auto-fit grids (minimum 200px tracks, 16px gaps).
- **Staff shell:** 220px sidebar (64px icon rail when collapsed). Below 768px the sidebar becomes a 260px drawer with a 40% scrim and a sticky top bar.
- **List and detail (staff):** at 1024px and up, a 340px list with a right hairline, and a flexible detail pane. Detail content is a centred column capped at 820px. Below 1024px the detail replaces the list with a Back control that keeps the list's scroll position.
- **Breakpoints:** 640px (padding steps up), 768px (drawer), 1024px (side by side).
- **Phone:** 16px side gutter, no horizontal page scroll, controls at least 40px tall.

## 8. Shape, depth and motion

- **Radii by role:** 8px fields; 10px controls and rows; 14px small wells; 18px sheets and icon wells (inside colour fields); 22px cards and staff panels; 32px full-width colour blocks; pills for chips, badges, the switch, avatars and the main home and pricing buttons.
- **Nested Step Rule:** a shape inside a card steps down (18px sheet in a 22px card, 8px field in a 22px card).
- **Depth:** staff surfaces are flat (border or shadow, never both). Student cards: a 1px hairline with a small shadow; rise 2px with a medium shadow on hover. Large diffuse shadow only on the landing mock-up.
- **Motion:** short and purposeful. The report loader fills in as real progress arrives (`ReportLoader.tsx`); no fake progress. Reduced-motion users get no movement. No motion may hide the content.

## 9. Components (summary)

These exist; reuse before adding. Full specs are in DESIGN.md.

| Component | Notes |
|-----------|-------|
| Primary button | Ink Blue fill, 40px tall, 10px radius. Loading shows a spinner and disables the button. |
| Outline button | Sheet White with hairline; hover Slate Mist. The default for secondary actions. |
| Destructive button | Solid red, only as the confirm button inside a confirm dialog. Staff use the danger-outline button on screen. |
| Filter chip | 28px pill; selected drops the border and takes Ink Wash. |
| Badge | Pill, 12px semibold. Plan tiers: secondary, info, purple or outline. State: success, warning, danger. |
| Stat tile | Sheet White, 22px radius, Plex Mono figure. |
| Report card | Card with band, criterion chips and a "view" action. |
| Band card | Indigo field card with white text; the student's overall band in Plex Mono. |
| Segmented control | Sheet White track, Ink Wash selected. |
| Dialog | Sheet White, 18px radius, Float shadow. |
| Notice | Tinted fill with an icon and a word; never colour alone. |
| Invite link panel | Countdown, QR code, Telegram share, Terminate with confirm, list of who joined (new). |
| Attention list | Rows with state badges and a reason in words (new). |
| Trend chart | Band over time per criterion; colours from the Meaning Stays Rule; values in Plex Mono (new). |

## 10. Key screens

1. **Home (student):** centred headline, one promise line, two pill buttons, free-plan line, then four report cards across the container. The closing block is an indigo colour block.
2. **Dashboard:** profile header; the indigo band card with the latest band; three field figures (mint, amber, lilac) with activity; mode cards; report history.
3. **Report (`/feedback/:id`):** band card at the top; tabs; each tab a white card on the page ground; "Make it sound like you" shown only when there is something to show.
4. **Pricing:** four plan cards; Free in the tinted ground; Standard uses the indigo field header; headline 32 to 48px.
5. **Center portal:** overview with the attention list and trends, then the students list with a detail pane beside it, the invite panel, and seat and contract alerts.
6. **Join page (`/join/:token`):** centre name, what the centre will see (name, email, scores), one primary action.
7. **Teacher portal:** queue of reviews; essay open beside the list; writing record in a hairline panel; upload action.
8. **Admin:** stat strip, a 7 and 5 grid at 1024px, sections in the sidebar.

## 11. Accessibility

- Text contrast: 4.5:1 minimum; accent inks keep at least 5.4:1 against white (and against the dark card in dark mode).
- Focus: a 2px Ink Blue ring with a 2px offset, on every interactive element.
- Touch targets: 40px minimum for controls; 44px for primary actions on phones where possible.
- Every state is shown with an icon or a word, not colour alone.
- "Skip to content" link first in the staff shell.
- Dark mode is a full theme from the same tokens, not an inversion.

## 12. Acceptance checks for any screen

Before a screen is called finished:

1. Compare with the live page for the same screen; the new one must be better on polish.
2. Check light mode and dark mode.
3. Check at 375px wide (phone) with no horizontal scroll.
4. Check the one-ink, state-only and one-field rules.
5. Check that no number is in a proportional font.
6. Check that the four writing modes did not change.
7. Check copy against the honesty rules in section 4.
8. Use a fake or seeded state, never a real AI call, for previews.

## 13. Open design questions

1. Staff dark mode: the sidebar and the slate mist colour need a final pass after the centre portal changes.
2. The invite panel and attention list have not been checked in light mode or on a phone.
3. DESIGN.md does not yet describe the invite panel, the attention list or the trend chart. Add them once the owner has approved them.
4. The owner has asked for mock-up files in `.impeccable/` to be deleted when done with them; keep only `questions/` and `surfaces/`.
