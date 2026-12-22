# Seeing what it did

> The answer was right. Was it right for the right reason?

> [!key] Record each run as a **tree**: the task, its steps, and in each step the calls to models and tools with input, output, time and cost. Then test two things: **the result**, and **the way there**. An agent can reach a good answer by a route that will fail tomorrow.

## What to ask of a record

- Which tools were called? The right ones? Any it didn't need?
- Where did time and money go?
- At which step did it take the wrong turning?

## A test for the route

Collect real requests and note for each **which tool should be used**, or none. Then compare. In the course this quickly shows that the agent looks up prices although somebody only asked how the business started.



```viz
{"type": "annotated", "title": "\"What’s the weather at the Louvre?\" The agent has no weather tool", "prompt": "A true story from the course. Tap each.", "points": [{"label": "Test: \"no tool called\"", "value": 2, "note": "Passed!"}, {"label": "The reply: \"Sunny, 22 °C\"", "value": 4, "note": "Invented. It had written itself a pretend weather service."}, {"label": "What was missing", "value": 3, "note": "A look at the answer as well as at the route."}]}
```

> [!warn] **A simple test can pass for the wrong reason.** "Calls no tool" was satisfied, and the answer was made up. Check route **and** result, and read some records yourself.

## From accident to test

Every bad run is a gift: a real request with a known wrong result. Put it in the collection with the right answer. After three months you have a test set no one could have thought up.

> [!more] What doesn't belong in a record
> Records contain what users wrote: names, numbers, sometimes secrets. Decide who may see them and how long they are kept, before the first user arrives.

## Architect's move

- Switch recording on before you switch the agent on.
- The same craft in detail: [measuring accuracy](#/pack/ai-llm-accuracy-2026/concept/measuring-accuracy).


*(Personal study notes paraphrased from 'Building Code Agents with Hugging Face smolagents', DeepLearning.AI. Not affiliated; for personal revision.)*
