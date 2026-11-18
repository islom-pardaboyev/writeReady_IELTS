# WriteReady IELTS: Design Brief

Written 2026-10-25. This brief says what the design must do and why. Colour tokens, type scale, layout, radii, shadows and component specs live in `DESIGN.md` (values in `src/index.css`); if the two disagree, `DESIGN.md` wins and this brief is updated.

---

## 1. Design goal

WriteReady should look like a professional education platform that is also specific to IELTS writing. A student should see their work and the feedback on it at once. The design should feel calm and trustworthy, not like a game.

## 2. Creative direction: "Colour Cards"

Every page is a clean white (or near-black) ground. The product itself, a band score, a marked sentence, a better word, sits in a white card on a field of flat colour: indigo, amber, mint or lilac. The AI feedback report uses the **band card** layout.

A new design option must beat the current live page on polish, not only differ from it.

## 3. Audiences

| Audience | Treatment |
|----------|-----------|
| **Students** | Fuller expression: colour cards on home, the indigo band card on the dashboard and report, four plan cards on pricing. |
| **Staff** (owner, centers, teachers) | Same materials tuned for operating: grouped sidebar, searchable list with the selected record beside it, flat hairline panels. |
| **The four writing modes** (Mock, Practice, Quick write, Relax) | **Outside this system.** They keep their own screens (Inter, their own blue and violet, no colour fields). The owner ruled on 2026-10-10 that they are not restyled. |

## 4. Brand and voice

- **Name:** WriteReady IELTS (short: WriteReady). Domain: writeready.uz.
- **Languages:** Uzbek first for explanations; English for IELTS terms and the interface where Uzbek is not yet written. Both must read naturally.
- **Tone:** direct, specific, encouraging without flattery. Say what is wrong and show the fix.
- **Honesty rules in copy:**
  - Never say the essay was written by AI, and never imply a detector.
  - Never promise a band. Say "estimated band".
  - Never say a student can leave a loading page, or give a time left, unless the code guarantees it.
  - Never state a guarantee the owner has not given.

## 5. Binding rules

Defined in `DESIGN.md` (Named Rules): **One Ink** (solid indigo only for the primary action, the selection and focus), **State-Only** (emerald, amber and red only for state), **One Field** (a card sits on at most one colour field), **Meaning Stays** (a student's accent colour never changes what a band or criterion colour means). Every number is set in IBM Plex Mono.

## 6. Accessibility

- Text contrast: 4.5:1 minimum; accent inks keep at least 5.4:1.
- Focus: a visible Ink Blue ring on every interactive element.
- Touch targets: 40px minimum; 44px for primary actions on phones where possible.
- Every state is shown with an icon or a word, not colour alone.
- Dark mode is a full theme from the same tokens, not an inversion.

## 7. Acceptance checks for any screen

Before a screen is called finished:

1. Compare with the live page for the same screen; the new one must be better on polish.
2. Check light mode and dark mode.
3. Check at 375px wide with no horizontal scroll.
4. Check the binding rules in section 5.
5. Check that the four writing modes did not change.
6. Check copy against the honesty rules in section 4.
7. Use a fake or seeded state, never a real AI call, for previews.

## 8. Open design questions

1. Staff dark mode: the sidebar and the slate mist colour need a final pass after the center portal changes.
2. The invite panel and attention list have not been checked in light mode or on a phone.
3. `DESIGN.md` does not yet describe the invite panel, the attention list or the trend chart. Add them once the owner has approved them.
