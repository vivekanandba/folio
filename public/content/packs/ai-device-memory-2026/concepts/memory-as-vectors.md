# Memories as points on a map

> Teaching it your mug doesn't change the model. It adds a point to a map.

> [!key] An **embedding model** turns a note, a voice recording or a photo into a list of numbers, placed so that similar things lie close together. Store it with some **details** (when, where, what kind) and you have a memory. To remember, turn the question into a point as well and take the **nearest** ones. No training, no language model, no network.

## The life of a memory

**Capture → encode → store → recall → forget.**

| | Text | Speech | Photo |
|---|---|---|---|
| How it becomes a point | A text model | First written down, then as text | A model that has learnt pictures **and** words together |
| So you can search | By meaning | By meaning | **With words**: "a red bicycle" finds the photo |

Speech isn't stored as sound. The recording is transcribed and the text is kept, so a spoken and a typed question take the same path.



```viz
{"type": "annotated", "title": "Why is it found?", "prompt": "Tap each memory.", "points": [{"label": "Note: \"Had ramen downtown\"", "value": 4, "note": "Question: \"What did I eat for lunch?\" No shared word, the same meaning."}, {"label": "Photo of a red bicycle", "value": 4, "note": "Question: \"red bicycle\". Picture and words lie on one map."}, {"label": "Note: \"Park was lovely\"", "value": 2, "note": "Question: \"Where did I park the bike?\" A shared word, another meaning. Close, and not close enough."}]}
```

## Details make it usable

"A place to eat, **under €15**, **in this district**." Meaning finds places to eat, the details do the rest. A good memory has both.

> [!more] Why on the device?
> It works without a network, answers at once, and private things stay private. The price: less room and less computing power, and if the device is lost, so is the memory, unless you have made a copy.

## Architect's move

- Decide at the start which details to store. Adding them later to a thousand memories is tedious.
- The same map idea, at work on documents: [RAG](#/pack/ai-rag-2026/concept/rag-pipeline).


*(Personal study notes paraphrased from 'Building AI Assistants with On-Device Memory' (DeepLearning.AI × Qdrant). Not affiliated; for personal revision.)*
