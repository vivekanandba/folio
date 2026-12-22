# Spec 029 — Teams with AI: Faster Code, Same Release?

**Status:** agreed (user, 2026-12-22, as specs/023)
**Constitution check:** Art. I, III (one model, with tests), VI, VIII.

## Why

"We write twice as much and release the same" is the commonest experience with
AI assistants. That a limit on open reviews finishes more work than an
unlimited pile sounds wrong until you turn the dial, so it gets a machine.

## What

A pack, `ai-teamwork-2026`, Software hall: 3 concepts, 9 sessions:
`the-moved-bottleneck`, `team-and-workflow`, `who-decides`.

One machine, **`reviewQueue`**: coding pace, review pace, limit.

## Decisions

- The case-study company is invented by the course, and the pack says so.
- That a reviewing coder manages half of what they would write is an
  assumption, declared in the model, the concept and the lab.

## Acceptance criteria — each line names its gate

- [x] The model settles where its closed form says *(sim-models.test.ts)*
- [x] The lab is won by exactly the limits its debrief gives *(sim-models.test.ts)*
- [x] Pack registers cleanly *(lint:content)* · renders and plays
      *(session-mount)* · every kind reads in both themes *(e2e, sampled)*
