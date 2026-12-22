# The data stayed home. The secrets may not have.

> A model update is a footprint. Someone can work out who was walking.

> [!key] Federated learning keeps the **raw data** at home. That is less exposure, not privacy. The updates that travel were made *from* the data and can give it away. Two additions close most of the gap: **secure aggregation** (the server sees only the sum) and **differential privacy** (noise, so that no single person makes a visible difference).

## Three attacks

| Question the attacker answers | Called |
|---|---|
| *Was this person in the data?* | Membership inference |
| *What is true of the people in it?* | Attribute inference |
| *What did the original look like?* | Reconstruction |

The third is no theory: researchers have rebuilt recognisable faces from updates.

## Hiding in the crowd

**Differential privacy** has two steps. **Clip:** limit how strongly any one contribution can change the model. **Add noise:** just enough to hide a contribution of that size. Afterwards, the model is practically the same whether you were in the data or not.

| | **Noise added by the server** | **Noise added by each client** |
|---|---|---|
| You must trust | The server | Nobody |
| Noise needed | Less | More |
| Accuracy | Better | Worse |



```viz
{"type": "annotated", "title": "Who must be trusted with what?", "prompt": "Each step adds protection. Tap them.", "points": [{"label": "Plain federated learning", "value": 2, "note": "The server sees every single update."}, {"label": "+ secure aggregation", "value": 3, "note": "The server sees only the sum. The finished model may still give something away."}, {"label": "+ differential privacy", "value": 4, "note": "With enough noise, even the finished model says little about any one person. Accuracy pays for it."}]}
```

> [!warn] "We use federated learning, so it is private" is a wrong sentence. Ask: who sees the individual updates? Is anything clipped and noised? How much?

> [!more] There is no free privacy
> More noise means more protection and a less accurate model. How much is right is not a technical question. It depends on what could happen to a person if it leaked.

## Architect's move

- Name the attacker first: a curious server, another client, or somebody who gets hold of the final model?
- Use both additions together when the data is about people.


*(Personal study notes paraphrased from 'Intro to Federated Learning' (DeepLearning.AI × Flower Labs). Not affiliated; for personal revision.)*
