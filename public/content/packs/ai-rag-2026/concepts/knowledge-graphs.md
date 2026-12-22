# Knowledge graphs: when the links are the answer

> Who invests in companies near this one? No paragraph says so. The connections do.

> [!key] A **knowledge graph** stores **nodes** (things) and **relationships** (how they connect). Nodes carry **labels** that group them. Relationships always have a **type** and a **direction**. Both can hold **properties**. You ask questions by drawing the pattern you are looking for.

## Reading a pattern

`(:Person)-[:ACTED_IN]->(:Movie)`

Round brackets are nodes, square brackets are relationships, the arrow is the direction. The query language, **Cypher**, lets you type that picture:

`MATCH (tom:Person {name: "Tom Hanks"})-[:ACTED_IN]->(m)<-[:ACTED_IN]-(other) RETURN other.name, m.title`

In words: films Tom Hanks acted in, and everyone else who acted in them. The table version needs several joins. Here you follow two arrows.



```viz
{"type": "annotated", "title": "Node, relationship or property?", "prompt": "Tap each.", "points": [{"label": "Andreas", "value": 3, "note": "A node, labelled Person."}, {"label": "TEACHES", "value": 3, "note": "A relationship, from a person to a course."}, {"label": "since: 2024", "value": 2, "note": "A property, and it sits on the relationship KNOWS, not on either person."}, {"label": "\"Teacher\"", "value": 1, "note": "Usually none of these. He is a teacher because a TEACHES arrow leaves him."}]}
```

> [!tip] **Don't label what a relationship already says.** People change roles. Let the arrows say who teaches, acts or invests, and the label stay simply *Person*.

## Writing safely

- To connect two nodes, first **MATCH** both, then add the relationship.
- **MERGE** means "make sure this exists". Run it twice and you still have one. **CREATE** run twice gives you two.
- A **uniqueness constraint** on an identifier stops duplicates and makes lookups quick.

> [!more] Properties on relationships are the quiet advantage
> "This fund holds 10,000 shares, as of June" is a fact about the *holding*, neither about the fund nor about the company. Put the quarter on the relationship and one fund can hold the same share in several quarters without confusion.

## Architect's move

- Start with the smallest graph that answers one real question.
- Name relationships with verbs. If a pattern reads like a sentence, the model is good.
- Then let it [feed a language model](#/pack/ai-rag-2026/concept/graph-rag).


*(Personal study notes paraphrased from 'Knowledge Graphs for RAG' (Neo4j). Not affiliated; for personal revision.)*
