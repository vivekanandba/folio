# Tasks 017 — What 016 left open

**Plan:** ./plan.md

## PR 1 — the floor

- [x] 1. Probe written first: 38 colliding text pairs on `main` at 360px
- [x] 2. `tests/floor-layout.test.ts` first, watched fail (CON-PROC-005)
- [x] 3. `src/floor-layout.ts`; `floor.ts` packs by footprint, wraps plaques
- [x] 4. e2e: no colliding text per hall at 360/1280 and at fit-all; red on `main`
       (16 of 16 views crowded at 360px). Also asserts the opened hall draws
       every one of its own names whole on the canvas. Mutants: no gap in the
       packing (unit, killed); footprints without the names (e2e, killed —
       3 views crowded or cut)
- [x] 5. Baselines recaptured in the container; mutation-check; ship — PR #87,
       4 rounds. Round 1 (full review): 6 inline findings and 3 in the body;
       320px found impossible and recorded as out of scope; 360px measured at
       18px to spare. Rounds 2–3 each found defects in the previous round's
       fixes, among them the floor painting over a page the learner had left
       while it waited for fonts. Round 4 found nothing in the core. Mutants
       killed: no gap in the packing, footprints without the names, a names
       threshold of 0.4, the route guard disabled

## PR 2 — sessions and day

- [x] 6. Result stages keep the session title (lab, blueprint, and after
       review sequence, classify, audit, calculator — whose old test clicked a
       selector that matched nothing and never reached the judgment); the verdict leads the result card.
       Tests first, red, then green
- [x] 7. Tone tokens for kind icons and mastery tags; contrast.py pairs (9 tones
       × 2 themes, lowest 5.17:1); the in-page audit stays green (3016 texts).
       Review found contrast.py's sRGB threshold wrong since #16 (0.04045 ×
       12.92): every ratio read high (#777 on white: 12.19 for 4.48). Fixed,
       with a self-test of known WCAG values (mutant: killed); the one pair
       that then failed, day Finance fill on its track (2.76:1), is now
       #a06a00 (3.55:1). The in-page audit had the right formula all along
- [x] 8. e2e: the theme switch. Mutant (theme-color not updated): killed
- [x] 9. Baselines (pack-math-day 0.45%, the day kind icons; halls-day and
       floor-day for the Finance colour); ship — PR #88, 3 rounds. Round 1
       found three more kinds without titles and contrast.py's formula; round 2
       the calculator (and its vacuous test); round 3 nothing in the core
