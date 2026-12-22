# What does a round cost?

> The data stays. The model commutes.

> [!key] In every round, every chosen client **downloads** the model and **uploads** its version. So: **traffic = model size × 2 × clients per round × rounds**. Four factors, and halving any of them halves the bill.



```viz
{"type": "what-if", "title": "The whole training run", "compute": "fedTraffic", "inputs": [{"key": "modelMB", "label": "Model size", "min": 1, "max": 500, "step": 1, "value": 50, "unit": "MB"}, {"key": "clients", "label": "Clients per round", "min": 1, "max": 1000, "step": 1, "value": 100}, {"key": "rounds", "label": "Rounds", "min": 1, "max": 500, "step": 1, "value": 100}], "output": {"label": "Total traffic", "unit": "GB", "decimals": 1}, "caption": "For the server. One phone that takes part in a single round moves only two model sizes."}
```

## Four ways to pay less

| Send less each time | Send less often |
|---|---|
| **Quantise:** fewer bits for each number | **Start from a trained model:** fewer rounds to go |
| **Sparsify:** only the numbers that changed much | **Train a little longer locally:** more progress per trip |

> [!warn] The last one has a limit you know from [the rounds](#/pack/ai-federated-2026/concept/federated-rounds): too long alone, and the clients drift apart. You save traffic and lose accuracy.

> [!more] Upload is the bottleneck
> On most home and mobile connections, uploading is far slower than downloading. So shrinking what clients **send back** is worth more than the formula suggests.

## Architect's move

- Work it out before you build: a 2 GB model and a million phones is not a plan.
- For phones, wait for wifi and a charger.
- The same tools serve elsewhere: [quantisation](#/pack/ai-vllm-inf-2026/concept/quantization).


*(Personal study notes paraphrased from 'Intro to Federated Learning' (DeepLearning.AI × Flower Labs). Not affiliated; for personal revision.)*
