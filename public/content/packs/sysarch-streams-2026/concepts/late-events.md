# Late events: which clock, and how long to wait

> The phone was in a tunnel. The purchase happened at 0:57 and arrives at 1:11.

> [!key] An event has more than one time: when it **happened** (event time), when it **arrived**, and when it was **processed**. Choose which one your windows use. If it is event time, some events will arrive after their window should have closed, and you must choose: **drop** them, wait a fixed **grace period**, or use a **watermark**.

## Which clock?

- **Event time** when the answer must describe what really happened: trades per minute, sales per day.
- **Arrival time** when only the present matters: a rate limiter protects the server from requests as they arrive.

## Three answers to "too late"

| | The window stays open until | Notice |
|---|---|---|
| **Drop** | Its end | Simple; loses data silently |
| **Grace period** | Its end **plus a delay on the clock on the wall** | Easy to reason about; how long is a guess |
| **Watermark** | An event from **its end plus a margin, or later,** has been seen | Follows the data's own clock; how long that takes is hard to predict |

A watermark of ten seconds says: *"the newest event I have seen happened at time T, so I believe everything before T − 10 s has arrived."* The window ending at 1:00 stays open while T − 10 s is before 1:00.

## Same event, two verdicts

The window covers 0:00 to 1:00. A trade that **happened** at 0:57 **arrives** at 1:11. The newest trade seen so far happened at 1:01.



```viz
{"type": "annotated", "title": "Is the 0:57 trade counted?", "prompt": "Tap each policy.", "points": [{"label": "Drop", "value": 1, "note": "No. The window closed at 1:00."}, {"label": "Grace: 10 s", "value": 1, "note": "No. The window closed for good at 1:10, and the trade arrived at 1:11."}, {"label": "Watermark: 10 s", "value": 4, "note": "Yes. 1:01 − 10 s = 0:51, which is before 1:00, so the window is still open."}]}
```

Ten seconds each, opposite results. The grace period asks *what time is it now?* The watermark asks *how far has the data got?*

> [!warn] A watermark only moves when events arrive. If the stream goes quiet, windows can stay open much longer than you expect.

> [!more] Nothing makes lateness go away
> Every option trades completeness against delay. If you need a fast answer *and* a complete one, publish the fast one now and correct it later. That idea, made large, is the [lambda architecture](#/pack/sysarch-streams-2026/concept/batch-and-lambda).

## Architect's move

- Record the event time in the event itself, at the source.
- Measure how late events really are before you choose a number.
- Count what you drop. A silent loss is the worst kind.


*(Personal study notes paraphrased from M. Pogrebinsky's course, §8. Not affiliated; for personal revision.)*
