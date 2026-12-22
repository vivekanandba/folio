# What it knows, what it may do

> The same model, more context: more of its suggestions were accepted.

> [!key] A coding agent lives on three things: what it **knows** about your code, what it notices of **what you're doing**, and the **tools** it may use. You can improve all three. Point at the file instead of describing it. Choose the **lightest** tool that will do. And decide beforehand which commands run without asking.

## How does it find something?

| You know… | It uses | Example |
|---|---|---|
| Exactly what it's called | Text search | All calls of `sendInvoice` |
| What it's about, not what it's called | Search by meaning | "Where do we work out discounts?" |
| That it isn't in your code | The web, documentation | The newest version of a library |

A single search has to be right the first time. An agent may look, judge, and look again, and so can live with a poorer search.

## The lightest tool



```viz
{"type": "annotated", "title": "What do you use?", "prompt": "Tap each task.", "points": [{"label": "The next two lines", "value": 1, "note": "Completion while typing."}, {"label": "One function in this file", "value": 2, "note": "A request on the spot."}, {"label": "A change across ten files", "value": 4, "note": "The agent."}]}
```

## What may it run by itself?

A list of what is **always allowed** (tests, listing files) and one of what it must **always ask about** (delete, publish, push). If a command is on both, asking wins. "Everything without asking" belongs in a folder you could afford to lose.

> [!warn] Its training ended some time ago. "The newest version is…" from memory is often wrong. Have it looked up.

> [!more] Does it notice what you are doing?
> Rename a function by hand and say "carry on": a good agent has seen the change and adjusts the other places. That's convenient, and it means your last edits are part of the request, whether you intended it or not.

## Architect's move

- Name the file or function. That saves it the search and you the wrong hit.
- Accept changes one at a time. A pile of forty unread ones never gets read.


*(Personal study notes paraphrased from 'Build Apps with Windsurf's AI Coding Agents' (DeepLearning.AI × Windsurf). The tools shown have changed since filming; the habits have not. Not affiliated; for personal revision.)*
