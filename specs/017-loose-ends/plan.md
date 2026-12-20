# Plan 017 — What 016 left open

**Spec:** ./spec.md  **Status:** agreed

## Approach

Two PRs.

1. **The floor** (behaviour 1). A pure `src/floor-layout.ts`: `wrapWords`
   and `packHalls(footprints, gap)` — a greedy spiral placement, each hall at
   the first point outward from the origin where its footprint rectangle clears
   every placed one. `floor.ts` computes each hall's footprint at the
   names threshold (`NAMES_MIN_SCALE`), which is the worst case: below it only
   "HALL nn" is drawn, and above it text occupies fewer world units (font size
   is `max(min, k·scale)`, so world size is largest at the threshold). Zoom
   out goes lower (the packed museum is larger than the old ring).
2. **Sessions and day** (behaviours 2–4). Result-stage titles; tone tokens for
   kind icons and mastery tags; a theme-switch e2e check.

## Risks

- The packed floor is bigger, so fit-all is smaller: only plaque numbers are
  drawn there, and AC2 measures fit-all too.
- Screenshot baselines for the floor and anything with a kind icon by day
  change; recapture in the pinned container and report the drift.
