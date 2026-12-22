# Spec 037 — Browser agents

**Status:** agreed (user, 2026-12-22: "finish it all", and add the new courses)
**Constitution check:** Art. III (engine: one compute), Art. VI, Art. VIII.

## Why

New in the learning repo on 2026-12-22. The agent halls cover tools and
control; an agent that clicks through strangers' pages adds long chains of
steps and hostile text.

## What

A pack, `ai-browser-agents-2026`, AI hall: 4 concepts, 10 sessions. The
compute `chainPass` and a drill on it.

## Decisions

- The success figures are the authors' own, for one site, and are shown so.
- Prompt injection gets a full topic; the course leaves it out.

## Acceptance criteria — each line names its gate

- [x] Only the described wiring passes the blueprint *(blueprint.test.ts,
      `onlyThisWins`)*
- [x] Pack registers cleanly *(lint:content)* · renders and plays
      *(session-mount)* · every kind reads in both themes *(e2e, sampled)*
