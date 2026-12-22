# The RAG pipeline: open-book answers

> The model has read the internet. It has not read *your* files.

> [!key] **Retrieval-augmented generation** gives the model the right few pages just before it answers. **Ingest:** cut documents into chunks, turn each into an embedding, store them. **Retrieve:** embed the question the same way and take the nearest chunks. **Synthesise:** put chunks and question in one prompt and let the model write.

## Why not send everything?

A model's context holds hundreds of thousands of tokens, perhaps a million; a company's documents run to hundreds of millions. And even if they fitted, paying to re-read all of it for every question makes no sense. So you must **choose**, and choosing well is the whole craft.

## Embeddings, in one paragraph

An embedding model turns text into a long list of numbers, placed so that texts with similar **meaning** sit close together. "How do I get my money back?" lands near "Refund policy" though they share no words. Searching means finding the nearest neighbours of the question.



```viz
{"type": "annotated", "title": "Three stages, three ways to fail", "prompt": "Tap each stage.", "points": [{"label": "Ingest", "value": 2, "note": "Bad chunks: a sentence cut in half, a table turned to soup. Everything after inherits it."}, {"label": "Retrieve", "value": 4, "note": "Wrong chunks. The model never sees the answer, however clever it is."}, {"label": "Synthesise", "value": 2, "note": "Right chunks, but the model ignores them or adds things that are not there."}]}
```

## Chunks

Long text is cut into pieces of a set size with some **overlap**, so a sentence at a cut appears whole in at least one piece, as long as it is no longer than the overlap. Small chunks match a question precisely and say little. Large ones say more and match vaguely. [Better retrieval](#/pack/ai-rag-2026/concept/better-retrieval) is mostly about escaping that trade-off.

> [!warn] Always embed the question with the **same model** that embedded the documents. Two models use two different maps, and distances between maps mean nothing.

> [!more] What the one-line version hides
> Frameworks offer "load, index, ask" in three lines. Inside sit a **retriever** (fetches chunks), **postprocessors** (filter or reorder them) and a **synthesiser** (builds the prompt and calls the model). Each can be replaced, and sooner or later you will replace each one.

## Architect's move

- Get the plain pipeline working first: it is the baseline that everything else must beat.
- Look at the retrieved chunks before you blame the model.
- Then [measure](#/pack/ai-rag-2026/concept/rag-triad).


*(Personal study notes paraphrased from 'Building and Evaluating Advanced RAG' (LlamaIndex × TruEra) and 'JavaScript RAG Web Apps with LlamaIndex'. Not affiliated; for personal revision.)*
