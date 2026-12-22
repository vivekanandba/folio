# You have more data than you think

> The question is rarely "do we have data?". It is "is it in the right form?"

> [!key] For training you need pairs: a question and the right answer. If a person with unlimited time could work out the answers from your material, a model can help you **write the pairs**. Generate many, **filter hard**, read a sample yourself, train, look at the errors, and generate more **of exactly those**.

## Work backwards

You want question → query. It is easier the other way round: let the model vary **known queries**, then ask *"which question does this answer?"*. The query can be run, so you know it is valid. The question only has to be worded.

## Filter, because generating is easy

- Throw out what doesn't run, and what returns nothing.
- Throw out known nonsense, such as an average over a column of text.
- Then **read some**. In the course, an example labelled "75th percentile salary" calculated something about height. No automatic filter found it.

> [!warn] The model learns your mistakes just as diligently as your intentions. Ten wrong examples about percentiles teach it to get percentiles wrong.

## The loop that does the work



```viz
{"type": "annotated", "title": "Accuracy in the course, over ten versions", "prompt": "Tap each point. The vendor’s own figures.", "points": [{"label": "Before tuning", "value": 1, "note": "30%"}, {"label": "Fifth version", "value": 3, "note": "75%"}, {"label": "Tenth version", "value": 4, "note": "95%, and between them mostly work on the data, not on the training."}]}
```

Balance matters. After many examples of "the highest…", the model sorted **everything** downwards. One or two examples of "the lowest…" put it right.

> [!more] Expect 10 to 30 rounds
> And each further step costs more than the one before. From 30% to 75% you repair categories of errors. From 95% to 98% you repair single cases. Which is why [a finish line](#/pack/ai-llm-accuracy-2026/concept/measuring-accuracy) belongs in the plan.

## Architect's move

- Spend the first day reading errors, not tuning settings.
- Add corrected errors to the training set, and *different* examples of the same kind to the test.


*(Personal study notes paraphrased from 'Improving Accuracy of LLM Applications' (DeepLearning.AI × Lamini × Meta). Lamini sells the tuning method the course recommends; its figures are quoted as its own. Not affiliated; for personal revision.)*
