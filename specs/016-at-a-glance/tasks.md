# Tasks 016 — The whole museum at a glance

**Plan:** ./plan.md

## PR 1 — foundations

- [x] 1. `tests/halls.test.ts` and `tests/tabbar.test.ts` written first and
       watched fail (CON-PROC-005)
- [x] 2. `src/halls.ts` — category → tone, emblem SVG; hub and pack use it
- [x] 3. Hall colour tokens in `style.css`, declared in `tools/contrast.py`
- [x] 4. `src/tabbar.ts` + mount in `main.ts`; phone bottom bar, wide top-bar
       links, hidden on session routes
- [x] 5. Concept page: stepper, table scroll container, previous/next concept.
       The table box went into `markdown.ts`, not the concept page, so every
       page that renders markdown gets it
- [x] 6. e2e: tab bar in viewport and no sideways scroll at 390px
- [x] 7. Baselines recaptured in the pinned container; drift reported (floor 0.92%, halls 1.02%, concept 18.64%, pack 15.73% before; 0.00% after)
- [x] 8. Mutation-check new assertions; full gates; ship loop — PR #80, 3 rounds (4 findings, then 1 in the fix, then clean)

## PR 2 — Today and Halls

- [x] 9. `tests/today.test.ts` first
- [x] 10. `src/pages/today.ts`; `#/` → Today, floor at `#/floor`, the review at
       `#/review` (`#/today` kept, since installed shortcuts point at it)
- [x] 11. Halls grid; halls page height measured at 390px in e2e (2.9 screens,
       was 10). `contrast.py` learned `color-mix()` backgrounds and caught the
       AI emblem at 2.99:1 on a 22% tint; the tint is 16%
- [x] 12. Mutation-check; gates; ship — PR #81, 3 rounds (5 findings + minors; 3 in the fix; clean). Found on the way: main red from the hosted Chrome 159 (fixed in #82), and the aurora escaping Today's hero

## PR 3 — the hall route

- [x] 13. Pack page: stations by concept, next stop, finale; criteria first.
       The rule was refined from the content before any code (16 two-concept
       sessions wait at their later concept; 3+ is finale). The sources moved
       into a disclosure after the route: 2.03 → 1.91 phone screens

## PR 4 — thumb-first sessions

- [x] 14. Sort bench one card at a time on a phone; every kind checked at 390px.
       Twelve kinds at 390px: nothing scrolls the page sideways and nothing is
       clipped inside a stage — the second half was added after review showed
       `.stage { overflow: hidden }` hid clipped content from the first, and
       proved red with a planted 520px element. The deck check first passed by
       luck (one random card of one bench); it walks every card of all 38
       benches now (tallest bin 765px of 844), and the session header, which
       the stage repeats, is visually hidden on phones

## PR 5 — report and floor

- [x] 15. Report bars per hall and a drawn empty state; floor labels by zoom.
       Refined from the layout: fifteen hall circles overlap at fit-all, so
       zoomed out a hall is its number in its colour and the chips are the
       key. NOT done: the phone floor opens inside Hall 01 and neighbouring
       halls' labels still collide there, because adjacent hall circles
       overlap in the layout itself — a floor re-layout, left for later

## PR 6 — the museum by day

- [x] 16. Day palette, switch, contrast.py for both, baselines for both;
       Article IV amended in the same PR. Readability is measured in the
       browser too: an in-page audit of every visible text against its real
       backdrop, both themes, 19 pages fresh and 4 with a history. It found
       27 failures, two of them NIGHT defects already shipped (stage buttons
       3.23:1, sealed clues 4.04:1); all fixed

## By hand (owner)

- [ ] 17. Try it on the phone
