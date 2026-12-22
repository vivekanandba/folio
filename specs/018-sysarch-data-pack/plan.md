# Plan 018 — Building Blocks, Data & Patterns

**Spec:** ./spec.md  **Status:** executed

## Approach

Source: `learning` main, `udemy/sw-arch-lss-pogrebinsky/sections/05–07`,
including their quiz notes. Models first with their tests, then content.

`quorum` samples random groups of live nodes with no catch-up between, which is
the worst case, and shows the exact risk's inputs next to it. `replication`
treats reads as spread over the second after a write; that assumption is
written in the model's comment.

## Touched surface

`src/sim/models.ts`, `src/computes.ts` (`tripTime`), `src/gauntlet/generators.ts`,
`tools/lint/referential.ts`, the pack, `catalog.json`, `index.json`, tests,
`specs/engine-sim.md`, one smoke route, screenshot baselines that show halls.

## Risks

Five buckets in one classify deck is the most any deck has had: checked at
phone width.
