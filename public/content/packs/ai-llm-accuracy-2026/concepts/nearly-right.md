# Nearly right is wrong

> "1970" for "1981" is worse than "cat". You would notice "cat".

> [!key] A language model picks a **likely** next word. For a greeting that is perfect: "hi" and "hello" both do. For a **fact** (a year, a price, a column name) the likely neighbours of the truth are wrong, and look just like it. Models are trained to be good **on average**, and facts need them to be exact in one place.

## Two kinds of wrong

The course's example is a model that writes database queries.

- **Invalid:** the query doesn't run. It uses a function that this database lacks, or a column that doesn't exist. Annoying, and obvious.
- **Valid and wrong:** it runs and returns a clean, false number. Salaries are stored as text, "$9,945,830". Sorted as if they were numbers, they put the wrong player on top.



```viz
{"type": "annotated", "title": "Which mistake is more dangerous?", "prompt": "Tap each result.", "points": [{"label": "Error message", "value": 1, "note": "Everybody sees that something is wrong."}, {"label": "Empty result", "value": 2, "note": "Suspicious. Someone will ask."}, {"label": "A plausible number", "value": 4, "note": "It goes into the presentation."}]}
```

> [!warn] So count two figures separately: how many answers are **valid**, and how many are **correct**. In the course the base model had 55% valid and 30% correct. A single "success rate" of 55% would have hidden more than a third of the failures: 25 of every 70.

## Tell it what it can't know

The cheapest improvement is in the prompt: put the **schema** there, with **examples of the values**. In the course, taking the examples out made the answers measurably worse. Not "SALARY: text", but "SALARY: text, e.g. $9,945,830; missing values are --". Nobody could guess that.

> [!more] Would a person get it right?
> The best test of whether the model has a chance: give a careful colleague the same prompt and nothing else. If they would have to ask, so would the model, but it doesn't ask. It guesses.

## Architect's move

- Look for the silent errors: run the query, compare with a known answer.
- Start with the prompt. Then [measure](#/pack/ai-llm-accuracy-2026/concept/measuring-accuracy), before anything else.


*(Personal study notes paraphrased from 'Improving Accuracy of LLM Applications' (DeepLearning.AI × Lamini × Meta). Lamini sells the tuning method the course recommends; its figures are quoted as its own. Not affiliated; for personal revision.)*
