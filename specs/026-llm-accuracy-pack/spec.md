# Spec 026 — Accuracy: From 30% to Trustworthy

**Status:** agreed (user, 2026-12-22, as specs/023)
**Constitution check:** Art. VI (one compute added), Art. VIII.

## Why

Most work on an AI product begins after the demo, and most of it is reading
errors. The course's loop (measure, read, make data for exactly those errors,
repeat) is worth more than the tuning method it was made to sell.

## What

A pack, `ai-llm-accuracy-2026`, AI hall: 4 concepts, 9 sessions:
`nearly-right`, `measuring-accuracy`, `when-to-tune`, `making-training-data`.

## Decisions

- The vendor's figures are quoted as the vendor's. The method it sells is
  described in two sentences with that warning.
- Added beyond the course: a leaking test set, the size of one question in a
  small set, and what tuning costs afterwards.

## Acceptance criteria — each line names its gate

- [x] `loraShare` matches the closed form *(computes.test.ts)*
- [x] Pack registers cleanly *(lint:content)* · renders and plays
      *(session-mount)* · every kind reads in both themes *(e2e, sampled)*
