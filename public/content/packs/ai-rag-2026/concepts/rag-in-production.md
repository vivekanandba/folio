# From notebook to product

> The demo answers one question. The product answers the next one too.

> [!key] A working app needs what the notebook skipped. **Persist** the index, so you don't rebuild it at every start. Keep the **conversation**, so "what about the second one?" makes sense. **Stream** the answer, so nobody stares at a blank screen. And when there are several sources, **route** each question to the right one.

## Routing: the description is the interface

With two sources, let a model pick. All it sees is the **description** you wrote for each one: "Useful for questions about the React library". Vague descriptions give random choices.

## Agents: sources and functions as tools

Go one step further and the same model can also call functions. Asked for 501 + 5, it calls your `sumNumbers` instead of guessing. A tool can wrap another tool: an agent that uses a router that uses two search engines.



```viz
{"type": "annotated", "title": "How does it choose?", "prompt": "What the model sees of each tool.", "points": [{"label": "Name", "value": 1, "note": "Helps a little."}, {"label": "Description", "value": 4, "note": "Nearly everything. Say what it is for, and what it is not for."}, {"label": "Parameters", "value": 2, "note": "Names, types and meaning. Wrong ones produce wrong calls."}]}
```

> [!warn] **The tool it never calls.** Ask about something the model already knows from training and it may answer from memory, skipping your documents. If the answer must come from your source, say so in the instructions, and check that the tool was used.

## Three upgrades everyone needs

| | Without | With |
|---|---|---|
| **Persist** | Every restart re-embeds everything, and you pay again | Load the saved index and begin |
| **Chat** | "What was that acronym?" means nothing | Earlier turns travel with the question |
| **Stream** | Ten silent seconds | Words from the first second |

> [!more] A saved index goes stale
> Persisting swaps one problem for another: documents change and the index doesn't. Decide how it is refreshed on the day you decide to save it.

## Architect's move

- Keep the model and your keys on the server; the browser only sends questions.
- Handle the dull cases: no answer found, server down, a very long question.
- Log question, chunks and answer together. That is your next [evaluation set](#/pack/ai-rag-2026/concept/rag-triad).
- To see how a model can reach tools through a standard interface, see [MCP](#/pack/ai-mcp-2026/concept/mcp-architecture).


*(Personal study notes paraphrased from 'JavaScript RAG Web Apps with LlamaIndex'. Not affiliated; for personal revision.)*
