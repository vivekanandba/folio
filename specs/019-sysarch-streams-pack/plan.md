# Plan 019 — Streams, Big Data & Design Practice

**Spec:** ./spec.md  **Status:** executed

Source: `learning` main, `udemy/sw-arch-lss-pogrebinsky/sections/08–10`, with
the quiz 17 notes. Model and tests first, then content.

Touched: `src/sim/models.ts`, `src/gauntlet/generators.ts`,
`tools/lint/referential.ts`, the pack, `catalog.json`, `index.json`, tests,
`specs/engine-sim.md`, floor baselines.

Risk: floating-point time. 0.1 added fifty times is not 5, and an event at the
end of a window would slip into the next. The model keeps time on a 1 ms grid.
