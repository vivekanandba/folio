# Round by round

> Everyone practises at home; the coach averages the notes.

> [!key] A **server** holds the shared model and no training data. In each **round** it sends the model to some **clients**. Each trains it briefly on its own data and sends the changed model back. The server **averages** them, giving more weight to clients with more examples, and starts the next round. That averaging is called **FedAvg**.

## Why "briefly"?

A client could train until its model is perfect for its own data. Then a hundred models would have drifted in a hundred directions, and their average would suit nobody. So: one or a few passes, then compare notes.

| Dial | Turn it up and… |
|---|---|
| **Local passes** | Fewer rounds needed; the models drift apart |
| **Clients per round** | A steadier average; more traffic, and less and less extra benefit |
| **Rounds** | Better, up to a point; every round costs time and traffic |



```viz
{"type": "annotated", "title": "Weighted average: 3 clients", "prompt": "One number of the model, three opinions. Tap each.", "points": [{"label": "Hospital A: 6,000 patients, value 0.9", "value": 4, "note": "Weight 60%"}, {"label": "Hospital B: 3,000 patients, value 0.6", "value": 3, "note": "Weight 30%"}, {"label": "Hospital C: 1,000 patients, value 0.1", "value": 1, "note": "Weight 10%"}, {"label": "Together", "value": 3, "note": "0.9 × 0.6 + 0.6 × 0.3 + 0.1 × 0.1 = 0.73"}]}
```

> [!warn] **The larger client speaks louder.** If hospital C treats a rare group of patients, the shared model may serve them badly and the average score won't show it. Measure for **each client**, not only overall.

> [!more] The awkward reality: everyone is different
> In the textbook, every client has a fair sample. In life, one hospital sees children and the next sees athletes. This unevenness is the central difficulty of the field. It makes training slower and the result less fair, and there are other ways of combining that deal with it better than a plain average.

## Architect's move

- A few clients (hospitals): take all of them every round. Millions (phones): a random few hundred.
- Expect absences. Phones go offline; a round must not wait for everyone.


*(Personal study notes paraphrased from 'Intro to Federated Learning' (DeepLearning.AI × Flower Labs). Not affiliated; for personal revision.)*
