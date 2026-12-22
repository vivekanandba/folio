# The RAG triad: three questions that find the fault

> "The answer is bad" is a complaint. "The context was irrelevant" is a diagnosis.

> [!key] Score every answer on three links. **Context relevance:** are the retrieved chunks about the question? **Groundedness:** is each statement supported by those chunks? **Answer relevance:** does the answer address what was asked? A low score tells you which part to repair.

| Question → link | Low score means | Look at |
|---|---|---|
| **Context relevance** — question ↔ chunks | It fetched the wrong pages | Retrieval: chunk size, window, reranking |
| **Groundedness** — chunks ↔ answer | It said things the pages don't | Too little context, or a prompt that permits guessing |
| **Answer relevance** — question ↔ answer | True, supported, and beside the point | Prompt and synthesis |

## They pull on each other

When the context is thin, the model fills the gaps from memory. So poor **context relevance** often shows up as poor **groundedness**: two bad scores, one cause. Fix retrieval first.

> [!warn] An answer can be relevant, fluent and ungrounded. That is what a hallucination looks like from outside, and why answer relevance alone tells you very little.

## Who does the scoring?

Usually another model, asked to give a score **and its reasons**. People give the best judgements and cannot keep up; word-overlap measures are cheap and cannot tell a river bank from a savings bank. In the course's figures, people agree with each other about 80% of the time, and models agree with people about 80–85%.



```viz
{"type": "annotated", "title": "Read one failing record", "prompt": "Tap each score.", "points": [{"label": "Answer relevance 0.9", "value": 2, "note": "It answered the question. Good, and not enough."}, {"label": "Context relevance 0.8", "value": 2, "note": "The chunks were on topic."}, {"label": "Groundedness 0.5", "value": 4, "note": "Four statements, two with no support in the chunks. The model added them from memory."}]}
```

## A loop, not an exam

Build the plain version. Score it on a fixed set of questions. Change **one** thing. Score again. Keep the records, and read the worst ones: averages tell you *that* something is wrong, single records tell you *what*.

> [!more] Beyond the triad
> The triad covers *honest*. A real product also needs *harmless* (no leaked personal data, no abuse) and *helpful* (right language, right tone, not too long). Same method: a scoring function for each.

## Architect's move

- Write ten real questions today. Add every failure you meet.
- Track quality, cost and latency together: the best score at five times the cost may not be the best version.
- Use the scores to choose between [retrieval methods](#/pack/ai-rag-2026/concept/better-retrieval).


*(Personal study notes paraphrased from 'Building and Evaluating Advanced RAG' (LlamaIndex × TruEra). Not affiliated; for personal revision.)*
