# Spec 043 — Recall asks only about what was learned

**Status:** agreed (owner's brief of 2026-12-24, task 1)
**Constitution check:** Art. III (content contract, queue invariant and tests in
the same PR); Art. VIII (a recall card asks about something the learner has met).

## Why

Specs/041 keeps unlearned concepts out of the queue, but not out of the cards.
Every question of a quiz became a card for every concept the quiz lists, and 36
of the 40 quizzes list several. With only "Four gates" learned, its review asked
what robots.txt protects, which the next concept teaches.

## What

1. A quiz question can say which of its quiz's concepts it tests.
2. Such a question is a recall card for those concepts only, and only once all
   of them are learned.
3. A question that does not say so may test anything in its quiz. It is a card
   only once all the quiz's concepts are learned.
4. Naming a concept the quiz does not list is an error in the content check.

The quiz itself is unchanged: it still asks every question.

## Not in scope

- Tagging the questions. That is content work, done separately. Until then
  rule 3 applies to the 36 quizzes, so their questions wait longer than they
  will once tagged. The cards made from the note are there from the first day.
- How many cards a review shows (task 2).

## Acceptance criteria — each line names its gate

- [x] Tagged, untagged and single-concept quizzes *(gate: tests/recall-cards.test.ts)*
- [x] The review page asks nothing unlearned: "Four gates" alone, from the
      shipped pack *(gate: tests/recall-cards.test.ts)*
- [x] An unknown, repeated or empty tag is refused *(gate: tests/recall-cards.test.ts, on the linter)*
