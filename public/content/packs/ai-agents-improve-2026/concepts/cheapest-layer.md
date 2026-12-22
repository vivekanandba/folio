# Change the cheapest thing that works

> Don't retrain the pilot because the map was wrong.

> [!key] An agent can be improved in three layers. **Instructions and skills:** cheap, readable, changed in minutes. **What it finds:** better search, a graph, better documents. **The model's weights:** expensive, slow, hard to undo. Find out **which layer failed** and start with the cheapest that could fix it.

| You see | The fault is in | Change |
|---|---|---|
| It does the steps wrongly, or in a clumsy order | Behaviour | Instructions, a skill |
| It works on the wrong files or facts | Retrieval | Search, graph, documents |
| **Right material, right instructions, still wrong** | The model | Another model, or fine-tuning |

## If it does have to be the weights

You don't rewrite the model. A small **adapter** is trained beside it (see [when to tune](#/pack/ai-llm-accuracy-2026/concept/when-to-tune)) and can be loaded when needed. A **router** decides for each request: a warm tone for the unhappy customer, the plain model for the technical question.



```viz
{"type": "annotated", "title": "How much should you train?", "prompt": "Tap each.", "points": [{"label": "Too little", "value": 1, "note": "The behaviour doesn’t stick."}, {"label": "Just enough", "value": 4, "note": "The new manner, with everything else as before."}, {"label": "Too much", "value": 1, "note": "It forgets what it could do. That is called catastrophic forgetting."}]}
```

> [!warn] Weights are a poor place for **facts**. They can't be looked up, corrected or deleted there. Use them for manner: tone, format, when to decline.

> [!more] What can you still explain?
> A changed instruction can be read by anybody: "since March it asks before it deletes". A changed weight can't. If you have to be able to say why the system behaves as it does, that is one more reason to stay in the upper layers as long as you can.

## Architect's move

- Before every change write one sentence: "I believe the fault is in …, because …".
- Keep one set of test tasks for all layers, or you can't compare them.


*(Personal study notes paraphrased from 'Building Adaptive AI Agents' (Oracle), DeepLearning.AI. Not affiliated; for personal revision.)*
