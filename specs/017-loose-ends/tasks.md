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
- [ ] 5. Baselines recaptured in the container; mutation-check; ship

## PR 2 — sessions and day

- [ ] 6. Result stages keep the session title (lab, blueprint)
- [ ] 7. Tone tokens for kind icons and mastery tags; contrast.py pairs
- [ ] 8. e2e: the theme switch
- [ ] 9. Baselines; mutation-check; ship
