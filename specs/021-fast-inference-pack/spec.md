# Spec 021 — Fast Inference: When the Wait Disappears

**Status:** agreed (user, 2026-12-22: "…RAG, Cerebras, voice agents")
**Constitution check:** Art. VI (one compute added), Art. VIII.

## Why

The vLLM pack explains how to serve many people from ordinary GPUs. This
course explains the other question: what limits the speed one person sees, and
what an app looks like when that limit moves. Its lasting idea is a sum
anybody can do: weights ÷ memory speed.

## What

A pack, `ai-fast-inf-2026`, AI hall: 4 concepts, 14 sessions.

1. `measuring-speed` — first token, flow, total; chains; honest timing.
2. `memory-wall` — why tokens are limited by moving weights; three ways out.
3. `engineering-shifts` — the code that exists only to hide a wait.
4. `fast-coding-agents` — planning, small steps, checks, state in files.

## Decisions

- **The course is made by the vendor it recommends.** The source line, every
  concept's footer and the benchmark passages say so. The pack adds what the
  course leaves out: a wafer against one GPU is not a cost comparison.
- No provider league table. It would be wrong within weeks; the range and its
  date are given instead.
- The existing `llmServe` machine shows the memory wall; no new machine.

## Acceptance criteria — each line names its gate

- [x] `answerTime` matches the closed form *(computes.test.ts)*
- [x] The triage blueprint is winnable, every shortcut fails, every wire is
      needed *(blueprint.test.ts)*
- [x] Drills for speed and for the memory wall *(generators.test.ts)*
- [x] Renders, plays and reads in both themes *(session-mount, e2e)*
