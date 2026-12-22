# Trying several paths before choosing one

> The first path that looks good is rarely the best. But you can't walk all of them.

> [!key] Someone who always takes the best-looking next step (**exploiting**) is quick and gets stuck on a middling path. Someone who tries everything (**exploring**) never arrives. **Tree search** balances the two: try a step, see how it ends, carry the result back to the start of the path, and from then on visit good paths more often, but rarely visited ones now and then too.

## Four movements, over and over

1. **Choose** a promising path.
2. **Go one step further** than before.
3. **Play it through** to the end: does it lead to the goal?
4. **Carry back** the result to every step on the way.

One knob determines how curious it is. Too little curiosity: it clings to the first good path. Too much: it wastes attempts on hopeless ones.



```viz
{"type": "annotated", "title": "Which path do you visit next?", "prompt": "Three paths. Tap each.", "points": [{"label": "Good so far, visited 40 times", "value": 3, "note": "Probably still good. You already know it well."}, {"label": "Middling, visited twice", "value": 3, "note": "You hardly know it. Could be better than it looks."}, {"label": "Bad, visited 30 times", "value": 1, "note": "You can leave that one alone."}]}
```

## Learning from comparisons

At each step a second model, the **critic**, says which of the possible actions looks better. That produces pairs: *this click was better than that one*. Train the agent on many such pairs (**preference training**), and later it chooses well **without** searching.

| Booking a table, on one website, tested by the authors | Success |
|---|---|
| Base model, untrained | 19% |
| Trained with search and critic | 82% |
| The same, and searching live as well | 95% |

> [!warn] **Searching on the live web means really doing things.** You can go back from a wrong page. You can't go back from a payment. Search belongs on a copy, or stays on pages where nothing happens.

> [!more] Why not just search every time?
> Each step tried is a page loaded and a model called. Training pays that price once. Searching live pays it for every single task.

## Architect's move

- For everyday use it's often enough to let it suggest three actions and choose one, instead of taking the first.
- One website and one kind of task is a beginning, not proof. Measure on yours.


*(Personal study notes paraphrased from 'Building AI Browser Agents' (DeepLearning.AI × AGI Inc). Its results are the authors' own, on one website. Not affiliated; for personal revision.)*
