# Spaced repetition

**Code:** `src/srs.ts` (pure), `src/progress.ts` (localStorage)
**Gates:** `tests/srs.test.ts`

## Scheduler (SM-2 + mastery EMA)

1. Interval ladder on success: 1 day → 6 days → `round(interval × ease)`, never more than ten years;
   failure resets reps, sets interval 1, counts a lapse. *(srs.test)*
2. Ease never falls below 1.3; mastery is a kind-weighted EMA clamped to
   [0, 1]. *(srs.test)*
3. `toGrade` thresholds: ≥0.95→5, ≥0.8→4, ≥0.6→3 (pass), ≥0.4→2, ≥0.2→1.
   *(srs.test)*
4. **`KIND_WEIGHT` must cover every kind in the linter's `KNOWN_KINDS`, and
   vice versa.** This is an exhaustive `Record<SessionKind, …>`: a missing
   entry breaks CI's tsc (it broke main once, PR #18). The parity test makes
   it fail offline first. *(srs.test — the load-bearing guard)*

5. A walkthrough has nothing to score and reports 0 of 0. It counts as
   finished, not as failed: no lapse, next due in a day on the first pass, and
   only its small kind weight goes into mastery. Taken again it leaves the
   recall schedule as it was. *(progress-router.test, pages.test)*

## Learned

- A concept is **learned** when it is marked so or its walkthrough is finished.
  Learning sets the first recall to the next day, and never moves a date
  already set. `due` exists exactly when a concept is learned; a state from
  before 2026-12-23 always has one, so whoever had a recall history keeps it.
  *(progress-router.test, srs.test)*
- An exercise on a concept that is not learned counts as played and moves its
  mastery. It sets no recall date and counts no lapse. The same holds for an
  exercise played on the day a concept was learned: its first recall stays on
  the next day. *(progress-router.test; learn.test, every hall in one sitting)*
- **One recall a day.** The first result of a day on a learned concept moves its
  schedule, passed or not. Later ones that day count as played and move mastery,
  and leave the date, the interval and the lapses. *(one-recall.test)*
- Walkthroughs kept by the first version of the app name no concepts; they are
  settled once per store from the content. *(learn.test)*

## Daily queue

6. `buildToday`: overdue and due-today concepts only, most overdue first, hard
   cap 20, **pack-interleaved** round-robin. **A concept that was never learned
   is never in it.** *(srs.test)* Every page that calls a concept due asks the
   same `isDue`. *(learn.test, one store and five pages)*
   A quiz question is a recall card only when every concept it tests is
   learned; what it tests is its own `conceptIds`, or without them all of its
   quiz's. *(recall-cards.test)*
   One review shows at most three cards of a concept, two when a drill follows,
   and goes on from where the last one stopped: every card has its turn, and a
   note card and a quiz card are both there when both exist. The number of the
   recall round and the cards there are decide, nothing else: when more of the
   hall is learned the cards are counted off anew, so one may come up again
   sooner. *(recall-cards.test)*
   A **day** is the learner's own calendar day. Moments are stored in UTC and
   turned into a day only by `dayOf`; due dates and daily counts are days
   already and are never converted. *(local-day.test)*
7. Streaks count consecutive review days and forgive "haven't reviewed *yet*
   today". Counts from before 2026-12-24 stand under their UTC date, and a
   streak survives the change to local days. *(srs.test, local-day.test)*

## Progress store

- v2 store: sessions, concepts, append-only attempts (capped 500), daily
  counts. Export = full JSON; import validates structure (version 2, all
  four collections) and replaces — refusals carry a reason. *(structure
  validated in importProgress; exercised via smoke's report route)*
