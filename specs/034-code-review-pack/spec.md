# Spec 034 — AI code review

**Status:** agreed (user, 2026-12-22: "finish it all")
**Constitution check:** Art. III (engine: one compute), Art. VI, Art. VIII.

## Why

Reviews are the bottleneck once agents write the code (specs/029). This is what
to do there.

## What

A pack, `ai-code-review-2026`, Software hall: 4 concepts, 11 sessions. The
compute `f1` and a drill on it.

## Decisions

- Vendor-taught, on 15 invented changes: figures are quoted with that size.
- Added: a reviewer reads text by strangers, so it may block but not merge.

## Acceptance criteria — each line names its gate

- [x] The drill follows from its prompt *(generators.test.ts)*
- [x] Pack registers cleanly *(lint:content)* · renders and plays
      *(session-mount)* · every kind reads in both themes *(e2e, sampled)*
