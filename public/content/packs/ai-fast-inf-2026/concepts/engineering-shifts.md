# When an answer takes half a second, delete code

> Much of an AI app is machinery for hiding the wait. Remove the wait and the machinery can go.

> [!key] Under roughly **500 ms**, a model call feels like a function call. You can simply **wait for it**, and drop the queue, the polling, the spinner and the half-finished states. Where several calls follow one another, the saving multiplies: a flow that forced users to leave can now finish while they watch.

| Slow model | Fast model |
|---|---|
| Queue a job, poll, fetch the result | Call it and use the answer |
| "Generating…" | Nothing to show |
| Stream to hide the delay | Streaming is optional |
| Batch-prepare overnight | Decide at the moment |

## Chains are where it shows

A support flow with four steps (classify, summarise, reply, follow up) took about 1.5 seconds on the fast service in the course and about 6 on the slow one (with two different models). One is a pause. In the other, people switch tabs.

> [!tip] Before you speed up a chain, ask whether its steps really depend on each other. Independent ones can run side by side on any hardware.

## Decide now instead of last night

If a decision takes 300 ms, make it when the visitor arrives, with what you know at that moment, instead of preparing it for everybody overnight. Ask for **structured output** (named fields, nothing extra) and it goes straight into the page.

## Sort first, then think

Not every input deserves the full treatment. A quick **classification** picks the lightest path that will do: ignore, update, or review thoroughly. In the course's example an irrelevant message stopped after one step and a worrying one used them all.



```viz
{"type": "annotated", "title": "How much thinking does it deserve?", "prompt": "Tap each incoming message.", "points": [{"label": "City marathon", "value": 1, "note": "Nothing to do with the companies you follow: one step, and stop."}, {"label": "Good news, as expected", "value": 2, "note": "Refresh the facts. The decision stands."}, {"label": "Recall and falling margins", "value": 4, "note": "Everything: gather facts, compare with last time, decide again."}]}
```

> [!warn] Fast is not reliable. A synchronous call still needs a **time limit** and a plan for failure. And anything that must not be lost when a server restarts still belongs in a [queue](#/pack/sysarch-data-2026/concept/message-brokers), however quick the model.

> [!more] Speed can buy quality
> You need not spend the gain on shorter waits. In the time of one slow answer a fast model can write three and check them, or try, test and try again.

## Architect's move

- List the code that exists only because the model is slow. That list is the benefit.
- Budget the whole flow, and give every call a time limit.
- Keep a slower fallback: a design that works on one provider only is a dependency, not an architecture.


*(Personal study notes paraphrased from 'Fast LLM Inference with Cerebras' (DeepLearning.AI × Cerebras). The course is made by the vendor whose chip it recommends; its figures are quoted as the course's own. Not affiliated; for personal revision.)*
