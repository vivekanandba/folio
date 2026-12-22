# Spec 030 — Agents Under Control: Pause, Rewind, Contain

**Status:** agreed (user, 2026-12-22, as specs/023)
**Constitution check:** Art. VI (content-only), Art. VIII.

## Why

Four finished courses, one per framework. The agentic engineering pack already
introduces three of those frameworks, so a pack per course would repeat it.
What the four add is control: saving and pausing a run, containing code,
knowing when a second agent helps, and seeing what happened.

## What

A pack, `ai-agents-control-2026`, AI hall: 5 concepts, 11 sessions:
`how-much-agency`, `pause-and-rewind`, `containing-code`,
`more-than-one-agent`, `seeing-what-happened`.

## Decisions

- No framework code; the ideas are the same in all four.
- Added beyond the courses: rewinding an agent does not undo what it did, so
  steps with effects must be safe to repeat.

## Acceptance criteria — each line names its gate

- [x] Only the described wiring passes the blueprint; every wire is needed
      *(blueprint.test.ts, `onlyThisWins`)*
- [x] Pack registers cleanly *(lint:content)* · renders and plays
      *(session-mount)* · every kind reads in both themes *(e2e, sampled)*
