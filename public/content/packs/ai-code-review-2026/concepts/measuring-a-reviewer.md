# Is the reviewer any good?

> It reports everything. So it misses nothing. And nobody listens.

> [!key] Two numbers. **Precision:** how many of its reports are real? **Recall:** how many of the real faults does it find? One is easy to raise at the expense of the other. **F1** combines them in one figure and is high only if both are. Which one you care about depends on where the reviewer stands.

**F1 = 2 × precision × recall ÷ (precision + recall)**



```viz
{"type": "what-if", "title": "Both, or neither", "compute": "f1", "inputs": [{"key": "precision", "label": "Precision", "min": 1, "max": 100, "step": 1, "value": 50, "unit": "%"}, {"key": "recall", "label": "Recall", "min": 1, "max": 100, "step": 1, "value": 100, "unit": "%"}], "output": {"label": "F1", "unit": "%", "decimals": 0}, "caption": "Pull one down to 5 and leave the other at 100. The average would be over 50. F1 is under 10."}
```

## Where it stands decides

- **On your own machine**, before anybody sees it: better too many remarks. You skim them.
- **In the open change:** precision. Each false alarm costs several people time, and trust.
- **As a gate that blocks:** only what is as good as certain.

> [!warn] Trust is lost faster than won. After the third false alarm people click everything away, and the fourth remark was the right one.

> [!more] How do you get to know the real faults?
> For old changes you know what came out later: a repair two days afterwards, an incident. Mark those. Now you have a test set in which nobody has to guess what a reviewer *should* have found.

## Architect's move

- Collect 20 such changes before you compare tools.
- Look at the misses one by one: usually context was missing, not cleverness.
- The background: [precision and recall](#/pack/ai-tabular-2026/concept/reading-predictions).


*(Personal study notes paraphrased from 'AI Code Review' (DeepLearning.AI × Qodo). The course is taught by the maker of a review tool; its measurements are small and quoted as its own. Not affiliated; for personal revision.)*
