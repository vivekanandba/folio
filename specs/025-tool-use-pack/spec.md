# Spec 025 — Tool Use: From Words to Calls

**Status:** agreed (user, 2026-12-22, as specs/023)
**Constitution check:** Art. VI (content-only), Art. VIII.

## Why

Two finished courses teach the same thing from two libraries, both since
rewritten. What lasts is underneath: the model proposes and your code acts,
the description is the interface, a required field is an order to invent, and
rights protect a database where prompts do not. One pack, no library code.

## What

A pack, `ai-tool-use-2026`, AI hall: 5 concepts, 11 sessions:
`calling-functions`, `call-shapes`, `extracting-facts`, `tools-with-data`,
`the-agent-loop`.

## Decisions

- No SDK code: every API shown in the labs has been replaced since.
- Added beyond the courses: injected instructions in tool results, and
  confirmation in code for actions that cannot be undone.

## Acceptance criteria — each line names its gate

- [x] Only the described wiring passes the blueprint; every wire is needed
      *(blueprint.test.ts, `onlyThisWins`)*
- [x] Pack registers cleanly *(lint:content)* · renders and plays
      *(session-mount)* · every kind reads in both themes *(e2e, sampled)*
