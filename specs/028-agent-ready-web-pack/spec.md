# Spec 028 — Agent-Ready Web: When the Visitor Is a Machine

**Status:** agreed (user, 2026-12-22, as specs/023)
**Constitution check:** Art. VI (content-only), Art. VIII.

## Why

More visitors to a site are somebody's agent. The course's four gates give an
order for looking at it, and most repairs turn out to be ordinary good craft.

## What

A pack, `ai-agent-ready-web-2026`, AI hall: 4 concepts, 10 sessions:
`four-gates`, `found-and-read`, `a-door-for-agents`, `trust-and-payment`.

## Decisions

- The teacher sells the score the course uses. Its research figures are quoted
  as its own and one page says to test them; its score is not taught.
- Protocol names are kept to the few that carry an idea. Most were drafts, so
  the ideas are taught and the names marked as replaceable.

## Acceptance criteria — each line names its gate

- [x] Only the described wiring passes the blueprint; every wire is needed
      *(blueprint.test.ts, `onlyThisWins`)*
- [x] Pack registers cleanly *(lint:content)* · renders and plays
      *(session-mount)* · every kind reads in both themes *(e2e, sampled)*
