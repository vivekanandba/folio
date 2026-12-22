# Spec 035 — Cloud to local

**Status:** agreed (user, 2026-12-22: "finish it all")
**Constitution check:** Art. VI (content; one drill), Art. VIII.

## Why

Which agent, which model, whose computer: three choices a tool makes for its
user. The museum covers each tool, and not the choice.

## What

A pack, `ai-cloud-to-local-2026`, AI hall: 4 concepts, 11 sessions, and a
drill on `modelMemory`.

## Decisions

- Model names and prices are left out: they were already dated at filming.
- The course's figures are single runs, and the pack says so.

## Acceptance criteria — each line names its gate

- [x] The drill follows from its prompt *(generators.test.ts)*
- [x] Pack registers cleanly *(lint:content)* · renders and plays
      *(session-mount)* · every kind reads in both themes *(e2e, sampled)*
