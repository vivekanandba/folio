# Plan 041 — Learn something new

**Spec:** ./spec.md  **Status:** done. As built, `src/learn.ts` holds the hall,
the next step and the settling of old walkthroughs, and `tests/learn.test.ts`
most of the gates

## Approach

Make "learned" the only door into the recall queue, and let Today's button lead
along the hall's route instead of into the queue. The queue stays a pure
function of the store; which hall and which stop come from code that exists.

Rejected: keeping new concepts in the queue but sorting them by the last hall.
It would let the learner choose and would still ask before teaching.

## Touched surface

- **Modify:** `src/srs.ts` (`buildToday`: no `new` status, no `NEW_PER_DAY`; one
  `isDue(state)` that everything asks), `src/progress.ts` (one `isLearned`; both
  ways of learning set the first recall to tomorrow and never move a later one;
  an exercise alone sets none; "Mark as learned" records its hall and time for
  question 3; the v1 migration gives finished walkthroughs a first recall), `src/pages/today.ts`, `src/pages/review.ts`
  (the empty state), `src/pages/concept.ts` (the rail shows "Learned" after a
  walkthrough; the way on to the stop that led here).
- **Print the date itself** (`report.ts`, `concept.ts`, `pack.ts`): each needs
  words for a concept without one, or it would read "due undefined".
- **Read `due` or `reviewCount` on their own today, and must ask `isDue`:**
  `today.ts` (heading and counts), `pack.ts` ("next <date>"), `concept.ts` ("Next
  due"), `report.ts`, `floor.ts` (the pulse, and its "Start a review" button,
  which would open an empty review). On the Floor only that condition changes.
- **Reuse:** the shared route loader of specs/042; the "last session's hall"
  rule already in `today.ts`.
- **Also:** `today.ts` takes the resume card's next stop from the order of the
  session files, not from the route. The first stop agrees in every shipped
  hall; later ones differ in 14. It moves to the shared loader here.
- **Pinned to the old behaviour, to be rewritten:** `tests/srs.test.ts`
  ("buildToday: overdue first, new capped…") and `tests/today.test.ts` ("a first
  visit…").

**Depends on** two changes of the same day: a walkthrough reports 0 of 0 and
counts as finished (without it "first recall tomorrow" would be a lapse), and
specs/042.

## Engine/data changes

An exercise on an unlearned concept must leave a mark (mastery, attempts) and no
recall date. `due` is a required string today, and `reviewCount` rises with every
exercise, so neither can carry the difference. Proposal: `due` becomes optional,
and a state without it is not in the queue. Every state in an old store has a
`due`, so old stores need no migration, keep their queue exactly, and the store
version stays 2. A backup from after the change, read by an older version of the
app, would leave such a concept out of the queue, but its report page would
print "due undefined".

Walkthroughs from the first version of the app carry no concept ids, so the
store cannot settle them alone: `src/learn.ts` reads the ids from the content,
once per store (`walkthroughsSettled`, optional, no version change).

## Verification plan

- `tests/srs.test.ts`: queue membership; an old store keeps its queue.
- `tests/progress-router.test.ts`: both ways of learning, first recall next day,
  a second time; an exercise alone; an old store's walkthroughs.
- `tests/today.test.ts`: default hall, chosen hall, first visit; every shipped
  hall walked from empty to finished by following the offer.
- `tests/pages.test.ts`: one store, five pages, one answer to "is it due".
- `specs/srs-scheduler.md`: the daily-queue invariant is rewritten.
- `npm run e2e`: Today at both widths and themes; its baselines are recaptured.

## Risks

1. A learner's queue shrinks after the update. The old-store test is written
   first, from an export of the present shape.
2. The queue is empty more often, so the review page's empty state becomes a
   main path. It has to lead on, not only say "all caught up".
3. The two themes' Today baselines change. They change once, in this PR.
