# Spec 032 — On-device memory

**Status:** agreed (user, 2026-12-22: "finish it all")
**Constitution check:** Art. III (engine: one model, one compute), Art. VI, Art. VIII.

## Why

The course's best lesson is general: a search always returns something, and
only a threshold turns that into recognition. No machine in the museum showed
that trade.

## What

A pack, `ai-device-memory-2026`, AI hall: 3 concepts, 9 sessions. The
model `threshold` (invariant 13 in `engine-sim.md`), which specs/033 uses too;
the compute `freshness`; a drill.

## Decisions

- The two crowds are bell curves with assumed centres and spread, and each page
  that embeds the machine says so.
- Six matching pairs are few; the pack says so beside the course's threshold.

## Acceptance criteria — each line names its gate

- [x] Raising the line lowers both rates, always; the share moves precision
      alone *(sim-models.test.ts)*
- [x] The lab cannot be won with the line alone, and its debrief gives the
      true minimum *(sim-models.test.ts, every setting)*
- [x] The drill follows from its prompt *(generators.test.ts)*
- [x] Pack registers cleanly *(lint:content)* · renders and plays
      *(session-mount)* · every kind reads in both themes *(e2e, sampled)*
