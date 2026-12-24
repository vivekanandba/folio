# Plan 046 — Options that do not give the answer away

**Spec:** ./spec.md  **Status:** pilot in review; the rest waits for the owner

## The check

`tools/lint/options.ts` is pure, like `referential.ts`: questions in, a measure
and a list of misses out. `cli.ts` prints one line per kind, one for the whole
and one per pack. Its constant `FAIR_OPTIONS_BLOCK` is `false`; setting it to
`true` turns every miss into an error. That is the one line of the last pull
request. The test of the command reads the same constant and needs no edit.

## The rewriting, pack by pack

1. Read the note, then the question.
2. Rewrite all options together: one sentence pattern for the four, the reason
   in all of them or in none. Leave alone what is balanced already.
3. Do not aim for "never the longest", which is a hint as well.
4. Read the correct option and the explanation as one text: that is the back of
   its recall card, cut at 280 characters.
5. Blind pass: a reader without the notes gets the shuffled options and looks
   for hints. Rewrite what is found, and ask a new reader.

The blind readers of the pilot were language models that know these subjects.
They find hints well, but how many they answer correctly says little: without
the notes, and even without the prompts, they mostly know the answer.

Hints the length check cannot see, met in the pilot:

- the correct option is the only one of its kind (one task name among three
  gestures, one technical item among three business rules);
- it repeats a word of the prompt;
- it is the moderate half of a pair ("some" beside "everyone");
- a wrong option contradicts the prompt or itself.

## Order

Pilot, review, the other 36 packs, then the switch.
