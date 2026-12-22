# From experiment to production line

> The first model took six weeks. The company wants five more, and the first one has just been retired by its provider.

> [!key] **LLMOps** means: the way from data to a running model is **written down and runs by itself**, so that it can be repeated. Prepare data, tune, evaluate, release, watch, and round again. **Automation** means nobody carries out the steps by hand. **Orchestration** means something knows which step comes when, and what to do if one fails.

| By hand | On the line |
|---|---|
| "Which data was that again?" | Every model knows its data and settings |
| A new provider model: six weeks | Change one setting, run again |
| Step 3 failed overnight | Step 3 is repeated; 1 and 2 stay |



```viz
{"type": "annotated", "title": "When is a production line worth it?", "prompt": "Tap each case.", "points": [{"label": "A single trial", "value": 1, "note": "Not yet. A notebook will do."}, {"label": "The same model again each quarter", "value": 4, "note": "Yes."}, {"label": "Five teams, five models", "value": 4, "note": "Yes, and one line for all of them."}]}
```

## The model isn't the application

An application also has a front end, the search for facts, several calls one after another, checks before and after. LLMOps looks after **one part of it**: the model and its renewal. Both need care, and they are mostly different people's work.

> [!warn] Providers retire models. The one the course tunes no longer exists. If you can't repeat your own way, you begin from nothing that day.

> [!more] How is a step built?
> Each step is a small program in its own container, with named inputs and outputs. The line only says in which order. So a step can be replaced or reused without touching the others, and you can take over a finished line from someone else and change only its settings.

## Architect's move

- First do everything once by hand. Then automate what you had to do **twice**.
- Pass on **where** the data is, not the data itself. Otherwise it has to fit into every step's memory.


*(Personal study notes paraphrased from 'LLMOps' (DeepLearning.AI × Google Cloud). The model tuned there has since been retired; the practices remain. Not affiliated; for personal revision.)*
