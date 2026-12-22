# Spec 024 — Generative UI: Agents You Can Click

**Status:** agreed (user, 2026-12-22, as specs/023)
**Constitution check:** Art. VI (content-only), Art. VIII.

## Why

Most agents answer in paragraphs because that is easy, not because it is
right. The course gives a clear way to choose how much of the screen to hand
over, and the choice has consequences for safety that it only touches on.

## What

A pack, `ai-gen-ui-2026`, AI hall: 4 concepts, 10 sessions:
`gen-ui-spectrum`, `controlled-ui`, `declarative-ui`, `shared-canvas`.

## Decisions

- Taught by a framework vendor: the ideas are kept, the framework's API is not.
- Added beyond the course: let components fetch their own figures; confirm in
  the interface and check on the server, because a prompt is not a lock; whose
  edit wins when agent and user collide.

## Acceptance criteria — each line names its gate

- [x] Only the described wiring passes the blueprint; every wire is needed
      *(blueprint.test.ts, `onlyThisWins`)*
- [x] Pack registers cleanly *(lint:content)* · renders and plays
      *(session-mount)* · every kind reads in both themes *(e2e, sampled)*
