# Spec 045 — Days follow the learner's clock

**Status:** agreed (owner's brief of 2026-12-24, task 6)
**Constitution check:** Art. III (scheduler invariant and tests in the same PR);
Art. VII (due dates and streaks already earned stay as they are).

## Why

A day was the UTC day. In India that changes at half past five in the morning,
so study after midnight counted for the day before, and what was due that day
was not due yet. West of Greenwich the evening already counted as tomorrow.

## What

1. Due, streak, week strip, calendar, "reviewed today" and the gaps in the
   report go by the calendar day on the learner's device.
2. Moments are still stored in UTC. Only the comparison changes.
3. Nothing stored is rewritten. A due date is the same date as before, and a
   daily count stays under the date it was stored with.
4. A streak does not shrink at the change, wherever the learner is and whatever
   the hour they study at, and it does not grow: a day that was missed still
   ends it.
   One exception, once, west of Greenwich: the last evening before the change
   stands under the next day, so that day counts even if it is then missed.
5. A learner who travels keeps their dates; the day is the one on the device.
   A flight east over a whole calendar date can end a streak, because no study
   fell on that date where the learner was.

## Not in scope

Putting old daily counts under the local day. The attempt log goes back only
500 entries, so older days could not follow and the seam would break a streak.

## Acceptance criteria — each line names its gate

- [x] India at 00:30 and 05:29, Los Angeles in the evening: today, due, first
      recall, daily count *(gate: tests/local-day.test.ts)*
- [x] A store from before the change keeps its due dates, its counts and its
      streak, in both places, across several days *(gate: tests/local-day.test.ts)*
- [x] A streak that was broken stays broken, and one that goes on outlives the
      500 entries of the attempt log *(gate: tests/local-day.test.ts)*
- [x] The report's calendar and Today's week strip show the local day
      *(gate: tests/local-day.test.ts)*
- [x] No page or module cuts a day out of a UTC moment
      *(gate: tests/local-day.test.ts, over src/)*
