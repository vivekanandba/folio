# Spec 041 — Learn something new

**Status:** draft — waiting for the owner's approval; nothing is implemented
**Constitution check:** Art. III (the daily queue changes: invariant and tests
in the same PR); Art. VII (existing progress must keep every recall it has
earned); Art. VIII (a recall card asks about something the learner has met).

## Why (the learner's problem)

"Learn something new" on Today opens recall cards for concepts the learner has
never read. They are taken in catalog order, four a day, so it always begins
with the first finance hall, and there is no way to choose another.

Asking first and teaching later is the wrong way round, and it does harm: the
learner grades themselves "Again" on something they were never told, and the
scheduler records a lapse for it.

The right path exists: on a concept page it is Learn, Practice, Review.

## What (user-visible behavior)

1. When nothing is due, Today's button reads "Learn something new" and opens a
   choice of halls. When something is due, the button stays "Start the
   review", and "Learn something new" is a second, quieter link.
2. The choice starts on the hall the learner last worked in. Another hall is
   one tap away. A learner with no history starts on the first hall.
3. Choosing a hall opens its next stop, the one the hall page offers.
   **If that stop's concept has not been learned yet, and the stop is not a
   walkthrough, the concept page opens instead** (see question 1).
4. A hall whose stops are all played is marked as finished, and opens its page.
5. A concept enters the recall queue once it has been **learned**: its
   walkthrough was finished, or "Mark as learned" was pressed. Its first recall
   is due the next day.
6. Today's review holds due and overdue concepts only. With none, it says so
   and offers "Learn something new".
7. Nobody loses anything: a concept with a recall history from before this
   change stays in the queue on its present date, learned or not.

## What the content looks like today (measured on bcb07f4)

| | |
|---|---|
| Halls | 38 |
| Concepts | 172 |
| Concepts with no walkthrough | 14 |
| Concepts whose first stop is an exercise, not a walkthrough | 34 (those 14 among them) |
| Halls whose very first stop is an exercise | 1: `finance-mfi-2026-07`, a detective case |

The hall that a new learner would be given by default is that last one. So
"open the next stop" alone would still test an unread concept.

## Not in scope

- Syncing progress between devices.
- Changing sessions, their mix or any pack content.
- The Floor and the visual design. The hall choice uses parts that exist.
- A daily limit on new concepts. The learner chooses what to open, so there is
  nothing left to ration.

## Acceptance criteria — each line names its gate

- [ ] The queue never holds a concept that was not learned and has no recall
      history *(gate: tests/srs.test.ts)*
- [ ] Finishing a walkthrough, and marking as learned, each put the first
      recall on the next day *(gate: tests/progress-router.test.ts)*
- [ ] A store from before the change keeps the same due concepts on the same
      dates *(gate: tests/srs.test.ts, with a store of the old shape)*
- [ ] "Learn something new" starts on the last hall worked in, and a chosen
      hall leads where the hall page's own "Next" leads, or to the concept page
      under rule 3 *(gate: tests/today.test.ts, over every shipped hall)*
- [ ] With nothing due, the review page offers no cards
      *(gate: tests/review-empty.test.ts)*
- [ ] Today and the hall choice read at 390px and 1280px in both themes, with
      no sideways scrolling *(gate: npm run e2e)*

## Open questions

These need the owner's answer before the plan is final. Each has a proposal.

1. **A next stop that is an exercise on an unread concept.** Proposal: open the
   concept page first, as in rule 3. The alternative is to open the exercise
   anyway: simpler, and in 34 concepts it repeats the problem this spec is
   about.
2. **An exercise finished on a concept that was never marked as learned.** Today
   every finished session puts all its concepts into the queue, a closing quiz
   all of them at once. The brief says only learning does. Proposal: follow the
   brief. The exercise still counts as played and still moves mastery, but the
   concept waits for "learned". The price: whoever only plays exercises gets no
   recalls. The alternative is that passing an exercise also counts as learned.
3. **"The hall last worked on."** The brief names `lastPackId`. That field is
   also moved by review cards, so after a mixed review it names whichever hall
   the last card came from. Today's "Where you stopped" card already avoids it
   and takes the hall of the last session played. Proposal: use that same rule
   here, and `lastPackId` only when no session was ever played.
4. **How the choice looks.** Proposal: a small panel on Today with the last hall
   as the main button and "Choose another hall" leading to the Halls page. The
   alternative is a list of all 38 halls on Today, which is long on a phone.
