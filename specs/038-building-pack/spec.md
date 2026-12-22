# Spec 038 — Building with agents

**Status:** agreed (user, 2026-12-22: "finish it all", and add the new courses)
**Constitution check:** Art. VI (content-only), Art. VIII.

## Why

New in the learning repo on 2026-12-22. Three courses on building an app with
an agent, each around a product that has since changed or gone. The habits they
share have not.

## What

A pack, `ai-build-with-agents-2026`, AI hall: 5 concepts, 12 sessions.

## Decisions

- No product screens or buttons.
- The faults found while checking the labs (a reversed list, a test for a
  function that is not there) are the examples.

## Acceptance criteria — each line names its gate

- [x] Pack registers cleanly *(lint:content)* · renders and plays
      *(session-mount)* · every kind reads in both themes *(e2e, sampled)*
