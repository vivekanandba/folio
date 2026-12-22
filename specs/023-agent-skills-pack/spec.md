# Spec 023 — Agent Skills: Teach It Once

**Status:** agreed (user, 2026-12-22: "Whatever is fully complete, why don't you
get started on that?")
**Constitution check:** Art. VI (content-only), Art. VIII.

## Why

The habit this course changes is small and daily: pasting the same
instructions again. Its ideas (progressive disclosure, a description as the
trigger, freedom matched to risk) outlast any product. The confusion it clears
up, skill or tool or MCP or subagent, comes up in every design talk.

## What

A pack, `ai-agent-skills-2026`, AI hall: 4 concepts, 11 sessions:
`what-is-a-skill`, `writing-a-skill`, `skill-or-tool`, `skills-in-practice`.

## Decisions

- API calls, beta flags, model names and prices from the labs stay out: they
  were dated when the course was filmed.
- Added beyond the course: treat a downloaded skill as a program, and keep
  irreversible skills from starting by themselves.

## Acceptance criteria — each line names its gate

- [x] Only the described wiring passes the blueprint; every wire is needed
      *(blueprint.test.ts, `onlyThisWins`)*
- [x] Pack registers cleanly *(lint:content)* · renders and plays
      *(session-mount)* · every kind reads in both themes *(e2e, sampled)*
