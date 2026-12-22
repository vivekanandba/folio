# Small errors, long roads

> 95% right at each step sounds excellent. After twenty steps it's a coin toss, and a poor one.

> [!key] In a task with many steps, **all** of them have to succeed. The chances multiply: 0.95 twenty times over is 36%. So with long tasks it helps less to be a little cleverer than to **have fewer steps**, to **notice** an error and to **go back** to where things were still fine.



```viz
{"type": "what-if", "title": "How many arrive?", "compute": "chainPass", "inputs": [{"key": "p", "label": "Right at each step", "min": 80, "max": 100, "step": 0.5, "value": 95, "unit": "%"}, {"key": "steps", "label": "Steps", "min": 1, "max": 50, "step": 1, "value": 20}], "output": {"label": "Tasks that succeed", "unit": "%", "decimals": 0}, "caption": "Assumes that each step succeeds independently and no error is put right."}
```

## Three ways to fail

1. **Different each time.** Yesterday it worked, today it doesn't, with the same request.
2. **An early mistake shapes everything after it.** The wrong date in step 2, and steps 3 to 12 are done perfectly, for the wrong day.
3. **Going round in circles.** It clicks a button that does nothing. Again. And again.

## What helps



```viz
{"type": "annotated", "title": "Where does the gain come from?", "prompt": "Four measures. Tap each.", "points": [{"label": "Check after each important step", "value": 4, "note": "\"Does it now say 14 March?\" The error costs one step instead of ten."}, {"label": "Same action, same page: stop", "value": 3, "note": "Two identical attempts are enough."}, {"label": "Fewer steps", "value": 4, "note": "Go to the search address directly instead of clicking there."}, {"label": "Go back to a known page", "value": 3, "note": "Start again from there, not from the beginning."}]}
```

> [!warn] "Task completed" is what the agent **believes**. Look at the page: is there a confirmation number?

> [!more] May it ask?
> In the course's example the prompt says: *don't ask the user anything*. It asked all the same: "There are several, which one do you mean?" That was right. A ban on questions doesn't turn uncertainty into knowledge. It turns it into guessing.

## Architect's move

- Count the steps. If there are more than ten, look for a shorter way first.
- After every step whose error would be expensive, have a condition checked that can be read on the page.


*(Personal study notes paraphrased from 'Building AI Browser Agents' (DeepLearning.AI × AGI Inc). Its results are the authors' own, on one website. Not affiliated; for personal revision.)*
