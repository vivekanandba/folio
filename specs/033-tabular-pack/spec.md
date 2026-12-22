# Spec 033 — Tabular models

**Status:** agreed (user, 2026-12-22: "finish it all")
**Constitution check:** Art. III (engine: one compute), Art. VI, Art. VIII.

## Why

Reading a prediction (precision, recall, ranges, contributions) is missing
from the museum, and an agent that makes up a probability is a common fault.

## What

A pack, `ai-tabular-2026`, AI hall: 4 concepts, 10 sessions. The compute
`flaggedReal` and a drill on it.

## Decisions

- Vendor-taught: its comparisons are quoted as its own, and a simple baseline is
  recommended first.
- How such a model is trained is left at one paragraph; the lesson on it is
  outside what a user of one needs.

## Acceptance criteria — each line names its gate

- [x] The drill follows from its prompt *(generators.test.ts)*
- [x] Pack registers cleanly *(lint:content)* · renders and plays
      *(session-mount)* · every kind reads in both themes *(e2e, sampled)*
