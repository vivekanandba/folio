# Spec 046 — Options that do not give the answer away

**Status:** agreed; pilot approved by the owner on 2026-12-25; two packs of 38 rewritten
**Constitution check:** Art. III (the check and its tests come with the first
content). Art. VI (options are data; nothing in the app changes). Art. VIII (a
right answer should show what was learned, not what an answer looks like).

## Why

The correct option was the single longest in 290 of 342 quiz questions and 48 of
50 detective questions, on average 2.8 and 2.5 times as long as the wrong ones.
Often it was also the only one with a reason, beside options nobody would choose
("Neither", "Your telephone number"). Picking the longest passed nearly every
quiz. The app shuffles the options, which does not help against that.

## What

1. The options of a question are alike in length, detail, grammar and tone. The
   reasoning stands in the explanation (for a detective, in the debrief).
2. Every wrong option is a mistake a learner could make, and wrong according to
   the concept's note.
3. Every quiz question names the concepts it tests (`conceptIds`, specs/043).
4. The content check measures all this that can be measured, and reports it.

**Longest** means the single longest: an option that shares the first place with
another does not count, because length then does not tell them apart. The same
holds for the shortest. **Length** is the number of characters as displayed:
markdown marks and link targets are left out. **The average** is the mean over
the questions of "correct option / mean of its wrong options", so that every
question weighs the same.

The targets hold for quizzes, for detectives, for both together, and for every
pack with its two kinds counted together. A pack has at most four detective
questions, too few for a share of their own to say much.

## Limits

Only `choices`, `answerIndex`, explanations (debriefs) and the new `conceptIds`
change. No question is added or removed, its meaning and its correct answer
stay, and no note is edited. An answer that looks wrong against its note is
listed in the pull request, not silently changed.

## Not in scope

- Whether an option reads naturally, or gives itself away by its wording. No
  program can tell. A blind pass and the reviewer can (see the plan).
- The app, and other kinds with options (labs, calculators, decisions).

## Acceptance criteria — each line names its gate

- [x] The check measures, reports and names the packs that miss, on planted good
      and bad sets *(gate: tests/fair-options.test.ts)*
- [x] The two pilot packs meet the targets, each on its own and each kind on its
      own *(gate: tests/fair-options.test.ts)*
- [ ] The correct option is the single longest in at most 35% of questions
      *(gate: npm run lint:content; reported, not yet enforced)*
- [ ] It is the single shortest in at most 35% *(same gate)*
- [ ] On average it is 0.8 to 1.25 times as long as the wrong ones *(same gate)*
- [ ] Every quiz question has `conceptIds` *(same gate)*
- [ ] A miss fails the build *(gate: npm run lint:content, once
      `FAIR_OPTIONS_BLOCK` is true)*
