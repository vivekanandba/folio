# Better retrieval: search small, read wide

> What is easiest to find and what is most useful to read are different sizes.

> [!key] Plain RAG uses the same chunk for finding and for reading. Better methods separate the two. **Sentence window:** find a single sentence, hand over its neighbours too. **Auto-merging:** find small chunks, and when enough of them belong to one parent, hand over the parent. A **reranker** then puts the best few on top.

## Sentence window

Embed every sentence on its own, and store its neighbours beside it. Search matches one sharp sentence. Before the model reads it, swap in the whole window.

How wide? On the one failing question the course follows, a window of 1 left the model guessing; 3 fixed it; 5 cost more tokens and groundedness slipped. **More context helps until it starts to distract.**



```viz
{"type": "sim", "model": "retrieval", "title": "Tune the retriever", "caption": "The answer here is seven sentences in a row. Widen the window until it is whole. Search more candidates until it is found. Keep only the best two to pay less."}
```

*(The machine is a simplified model with fixed odds, not a measurement.)*

## Auto-merging

Cut the text into a tree: big parents, middle children, small leaves. Embed only the leaves. If enough of one parent's children turn up in the results, replace them with the parent: one continuous passage instead of fragments in random order.

> [!tip] The two complement each other. A window extends *outward* from one sentence. Auto-merging can join two pieces that are **not** neighbours, such as the first and the fourth child of one parent.

## Rerank

Embedding search is quick and rough. So fetch generously, say the top 6, let a slower and more careful model reorder them, and keep the top 2. The first number must be larger than the second, or there is nothing to choose from.

| Course example | Groundedness | Context relevance |
|---|---|---|
| Plain chunks | 0.80 | 0.26 |
| Sentence window | 0.88 | 0.37 |
| Auto-merging | 1.00 | 0.44 |

One small dataset and ten questions or so: a hint about direction, not a ranking for your data.

> [!more] Try the simpler tree first
> With two levels the course's tree used about 56,000 tokens over its test questions; with a third level of 128-token leaves, about 27,000, and it scored slightly better on context. More structure paid off there. It might not on your contracts or invoices, so [measure](#/pack/ai-rag-2026/concept/rag-triad).

## Architect's move

- Start with a window of about 3 and a reranker; tune with the triad.
- Watch tokens as closely as scores.
- If the answer depends on how *things are connected*, neither method will find it: use a [graph](#/pack/ai-rag-2026/concept/knowledge-graphs).


*(Personal study notes paraphrased from 'Building and Evaluating Advanced RAG' (LlamaIndex × TruEra). Not affiliated; for personal revision.)*
