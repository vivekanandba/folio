# Plan 045 — Days follow the learner's clock

**Spec:** ./spec.md  **Status:** executed

`dayOf(moment)` in `src/srs.ts` is the only place a moment becomes a day, and
`today()` is built on it. `addDays` goes on reckoning in UTC: it moves between
calendar dates, and in UTC no day has 23 or 25 hours.

Two seams at the change, both in how old data is read, not in the data:

- **Streak.** In India the last early-morning study before the change stands
  under the day before, and the next one after it under its own day, with a
  hole between. That one date is worked out from the last attempt and stored
  (`bridgedDay`) with the first save after the change; the streak steps over it
  without counting it. In Los Angeles the last evening stands under tomorrow, so
  a streak may end there.
  Asking the whole attempt log instead was tried and withdrawn in review: the
  log and the counts are the same history one day apart, so together they filled
  every single missed day, and the repair ended when the log rolled over.
- **First recall.** In Los Angeles one learned in the evening before the change
  is due in two days instead of one; it still counts as awaiting its first recall.
