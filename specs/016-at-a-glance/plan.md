# Plan 016 — The whole museum at a glance

**Spec:** ./spec.md  **Status:** agreed

## Approach

Five PRs in the order the plan artifact showed, each shippable alone:

1. **Foundations** — hall identity, the tab bar, the concept page at phone
   width, phone-width e2e checks.
2. **Today and Halls** — the front door and the compact halls grid.
3. **The hall route** — stations and stops on the pack page.
4. **Thumb-first sessions** — the sort bench, then every kind at 390px.
5. **Report and floor** — drawn numbers, labels by zoom, hall regions.

6. **The museum by day** — last, so it themes every surface the first five
   add, and ships alone so the largest visual risk can be reverted alone. It
   carries the Article IV amendment.

**One module owns hall identity.** `src/halls.ts` maps a pack's category to a
tone (`finance | ai | software | math | other`) and draws its emblem. The
category lookup moves there from `pages/hub.ts`, so the halls page, the hall
page and later the floor and Today all ask one place. CSS reads the tone as a
class that sets `--hall`; every hall-coloured mark uses `var(--hall)`.

**The tab bar is a module, not markup in main.ts.** `src/tabbar.ts` builds the
nav and repaints it for a route, so it is testable under the DOM stub; main.ts
only mounts it and calls `paintTabs` on each route change.

**Rejected:** per-pack colours (15 colours cannot be told apart, and the
categorical palette validator caps a usable set well below that); emoji
emblems (they render as empty boxes where no emoji font exists, including the
headless browser that captures the baselines).

## Touched surface (PR 1)

- **Create:** `src/halls.ts`, `src/tabbar.ts`, `tests/halls.test.ts`,
  `tests/tabbar.test.ts`
- **Modify:** `src/pages/hub.ts`, `src/pages/pack.ts`, `src/pages/concept.ts`,
  `src/main.ts`, `src/style.css`, `tools/contrast.py`, `tools/e2e/run.mjs`,
  `tests/pages.test.ts`, `tests/baselines/*`

## Risks

- **Baselines move** (halls cards, concept page, the top bar on every shot).
  Recaptured once in `mcr.microsoft.com/playwright:v1.62.1-noble`, drift
  reported in the PR, threshold untouched.
- **Fixed bar vs the top bar's backdrop-filter.** A `backdrop-filter` makes an
  element the containing block for fixed descendants, so the tab bar lives
  outside the header.
