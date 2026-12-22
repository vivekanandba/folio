# Nearest is not the same as recognised

> Ask for the nearest and you always get an answer. Even when it's a bicycle and you showed it a duck.

> [!key] Search **always** returns something: the least distant memory. **Recognising** means: near **enough**. The line between them is a **threshold**. Too low, and it recognises strangers. Too high, and it doesn't know its friends. Where it belongs you find by measuring, and by asking which mistake costs you more.



```viz
{"type": "sim", "model": "threshold", "title": "Where do you draw the line?", "caption": "Strangers score around 40, the real thing around 40 plus the gap, each with some spread. Move the line and watch both mistakes. No position avoids both unless the gap is wide."}
```

*(A simplified model: two bell curves with assumed centres and spread.)*

## How to find it

Collect pairs that belong together and pairs that don't, and look at the scores. In the course's test the best stranger scored 0.74 and the weakest real match 0.86. Between them there was room, and the line was drawn at 0.80.

> [!warn] Six real matches are very few. The seventh may score 0.79. With small samples leave a margin, and look again once you have more.

## Every comparison has its own scale

Searching notes with words: a threshold of 0.6. Searching photos **with words**: 0.23. Comparing **photo with photo**, as above: 0.80. That doesn't mean words find photos badly. **Scores from different models, or different kinds of comparison, can't be compared**, any more than marks out of 10 with marks out of 100. So: a threshold for each model **and each kind of comparison**.

## Which mistake hurts more?



```viz
{"type": "annotated", "title": "Strict or generous?", "prompt": "Tap each use.", "points": [{"label": "Unlock the door for this face", "value": 4, "note": "Strict. A stranger let in is worse than asking once more."}, {"label": "Suggest a photo of the mug", "value": 1, "note": "Generous. A wrong suggestion costs a glance."}, {"label": "Warn about nuts in this dish", "value": 1, "note": "Generous: better one warning too many."}]}
```

> [!more] Between yes and no
> There can be three answers. Above the line: "Your mug." Far below: "Don't know." In between: "Is this your mug?" The question costs little, and the answer becomes a new memory.

## Architect's move

- "Unknown" must be an allowed answer.
- The measures behind it: [precision and recall](#/pack/ai-tabular-2026/concept/reading-predictions).


*(Personal study notes paraphrased from 'Building AI Assistants with On-Device Memory' (DeepLearning.AI × Qdrant). Not affiliated; for personal revision.)*
