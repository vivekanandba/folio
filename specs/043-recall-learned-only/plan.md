# Plan 043 — Recall asks only about what was learned

**Spec:** ./spec.md  **Status:** executed

`QuizQuestion.conceptIds` is optional. `cardsFromQuiz` takes a `learned`
question from its caller, so the card code stays free of storage; the review
page answers it with `isLearned`, the rule every page uses. The linter checks
the tag against the quiz's own list, and the authoring schema asks for it, so a
new pack arrives tagged.
