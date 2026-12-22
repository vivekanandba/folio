# What a review is for

> "Looks good to me", after forty seconds and 900 lines.

> [!key] A review looks at a **change before it is merged**. It asks four things: is it **correct**, will the next person **understand** it, does it **spread knowledge**, does it carry a **risk**? AI writes code faster than people can read it. So a machine makes the first pass, and people spend their attention where judgement is needed. The decision stays with a person.

| | Good at | Limits |
|---|---|---|
| **Person** | Knows the business, sees what isn't there, takes responsibility | About 400 lines an hour before attention flags |
| **Machine** | Reads everything, never gets tired, knows many patterns | Knows only what you give it; can be confidently wrong |

## Two ways it goes wrong

**Rubber-stamping:** approving without reading, because there is too much. **Comprehension debt:** the program runs and nobody knows any more how. The second one creeps up on you and is expensive: it falls due on the day something breaks.



```viz
{"type": "annotated", "title": "Which of the four is it?", "prompt": "Four remarks. Tap each.", "points": [{"label": "The new field breaks old records", "value": 4, "note": "Correctness."}, {"label": "One file with 500 lines and five jobs", "value": 2, "note": "Understandable for the next person."}, {"label": "\"We put server calls into hooks, here is why\"", "value": 2, "note": "Spreading knowledge."}, {"label": "User input pasted straight into a query", "value": 4, "note": "Risk."}]}
```

> [!warn] A review isn't a test. It looks at the **change**; whether the feature does what customers need is shown by testing and trying.

> [!more] What only people see
> "This does exactly what the ticket says, and the ticket is wrong." "We tried that two years ago." "Do we need this at all?" No machine reviewer asks such questions unless someone has written the answer down for it.

## Architect's move

- Keep changes small. No reviewer, human or not, is good at 900 lines.
- What a formatter or a type checker can find is no work for a review.


*(Personal study notes paraphrased from 'AI Code Review' (DeepLearning.AI × Qodo). The course is taught by the maker of a review tool; its measurements are small and quoted as its own. Not affiliated; for personal revision.)*
