# Twenty questions you trust

> Without a score, every change is an improvement.

> [!key] An evaluation answers two questions: **is it better than yesterday?** and **what is still wrong?** Twenty to a hundred good examples are enough to start: real questions with answers you have checked yourself. Few and right beats many and doubtful. Score by the cheapest method that is certain, and use a model as judge only for the rest.

## Which examples?

Take the **easiest ones that still fail**. They are the next step the system can manage. Examples that always succeed teach you nothing, and impossible ones tell you nothing about progress. When you pass 90% on this set, make a harder one: the score falls, and the climb begins again.

## Scoring, cheapest first

1. **Does it run?** Certain, free.
2. **Is the result exactly the expected one?** Certain, free.
3. **Does it mean the same?** Columns in another order, "42" or "forty-two". A model as judge, **with its reasons first** and then a clear yes or no.



```viz
{"type": "annotated", "title": "How sure can you be with 20 questions?", "prompt": "Each question is worth 5 points. Tap each jump.", "points": [{"label": "30% → 75%", "value": 4, "note": "6 right, then 15. That is real."}, {"label": "75% → 80%", "value": 1, "note": "One question more. It could be chance."}]}
```

> [!warn] **Keep test and training apart.** If the examples you train on also appear in the test, you are measuring memory. The score looks wonderful and the first new question shows the truth.

> [!more] Decide beforehand when it is good enough
> The bar rises as you climb, and nothing ever ships. Write down the figure before you start. It depends on what an error costs: a draft for an expert can be wrong more often than a number that goes straight to a customer.

## Architect's move

- Save every run with its date and settings. "Which version was that?" is a painful question.
- Sit next to somebody who recognises a wrong answer at sight.
- The same craft for search: [the RAG triad](#/pack/ai-rag-2026/concept/rag-triad).


*(Personal study notes paraphrased from 'Improving Accuracy of LLM Applications' (DeepLearning.AI × Lamini × Meta). Lamini sells the tuning method the course recommends; its figures are quoted as its own. Not affiliated; for personal revision.)*
