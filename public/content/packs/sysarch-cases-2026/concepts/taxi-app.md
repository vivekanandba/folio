# The taxi app: who is near?

> Two million drivers, all moving. You want the closest three. Now.

> [!key] Measuring the distance to every driver is hopeless. So divide the map into **cells**, each with a short name, and keep a list for each cell: who is in it at the moment? To find drivers, look in **your cell and the ones around it**, and only there calculate exactly. The names work like postcodes: the longer, the smaller the area (**geohash**).

## Why the neighbours too?

You're standing at the edge of your cell. The nearest driver is ten metres away, across the line. Anyone who looks only in their own cell misses them.



```viz
{"type": "annotated", "title": "How large should the cell be?", "prompt": "Tap each size.", "points": [{"label": "A whole city", "value": 4, "note": "One cell, thousands of drivers: back to measuring everything."}, {"label": "About a kilometre", "value": 1, "note": "A handful of drivers in nine cells. That is what you want."}, {"label": "Ten metres", "value": 4, "note": "Hundreds of empty cells until one is found."}]}
```

## Near isn't quickly there

500 metres as the crow flies, with a river in between. So first choose a few by **distance** (cheap), then calculate the real **travel time** for those (expensive). Coarse, then fine: the same as with [search and rerank](#/pack/ai-rag-2026/concept/rag-pipeline).

## Which driver has already been asked?

A **Bloom filter** answers in a tiny space: "**definitely not**" or "**perhaps**". It never overlooks anybody, but now and then it suspects someone wrongly. Here that's harmless: one driver too many is skipped.



```viz
{"type": "what-if", "title": "How often does it suspect wrongly?", "compute": "bloomMaybe", "inputs": [{"key": "bits", "label": "Bits per entry", "min": 2, "max": 20, "step": 1, "value": 8}, {"key": "hashes", "label": "Marks per entry", "min": 1, "max": 12, "step": 1, "value": 4}], "output": {"label": "Wrong \"perhaps\"", "unit": "%", "decimals": 2}, "caption": "More bits always help. More marks help up to a point; then the filter is full of marks."}
```

> [!warn] Where a free driver **is** right now doesn't need to be kept safe: in a few seconds there's a new position. That a trip was **ordered and paid for** does, and so does the track of a trip under way: the fare comes from it. Don't put both into the same store with the same care.

> [!more] A trip as a list of events
> Ordered, accepted, picked up, arrived, paid. If you keep the events instead of only the last state, you can always say how it came about, and that is worth a lot in a dispute about the fare.

## Architect's move

- For "what's near?" always: first cells, then distance, then the true cost.
- Ask what's bad about a wrong answer. If "perhaps" is harmless, you can save a great deal.


*(Personal study notes paraphrased from 'Software Architecture & System Design: Practical Case Studies' (Michael Pogrebinsky, Udemy). Not affiliated; for personal revision.)*
