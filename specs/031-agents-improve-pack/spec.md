# Spec 031 — Agents that improve, and a halls page for more halls

**Status:** agreed (user, 2026-12-22: "finish it all")
**Constitution check:** Art. III (engine: one compute), Art. VI, Art. VIII.

## Why

Three short courses describe one subject from the inside out: the code around
a model, the loops around that code, and what is carried from one run to the
next. Three packs would repeat each other. It is also the 29th hall, and the
phone halls page holds 28 (specs/019).

## What

A pack, `ai-agents-improve-2026`, AI hall: 5 concepts, 14 sessions. The
compute `passWithin` and a drill on it.

The halls page on a phone shows two halls abreast, with the first half of each
title where that half names one hall. The limit of three screens (specs/016)
stays as it is.

## Decisions

- An odd wing ends with a wide tile, so there is no hole.
- The hidden half of a title stays in the accessible name.
- The course's before-and-after figures come from five documents; the pack says
  what that is worth.

## Acceptance criteria — each line names its gate

- [x] Only the described wiring passes the blueprint *(blueprint.test.ts,
      `onlyThisWins`)*
- [x] No two halls read the same on a phone, and no title is lost
      *(halls.test.ts)*
- [x] Halls page ≤ 3 phone screens *(e2e, `maxScreens`)*
- [x] The whole museum at 360px has no label over another: far away a hall is
      its bare number once "HALL nn" is wider than a hall *(e2e, every floor
      view at 360 and 1280; floor.test.ts)*
- [x] The drill follows from its prompt *(generators.test.ts)*
- [x] Pack registers cleanly *(lint:content)* · renders and plays
      *(session-mount)* · every kind reads in both themes *(e2e, sampled)*
