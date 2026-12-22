# Who writes the query?

> People have questions. Databases want SQL. Somebody has to translate.

> [!key] There are two ways. **The model writes the query itself:** it can answer nearly any question, and may get any of them wrong. **You write the queries** and the model only picks one and fills in the details: it can answer few questions, and those dependably. The more a wrong answer costs, the more you should write yourself.

| | Model writes | You write |
|---|---|---|
| Questions | Open | Only those planned for |
| Predictable | Less | More |
| Good for | An analyst exploring | An answer to customers |



```viz
{"type": "annotated", "title": "Which way?", "prompt": "Three questions. Tap each.", "points": [{"label": "\"How many orders today?\", 500 times a day", "value": 1, "note": "Your own query. Always the same, and checked once by you."}, {"label": "\"Is there something odd about the returns?\"", "value": 4, "note": "Let the model write. Nobody can foresee that."}, {"label": "One file, one afternoon", "value": 3, "note": "Let it write a small program over the file, in a sandbox."}]}
```

## The round trip

1. The question goes to the model, with the table names and columns.
2. It answers with a query, or with "call `count_orders`, date = today".
3. **Your code** runs it and gives back the rows.
4. The model turns the rows into a sentence.

The model never touches the database itself. See [from words to calls](#/pack/ai-tool-use-2026/concept/calling-functions).

> [!warn] Show the query along with the answer. Someone who knows SQL sees in ten seconds that "last month" was understood as "the last 30 days". Everyone else at least sees that there was something to understand.

> [!more] Why not teach the model the data?
> Data changes hourly. A trained model would know yesterday's figures, and couldn't say which. So leave it as it is and give it the rows with the question.

## Architect's move

- Collect the real questions for two weeks. The ten most frequent get queries of their own.
- Give column names that explain themselves, or a description. `amt_2` means nothing to a model either.


*(Personal study notes paraphrased from 'Building Your Own Database Agent' (DeepLearning.AI × Microsoft). Not affiliated; for personal revision.)*
