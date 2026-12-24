# Spec 044 — Shorter reviews, and every card gets its turn

**Status:** agreed (owner's brief of 2026-12-24, task 2)
**Constitution check:** Art. III (queue invariant and tests in the same PR).

## Why

A review showed up to eight cards of each concept, up to twenty concepts: about
156 cards on a full day. They were always the first eight, so 177 of the 342
quiz questions could never come up.

## What

1. A review shows at most three cards of a concept, and two when a drill follows.
2. The next review of the concept goes on with the cards after those. Once all
   have been asked, it starts again.
3. When a concept has both note cards and quiz cards, each review has at least
   one of each.
4. Which cards come depends only on the cards the concept has by then and on how
   many times it has been recalled. Exercises played in between change nothing.
   When more of the hall is learned there are more cards, and one may come up
   again before its turn; none is left out. A review that is left half-way asks the same cards again.

## Not in scope

How a round is graded, the number of concepts in a day, and choosing cards by
how well they went: the grade belongs to the concept, not to a card.

## Acceptance criteria — each line names its gate

- [x] Every card of every shipped concept comes up over successive reviews, at
      two and at three cards *(gate: tests/recall-cards.test.ts)*
- [x] One of each kind when both exist; never the same card twice in a review
      *(gate: tests/recall-cards.test.ts)*
- [x] The review page: three cards, two before a drill, other ones the next time
      *(gate: tests/recall-cards.test.ts)*
