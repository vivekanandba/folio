# Skill, tool, MCP or subagent?

> Access is not expertise. A key to the archive does not tell you what to look for.

> [!key] A **tool** is something the agent can do. **MCP** is a standard way to connect it to outside systems and data. A **skill** is knowing how to do a job well. A **subagent** is somebody else to do part of it, with a clean desk of their own. They are not rivals; most real workflows use several.

| | Gives the agent | Cost in context |
|---|---|---|
| **Tool** | An ability: run a command, send an email | Its definition is always there |
| **MCP server** | Access: your database, your files | Its tools' definitions |
| **Skill** | Method: which figures, in which order, to what standard | One short description until needed |
| **Subagent** | A separate worker with its own context | Only its result comes back |



```viz
{"type": "annotated", "title": "One job, four parts", "prompt": "Analysing customer feedback. Tap each part.", "points": [{"label": "MCP", "value": 3, "note": "Fetches interview notes and survey answers from the shared drive."}, {"label": "Skill", "value": 4, "note": "Says how to sort the feedback and how to write the summary."}, {"label": "Subagents", "value": 3, "note": "One reads the interviews, one the surveys, at the same time."}, {"label": "Tools", "value": 2, "note": "Read files, write files, run a script."}]}
```

## The test that settles it

- *It cannot reach the data.* → [MCP](#/pack/ai-mcp-2026/concept/mcp-architecture)
- *It can reach the data and does the wrong thing with it.* → **skill**
- *It does the right thing and fills its memory with detail.* → **subagent**

## Method stays, access moves

In the course a marketing skill first read a spreadsheet. Later the data came from a database, through MCP. The instructions for **getting** the data changed; the method did not. Keep the two apart inside a skill, and it survives the next change as well.

> [!warn] Subagents start without what the main agent has loaded. In Claude Code, **list a skill for the subagent** to have it loaded from the start; otherwise it must find it by itself.

> [!more] Which way round?
> You can give a subagent a skill: a reviewer who knows your checklist. Or let a skill always run in a subagent of its own: research that reads fifty pages and returns one. Choose the first when the *worker* is the fixed part, the second when the *task* is.

## Architect's move

- Name the failure first, then pick the part.
- Don't build a server for something three paragraphs of instruction would fix.


*(Personal study notes paraphrased from 'Agent Skills with Anthropic' (DeepLearning.AI × Anthropic). Not affiliated; for personal revision.)*
