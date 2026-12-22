# Spec 019 — Streams, Big Data & Design Practice (sysarch §8–10)

**Status:** agreed (user, 2026-12-22; second half of specs/018's request)
**Constitution check:** Art. I, Art. III (one model, with tests), Art. VI,
Art. VIII.

## Why

§8–10 finish the course: windows over endless streams, batch against real
time, and two full design exercises. The window edge is the idea people miss
in reading. Eleven errors in two seconds do not trip a "more than ten" alarm
if the window ends between them, and that only convinces when you watch it.

## What

A pack, `sysarch-streams-2026`, Software hall: 5 concepts, 17 sessions.

1. `stream-windows` — tumbling, hopping, sliding, session; the edge problem.
2. `late-events` — three clocks; drop, grace period, watermark.
3. `batch-and-lambda` — deep and late, fresh and shallow, or both.
4. `design-method` — the five steps, on a discussion forum.
5. `marketplace-design` — two promises in one system; the order that stopped.

One machine, **`windows`**: length, hop, limit; a burst aimed at an edge.

## Decisions

- As in specs/018, workplace paragraphs in the notes stay out.
- The quiz replays the course's own grace-period and watermark example, whose
  two policies give opposite answers for the same event.
- **The seventeenth hall broke the halls page.** Two tiles abreast on a phone
  came to 3.1 screens, over the three that specs/016 allows, with a dozen packs
  still to come. The limit stands; on a phone each hall is now one compact row.
- Moving a knob restarts the machine's count. Otherwise a burst caught under
  one setting would win the lab under another.

## Not in scope

A machine for watermarks; the quiz covers the arithmetic.

## Acceptance criteria — each line names its gate

- [x] A burst on an edge is split by a tumbling window and seen whole by every
      overlap of a second or more *(sim-models.test.ts)*
- [x] The lab is won by exactly the settings its debrief describes, over every
      hop and three lengths *(sim-models.test.ts)*
- [x] The lambda blueprint is winnable and each refused wire fails
      *(blueprint.test.ts)*
- [x] Every decision path reaches an ending *(lint:content)*
- [x] Drills for windows *(generators.test.ts)*
- [x] Halls page within three phone screens *(e2e, unchanged limit)*
- [x] Renders, plays and reads in both themes *(session-mount, e2e)*
