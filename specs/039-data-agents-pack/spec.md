# Spec 039 — Data agents

**Status:** agreed (user, 2026-12-22: "finish it all", and add the new courses)
**Constitution check:** Art. VI (content-only), Art. VIII.

## Why

New in the learning repo on 2026-12-22. The tool-use hall shows how a call
works; this is about what can go wrong between a question and a database.

## What

A pack, `ai-data-agents-2026`, AI hall: 3 concepts, 9 sessions.

## Decisions

- The API of the course's last lab has been shut down and is left out.
- Permissions are taught as the protection, the prompt as a request.

## Acceptance criteria — each line names its gate

- [x] Only the described wiring passes the blueprint *(blueprint.test.ts,
      `onlyThisWins`)*
- [x] Pack registers cleanly *(lint:content)* · renders and plays
      *(session-mount)* · every kind reads in both themes *(e2e, sampled)*
