# Spec 036 — Architecture case studies

**Status:** agreed (user, 2026-12-22: "finish it all", and add the new courses)
**Constitution check:** Art. III (engine: one model, one compute), Art. VI, Art. VIII.

## Why

The Software halls teach building blocks one at a time. Five whole systems show
which block carries the weight when.

## What

A pack, `sysarch-cases-2026`, Software hall: 5 concepts, 13 sessions, one
concept per system. The model `timeline`, the compute `bloomMaybe`, a drill.

## Decisions

- One hard problem per system, not a full walk through every box.
- The three kinds of author in the machine are assumed, and the page says so.

## Acceptance criteria — each line names its gate

- [x] The lab is won by exactly the settings its debrief gives
      *(sim-models.test.ts, every setting)*
- [x] Only the described wiring passes the blueprint *(blueprint.test.ts,
      `onlyThisWins`)*
- [x] Pack registers cleanly *(lint:content)* · renders and plays
      *(session-mount)* · every kind reads in both themes *(e2e, sampled)*
