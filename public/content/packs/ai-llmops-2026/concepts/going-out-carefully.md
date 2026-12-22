# Out to the users, step by step

> Give it to 5% first. If it's bad, 95% never found out.

> [!key] A new model isn't switched on for everyone at once. First **load** it, then give it a **small share** of the users, compare, and increase. All the time, watch three things: is it **running** (speed, errors, cost), is it **good** (samples, ratings), is it **safe** (what was blocked, what got through)? And the way back must be shorter than the way there.



```viz
{"type": "annotated", "title": "5% of users, one day later", "prompt": "Three results. Tap each.", "points": [{"label": "Faster, same quality", "value": 1, "note": "On to 25%."}, {"label": "Same speed, twice as many complaints", "value": 4, "note": "Back. At once, then look for the reason."}, {"label": "Only 12 users so far", "value": 2, "note": "Wait. That says nothing yet."}]}
```

## Checking the answer before it's shown

1. **The provider's filter:** blocked or not.
2. **Your own limits:** scores for various subjects, and you decide from which value on you act. An app for children draws the line elsewhere than one for doctors.
3. **Does it quote?** Some interfaces report when an answer repeats an existing text.

> [!warn] A high score for a **subject** isn't a danger. In the course a harmless question about program code got 0.6 for "finance". Look at what the figure measures before you block.

> [!more] Too slow?
> Agree on a number first: "95% of answers within two seconds". Then, in this order: a shorter prompt and answer, a smaller model, a computer nearer the users, faster hardware. See [measuring speed](#/pack/ai-fast-inf-2026/concept/measuring-speed).

## Architect's move

- Practise going back while everything is working. Once a quarter.
- Save which model gave each answer. Otherwise you can't compare anything.


*(Personal study notes paraphrased from 'LLMOps' (DeepLearning.AI × Google Cloud). The model tuned there has since been retired; the practices remain. Not affiliated; for personal revision.)*
