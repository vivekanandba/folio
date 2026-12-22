# Spec 027 — Federated Learning: Send the Model, Not the Data

**Status:** agreed (user, 2026-12-22, as specs/023)
**Constitution check:** Art. VI (one compute added), Art. VIII.

## Why

"The data stays at home, so it is private" is believed widely and is wrong.
The course shows both halves: how a model learns without the data moving, and
what its updates still give away.

## What

A pack, `ai-federated-2026`, AI hall: 4 concepts, 10 sessions:
`why-federated`, `federated-rounds`, `what-still-leaks`,
`counting-the-traffic`.

## Decisions

- No framework code. The averaging is taught with three numbers.
- The blueprint's debrief says where the drawing simplifies: the model's way
  back is not drawn, and clipping really happens before the sum.
- Added beyond the course: measure for each client, because the average hides
  the small unusual one.

## Acceptance criteria — each line names its gate

- [x] `fedTraffic` reproduces the course's worked example *(computes.test.ts)*
- [x] Only the described wiring passes the blueprint; every wire is needed
      *(blueprint.test.ts, `onlyThisWins`)*
- [x] Pack registers cleanly *(lint:content)* · renders and plays
      *(session-mount)* · every kind reads in both themes *(e2e, sampled)*
