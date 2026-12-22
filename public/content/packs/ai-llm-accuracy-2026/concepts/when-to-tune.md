# When to tune the model itself

> Prompting tells it. Retrieval shows it. Tuning teaches it.

> [!key] Go up the ladder one step at a time: **better prompt**, then **retrieval**, then **fine-tuning**. Tuning changes the model's weights with your examples. It teaches **behaviour**: a format, a tone, a way of doing things. For facts that change, retrieval is better, because you can't un-teach yesterday's price.

| Step | Good for | Cost of a change |
|---|---|---|
| **Prompt** | Instructions, a few examples | Seconds |
| **Retrieval** | Many facts, or facts that change | Update a document |
| **Fine-tuning** | Behaviour, format, a narrow task done often | A training run, and new tests |

## Why it is affordable

You don't retrain billions of weights. **LoRA** leaves them alone and trains a small add-on beside them. Afterwards the two can be merged, and the model answers as quickly as before.



```viz
{"type": "what-if", "title": "How small is the add-on?", "compute": "loraShare", "inputs": [{"key": "width", "label": "Width of the weight matrix", "min": 512, "max": 8192, "step": 512, "value": 4096}, {"key": "rank", "label": "Rank of the add-on", "min": 1, "max": 128, "step": 1, "value": 32}], "output": {"label": "Trained, compared with the full matrix", "unit": "%", "decimals": 2}, "caption": "A square matrix of width w has w² numbers. The add-on is two thin strips: 2 × w × rank."}
```

## Can it learn facts by heart?

Ordinary tuning lowers the **average** error, so it doesn't reliably remove false facts. The course presents "memory tuning", which pushes the error on chosen facts to nearly zero, and reports about 95% where prompting reached 26% and retrieval 50%.

> [!warn] Those figures come from the company that sells the method, on a task it chose. Take the idea (average error is not the same as exact facts) and test the numbers yourself.

> [!more] What tuning costs afterwards
> The tuned model is now yours to look after. When a better base model appears next month, you start again: data, training, tests. That is why the **data and the evaluation** are the real asset. They can be used again; the weights can't.

## Architect's move

- Don't tune before you have a test set. You wouldn't know whether it helped.
- Write down which error the tuning is meant to remove.


*(Personal study notes paraphrased from 'Improving Accuracy of LLM Applications' (DeepLearning.AI × Lamini × Meta). Lamini sells the tuning method the course recommends; its figures are quoted as its own. Not affiliated; for personal revision.)*
