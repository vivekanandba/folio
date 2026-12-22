# One call, many, nested, none

> Real requests rarely fit exactly one function.

> [!key] A model may return **several calls** at once, choose among **several functions**, feed one result into another (**nested**), or call **nothing**. Allow for "nothing" explicitly: without a way out, it will force the question into a tool that doesn't fit.

| Request | Shape |
|---|---|
| "Weather in Pune and in Delhi" | **Parallel:** two independent calls |
| "Book the cheapest flight" | **Dependent:** search first, then book with the result |
| "Thank you!" | **None** |

Independent calls can run at the same moment. Dependent ones can't, because the second needs what the first returns.



```viz
{"type": "annotated", "title": "Parallel or one after the other?", "prompt": "Tap each request.", "points": [{"label": "Two cities", "value": 2, "note": "Parallel. Neither needs the other."}, {"label": "Find the customer, then their orders", "value": 4, "note": "One after the other: the second needs the customer number."}, {"label": "Send three different emails", "value": 2, "note": "Parallel."}]}
```

## Wrapping the outside world

A model can't use a web service directly. You write an **adapter**: a small function with clear parameters that calls the service and returns only what matters. Many services publish a machine-readable description (**OpenAPI**), from which such adapters can be generated.

> [!warn] Generated adapters inherit the service's descriptions, and those were written for programmers. "limit: integer" tells a model little. Go over them.

> [!more] Return less
> A service may answer with two hundred fields. Pass on the five that are needed. The rest costs tokens, distracts, and may contain things that should not leave your system.

## Architect's move

- Give it an exit: a "none of these" option, or clear permission to answer in words.
- Make functions safe to repeat, because a call will be repeated one day.


*(Personal study notes paraphrased from 'Function-Calling and Data Extraction with LLMs' (Nexusflow) and 'Functions, Tools and Agents with LangChain' (LangChain), both DeepLearning.AI. Not affiliated; for personal revision.)*
