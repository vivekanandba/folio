# Graph RAG: text that knows its neighbours

> A chunk alone is a torn-out page. In a graph, it still knows which book it came from.

> [!key] Put your chunks **into** the graph as nodes. Link each to the **next** one and to its **document**, link documents to companies, companies to investors. Vector search finds the starting chunk; the graph then **walks** to whatever else the answer needs. For questions about structure, a model can write the graph query itself.

## Grow it in three moves

**Extract** nodes from a source. **Enhance** them: embeddings, unique ids, indexes. **Expand**: connect them to what is there. Then repeat with the next source. The course does this four times, with company filings:

| Source | Becomes | Connected by |
|---|---|---|
| Text of an annual report | `Chunk` | `NEXT` to the following chunk |
| The report itself | `Form` | `PART_OF` from each chunk |
| The company | `Company` | `FILED` the form |
| Investor filings | `Manager` | `OWNS_STOCK_IN` the company |

## What the links buy

- **Wider context, in order.** From the chunk that matched, follow `NEXT` one step each way. That is a sentence window, built from arrows.
- **Facts the text never states.** From chunk to form to company to managers: now "who invests in them?" can be answered.

> [!warn] Extra context is used only when the question asks for it. Add investor facts to "tell me about the company" and the answer barely changes. Fetch by question, not by habit.

## Four kinds of search, one database



```viz
{"type": "annotated", "title": "Which search?", "prompt": "Tap each.", "points": [{"label": "Vector", "value": 3, "note": "Similar meaning. \"Which films are about love?\""}, {"label": "Full text", "value": 3, "note": "Matching words. \"royal bank\". A misspelt word needs fuzzy search."}, {"label": "Pattern", "value": 4, "note": "Exact connections. \"Who owns shares in both of these?\""}, {"label": "Distance", "value": 2, "note": "Places. \"Which firms are within 10 km?\""}]}
```

## Let the model write the query

Give it the graph's schema, tell it to use nothing else, and show one or two worked examples: a question and its query. In the course, "near Santa Clara" failed until the prompt contained **one example** using distance.

> [!tip] When it cannot write a query, add a relevant **example** rather than more instructions.

> [!warn] A generated query runs on your real database. Give that connection **read-only** rights.

> [!more] "Tell me about Apple"
> Asked of an index holding only another company's filing, a plain chain happily described the *other* company as if it were the answer. The nearest neighbour is always *something*. Telling the model "say you don't know if you are unsure" fixed that case, and [context relevance](#/pack/ai-rag-2026/concept/rag-triad) is how you would notice it.

## Architect's move

- If plain text answers your questions, don't build a graph.
- If people ask "which", "how many", "connected to" or "near", the text will not save you.


*(Personal study notes paraphrased from 'Knowledge Graphs for RAG' (Neo4j). Not affiliated; for personal revision.)*
