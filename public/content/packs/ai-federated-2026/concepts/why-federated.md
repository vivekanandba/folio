# The data can't come. So the model goes.

> The most useful data in the world is the data nobody may collect.

> [!key] Ordinary training gathers all data in one place. Often that is impossible: medical records, bank transactions, what you type on your phone. In **federated learning** the data stays where it is. The **model** travels to each place, learns a little there, and only what it learnt comes back.

## What a missing piece does to a model

The course splits a set of handwritten digits between three owners and takes three digits away from each. Each trains alone:

| Tested on | Each one alone | Trained together |
|---|---|---|
| All digits | 65–70% | 96% |
| The three digits it never saw | **0%** | about 95–97% |

Zero, not "a bit worse". A model that has never seen a 7 cannot answer "7", and worse, it says "1" or "9" **with confidence**. A gap in the data doesn't leave a gap in the answer.



```viz
{"type": "annotated", "title": "Why can’t they simply pool it?", "prompt": "Tap each reason.", "points": [{"label": "Law", "value": 4, "note": "Patient records or transactions must not leave the country, or the building."}, {"label": "Trust", "value": 3, "note": "Competitors would all gain, and none will hand over its customers."}, {"label": "Size", "value": 3, "note": "A factory’s cameras produce more in a day than its line can carry."}, {"label": "Decency", "value": 3, "note": "What people type on their phones is nobody else’s business."}]}
```

## Where it is used

- **One company, many countries:** detecting money laundering without moving transactions across borders.
- **One company, millions of devices:** a phone keyboard that learns from what everybody types without collecting the messages.
- **Many organisations:** hospitals training one early-warning model together.

> [!more] It isn't only about secrecy
> Sometimes nobody would object to sharing the data and it is simply **too much**. Then moving a model of 50 MB is easier than moving 50 terabytes.

## Architect's move

- Ask first why the data can't move. The answer (law, trust, size) decides what you need to protect.
- If it *can* move, train in the ordinary way. It is simpler and usually a little better.


*(Personal study notes paraphrased from 'Intro to Federated Learning' (DeepLearning.AI × Flower Labs). Not affiliated; for personal revision.)*
