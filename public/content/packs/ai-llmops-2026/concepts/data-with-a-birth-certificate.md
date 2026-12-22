# Data with a birth certificate

> "Which data was this model trained on?" If the answer takes longer than a minute, there isn't one.

> [!key] Training data normally sits in a **data warehouse** and is far larger than your memory. So filter and join it **there**, and take out only what you need. Store the result as a file with a **name that says what it is and when it was made**, and never change it afterwards. A model and its data then belong together, and any result can be repeated.

## The way

**Warehouse** (filter, join) → **file** (training and test part) → **training**.

- **Filter where the data is.** `SELECT *` over the whole table fails, or costs a fortune.
- **Add the task.** "Answer this question about Python: …" is put before each question, in a **new column**. The original stays as it was.
- **Divide it,** 80 to 20 for example, with a fixed starting number for the random choice. Then it is the same division each time.



```viz
{"type": "annotated", "title": "Which file name helps you in a year?", "prompt": "Tap each.", "points": [{"label": "data_final_new2.jsonl", "value": 4, "note": "Nobody knows. You don’t either."}, {"label": "questions-python_20261222-1405.jsonl", "value": 1, "note": "What it is and when. And it sorts correctly."}, {"label": "questions-python_14-05-22-12-2026.jsonl", "value": 2, "note": "The same information, but it sorts by the time of day."}]}
```

> [!warn] Change **one or two** things for each trial. New data, a new prompt and new settings at once: it got better, and you don't know why.

> [!more] What else belongs on the certificate?
> The query with which the data was fetched, the number of rows, the date, and whether personal data was removed. The last one is easiest at this point and hardest once the model has been trained.

## Architect's move

- Year, month, day, hour, in this order and without colons. A small matter that spares years of searching.
- Test: can a colleague repeat last quarter's training from the notes alone?


*(Personal study notes paraphrased from 'LLMOps' (DeepLearning.AI × Google Cloud). The model tuned there has since been retired; the practices remain. Not affiliated; for personal revision.)*
