# Spec 020 — RAG: Retrieval You Can Trust

**Status:** agreed (user, 2026-12-22: "…RAG, Cerebras, voice agents. Start
doing it iteratively")
**Constitution check:** Art. I, III (one model, with tests), VI, VIII.

## Why

Three finished courses teach one subject from three sides: how to retrieve
better and prove it, how to build it into an app, and when a graph beats text.
Three packs would teach the pipeline three times. One pack teaches it once and
spends the rest on what each course adds.

## What

A pack, `ai-rag-2026`, AI hall: 6 concepts, 18 sessions.

1. `rag-pipeline` — ingest, retrieve, synthesise; embeddings; chunks.
2. `rag-triad` — context relevance, groundedness, answer relevance.
3. `better-retrieval` — sentence window, auto-merging, reranking.
4. `knowledge-graphs` — nodes, relationships, patterns, MERGE.
5. `graph-rag` — chunks inside a graph; four kinds of search; generated queries.
6. `rag-in-production` — persist, chat, stream, route.

One machine, **`retrieval`**: candidates, kept, window; what is found, how much
of the passage arrives, what it costs.

## Decisions

- The machine's odds are invented and say so, in the model, in the concept and
  in the lab's debrief. Nothing on it is presented as a measurement.
- Course measurements (leaderboards, token counts) are quoted as one small
  example, never as a ranking.
- The SDK versions in the labs are old, so no framework code is quoted beyond
  Cypher patterns, which have not changed.

- An estimate's tolerance is a share of its range and the slider starts
  halfway, so an untouched slider could already be right. It was in three
  shipped sessions. Fixed there, and a contract test now refuses it.

## Not in scope

Fine-tuning and evaluation of models (a later pack).

## Acceptance criteria — each line names its gate

- [x] The machine's scalars follow exactly from its stated assumptions, and the
      sampled line agrees with them *(sim-models.test.ts)*
- [x] The lab is won by exactly the settings its debrief gives *(sim-models.test.ts)*
- [x] The filings blueprint is winnable, and a manager tied to a chunk, a loose
      chunk or a loose manager fails *(blueprint.test.ts)*
- [x] Drills for the pipeline and for retrieval *(generators.test.ts)*
- [x] An untouched slider is never right, in any pack *(content-contract.test.ts)*
- [x] Renders, plays and reads in both themes *(session-mount, e2e)*
