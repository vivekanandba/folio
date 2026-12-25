# Spec 047 — One recall a day

**Status:** agreed (owner, 2026-12-25)
**Constitution check:** Art. III (scheduler invariant and tests in the same PR);
Art. VIII (an interval claims that something was remembered over days).

## Why

Every exercise passed on one day pushed the next recall further out. Three in
one sitting moved it from tomorrow to more than a month away, though nothing
had been remembered for longer than minutes. "Try again" after a weak result
made it worse: an answer just read on the screen counted as remembered.

## What

1. Of a learned concept, the first result of a day is the recall: an exercise or
   a round of cards, passed or not. It moves the date as before.
2. Whatever follows on that day counts as played and moves mastery. It leaves the
   date, the interval, the ease and the lapses.
3. So a weak result followed by a good one is due again tomorrow, and several
   weak ones are one lapse.
4. What is due always counts, also when a flight east makes it due within a day
   of the last recall. The next day starts anew. Dates already set are not touched.

## Not in scope

An exercise played on a day when nothing is due still counts as that day's
recall, as it did before.

## Acceptance criteria — each line names its gate

- [x] Five passes in a day move the date once; a fail and then a pass is due
      tomorrow; two fails are one lapse *(gate: tests/one-recall.test.ts)*
- [x] Mastery, the count of attempts and the turn of the cards still move
      *(gate: tests/one-recall.test.ts)*
- [x] The day is the learner's own, and the next one counts again
      *(gate: tests/one-recall.test.ts)*
