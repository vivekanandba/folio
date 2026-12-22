# Batch, real time, and having both

> One is right and late. The other is quick and shallow.

> [!key] **Batch** collects everything and works through it on a schedule: deep, complete, hours old. **Real-time** handles events as they arrive: fresh, but it sees only the recent past. When you truly need both, the **lambda architecture** runs both paths and merges them when a question is asked.

## When is data "big"?

When it outgrows an ordinary application in one of three ways: too **much** of it (volume), too **many kinds** (variety), or arriving too **fast** (velocity).

## Two ways to work

| | **Batch** | **Real time** |
|---|---|---|
| Result is | Hours old | Seconds old |
| Sees | The entire history | Only recent events |
| Suits | Reports, search indexes, ratings, training models | Alerts, live prices, log monitoring |
| After a bug | Fix the code and run it again: the raw data is still there | Much harder to put right |

> [!tip] Batch's quiet superpower is the last row. Keep the **raw** data and any mistake in the processing can be undone.

## Lambda: both, then merge

Every event goes down two paths.

- **Batch layer** — keeps all the raw data and regularly rebuilds accurate views of it.
- **Speed layer** — covers the gap since the last batch run, quickly and approximately.
- **Serving layer** — answers questions by combining the two.



```viz
{"type": "annotated", "title": "Who answers this?", "prompt": "Tap each question.", "points": [{"label": "\"Clicks in the last five minutes\"", "value": 3, "note": "Speed layer. The batch run has not seen them yet."}, {"label": "\"Clicks in the last 24 hours\"", "value": 4, "note": "Both: batch views for the part already processed, speed views for the rest."}, {"label": "\"What led people to buy, this year?\"", "value": 3, "note": "Batch layer. It needs the long history and real computing."}]}
```

> [!warn] The price is writing the same logic **twice**, for two different engines, and keeping the two in step. Check first whether one path would do.

## Architect's move

- Ask how old the answer may be. "By tomorrow morning" is batch, and much cheaper.
- Choose lambda only when the same question needs both history and the last few minutes: comparing now with normal, for example.
- The speed layer is made of [windows](#/pack/sysarch-streams-2026/concept/stream-windows) and a [broker](#/pack/sysarch-data-2026/concept/message-brokers).


*(Personal study notes paraphrased from M. Pogrebinsky's course, §9. Not affiliated; for personal revision.)*
