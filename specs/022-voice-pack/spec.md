# Spec 022 — Voice Agents: Talk, Listen, Act

**Status:** agreed (user, 2026-12-22: "…RAG, Cerebras, voice agents")
**Constitution check:** Art. I, III (one model, with tests), VI, VIII.

## Why

Voice fails for reasons text never does: a two-second pause, an interruption,
the wrong tone. The course's lasting ideas are the two-agent design, the three
places voice fits in a product, and testing against an objective. The one
thing that must be felt is turn-taking: every millisecond waited trades
interruptions for silence.

## What

A pack, `ai-voice-2026`, AI hall: 4 concepts, 14 sessions.

1. `voice-architectures` — cascade, voice-to-voice, two agents; the bridge line.
2. `voice-in-an-app` — one channel, both directions, one owner of the state.
3. `voice-for-agents` — a voice for an agent; a phone as a tool.
4. `voice-evals` — numbers and a judge; objectives; the loop.

One machine, **`voiceTurn`**: wait, thinking time, bridge line.

## Decisions

- The course is taught by a platform vendor. Its ideas are kept, its product's
  commands are not, and the source line says so.
- The machine's pauses and delays are assumptions, declared in the model, the
  concept and the lab's debrief.
- Phone calls reach real people, so consent, disclosure and limits are taught
  beside the tool, though the course only touches on them.

## Acceptance criteria — each line names its gate

- [x] The model's scalars follow from its stated assumptions *(sim-models.test.ts)*
- [x] The lab is won by exactly the settings its debrief gives *(sim-models.test.ts)*
- [x] Only the described two-agent wiring passes *(blueprint.test.ts)*
- [x] Drill for the silence sum *(generators.test.ts)*
- [x] Renders, plays and reads in both themes *(session-mount, e2e)*
