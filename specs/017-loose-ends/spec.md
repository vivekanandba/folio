# Spec 017 — What 016 left open

**Status:** agreed (user, 2026-12-20, after the 016 report listed what was not
done: "we complete whatever is left out, please. In a recursive loop, write the
code, test it, and then close the code."). The report's open items are the
scope; the one item it called the owner's design call (dark chips by day) is
decided here as "make them day-native", because the instruction was to finish
what was left.
**Constitution check:** Article I — no dependency. Article IV — every new
colour is a token in both palettes and declared in `tools/contrast.py`.
CON-VER-013 — the floor's property is asserted directly (no two drawn texts
intersect), not inferred from the layout maths.

## Why

specs/016 shipped with these known gaps (`specs/016-at-a-glance/tasks.md`):

1. **The floor on a phone.** Hall circles overlap in the layout itself, so
   opening a hall draws a neighbour's plaque and names on top of its own.
   Measured on `main` (8deb0e7) at 360px, opening each of the 15 halls in turn:
   **38 colliding pairs of drawn text**, every one between two halls; the
   longest plaque ("HALL 15 — VECTORS, SPACE & UNCERTAINTY — CLASS XII,
   CHAPTERS 10–13") is wider than the phone.
2. **A finished session can lose its name on a phone.** The phone hides the
   page header because the stage repeats the title, but six kinds' final
   screens replace that title: lab ("Machine mastered"), blueprint, sequence
   ("Order locked"), classify ("Bench cleared"), audit ("Your gap report") and
   calculator (its judgment question). On those screens nothing says which
   session was finished. (The first draft of this spec named only two; two
   review rounds on PR #88 found the other four.)
3. **Dark chips by day.** Kind icons and the shaky/developing mastery tags keep
   night colours (literal hex) on the paper-white day theme.
4. **No browser test clicks the theme switch.** The boot script and
   `theme.ts` are unit-tested; the button, its persistence and the
   theme-color meta are not exercised end to end.

## What (user-visible behavior)

1. **Every hall reads on its own.** At any zoom where names are drawn, no
   drawn text on the floor intersects another: halls are packed so that each
   hall's whole footprint — circle, plaque and every concept name — clears its
   neighbours, and a plaque too long for its hall wraps onto more lines rather
   than running across the next hall.
2. **The finished session says what it was.** Every session's result screen
   shows the session title in the stage, on every viewport.
3. **The museum by day has day chips.** Kind icons and mastery tags use
   tone tokens with a night and a day value.
4. **The theme switch is tested in a browser.** Clicking it flips the theme,
   `aria-pressed` and the theme-color meta, and the choice survives a reload.

## Not in scope

- **iOS status-bar colour following a mid-session toggle.** Safari reads
  `apple-mobile-web-app-status-bar-style` when the installed app launches;
  `applyTheme` updates the meta, but whether iOS honours a change after launch
  cannot be checked without an iPhone. Recorded, not claimed (CON-VER-007).
- **Phones narrower than 360px.** Hall 01 has twelve concepts. At the names
  threshold its ring is about 315px across, wider than a 320px phone's canvas,
  so there the learner pans to read it. Fixing that needs a different shape for
  big halls (two rings of lamps), not packing. At 360px the e2e requires every
  hall to open with all its names on the canvas, and Hall 01 has 18px to spare on
  each side (measured). If a hall grows past that, the check fails and says which names are cut.
- Trying it on a real phone, sound and haptics: the owner's checks
  (016 task 17).

## Acceptance criteria

- **AC1** `tests/floor-layout.test.ts`: packed footprints never intersect
  (with the gap), the first hall sits at the origin, the result is
  deterministic, and wrapping never yields a line wider than its limit unless
  that line is a single word.
- **AC2** e2e at 360px and 1280px: opening each hall of each floor (specs/048), and
  the whole-floor view, draws no two intersecting texts (boxes from the canvas's own
  `measureText`). Proven red against `main`'s layout.
- **AC3** unit: the final stages of lab, blueprint, sequence, classify, audit
  and calculator (every kind whose final screen used to replace the title)
  contain the session title. Every other session module's `stage(` calls already
  pass `session.title` (flashcard.ts is a helper that is handed its title).
- **AC4** `tools/contrast.py` checks every tone pair in both palettes; the
  in-page audit stays green by day and by night.
- **AC5** e2e: the theme switch flips `data-theme`, `aria-pressed` and
  `meta[name=theme-color]`, and the choice is still applied after a reload.
