# Plan 041 — Learn something new

**Spec:** ./spec.md  **Status:** draft (assumes the proposals in the spec's
open questions; revise after the owner's answers)

## Approach

Make "learned" the only door into the recall queue, and let Today's button lead
along the hall's route instead of into the queue. The queue stays a pure
function of the store; which hall and which stop come from code that exists.

Rejected: keeping new concepts in the queue but sorting them by the last hall.
It would let the learner choose and would still ask before teaching.

## Touched surface

- **Modify:** `src/srs.ts` (`buildToday`: no `new` status, no `NEW_PER_DAY`),
  `src/progress.ts` (`markConceptLearned` and a finished walkthrough: learned,
  first recall tomorrow; an exercise alone no longer schedules),
  `src/pages/today.ts`, `src/pages/review.ts` (copy for an empty queue).
- **Reuse:** `buildRoute` through the shared loader that specs/042 adds for the
  end of a session; the "last session's hall" rule already in `today.ts`.
- **Also:** `today.ts` takes the resume card's next stop from the order of the
  session files, not from the route. In every shipped hall the first stop
  agrees; later ones can differ. It moves to the shared loader here.

## Engine/data changes

No new field and no new store version: `learnedAt` exists. The rule for "in the
queue" is `learnedAt` is set, or `reviewCount > 0` in a store from before this
change. The two have to be told apart once exercises stop scheduling (question
2), so an exercise on an unlearned concept updates mastery without setting a due
date that the queue would read. How that is marked is settled with the answer.

## Verification plan

- `tests/srs.test.ts`: queue membership; an old store keeps its queue.
- `tests/progress-router.test.ts`: both ways of learning, first recall next day;
  an exercise alone.
- `tests/today.test.ts`: default hall, chosen hall, finished hall, first visit;
  the destination compared with the hall page's own over all halls.
- `specs/srs-scheduler.md`: the daily-queue invariant is rewritten.
- `npm run e2e`: Today at both widths and themes; its baselines are recaptured.

## Risks

1. A learner's queue shrinks after the update. The old-store test is written
   first, from an export of the present shape.
2. The queue is empty more often, so the review page's empty state becomes a
   main path. It has to lead on, not only say "all caught up".
3. The two themes' Today baselines change. They change once, in this PR.
