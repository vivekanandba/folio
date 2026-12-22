# Skills where you work: app, code, API

> The same folder, four front doors.

> [!key] One skill can serve a chat app, a coding agent, a program using the API, and an agent you build yourself. What changes is **how it gets there**, **who starts it**, and **where its scripts run**.

| Where | How the skill gets there | Worth knowing |
|---|---|---|
| **Chat app** | You upload it, or use a ready-made one | Ready-made skills exist for slides, documents and PDFs, and one that writes skills |
| **Coding agent** | A folder in the project | It travels with the repository, so the whole team has it |
| **API** | Uploaded, then attached to a request | Scripts run in a sandbox; you download the files they make |
| **Your own agent** | Loaded from a folder | Combine with subagents and MCP in code |

## Who starts it?

The agent, when the description matches, or **you**, by name (`/reviewing-code`). For anything with consequences, such as deploying or sending, switch off automatic starting: that one should wait for a person.



```viz
{"type": "annotated", "title": "Who should be allowed to start it?", "prompt": "Tap each skill.", "points": [{"label": "House writing style", "value": 1, "note": "The agent, whenever it writes. Nothing can go wrong."}, {"label": "Run the tests", "value": 2, "note": "Either. It is harmless and quick."}, {"label": "Deploy to production", "value": 4, "note": "Only a person, by name."}]}
```

## Plan first

The course's largest example researches an unfamiliar tool with several helpers for a quarter of an hour. Its first instruction is *"show me your plan first"*. Correcting a plan takes a sentence. Correcting fifteen minutes of work takes another fifteen, and the bill.

> [!tip] **Strong model to lead, small ones to help.** The one that plans and judges needs the ability. Helpers who read and summarise do well on a cheaper model.

> [!more] Why didn't it fire?
> In this order: is it in the right folder, with a name that matches? Was the agent restarted since? Does the description use the words you used? Start it by name: if that works, and automatic starting is on, the description is the problem.

## Architect's move

- Keep project skills in the repository and review changes to them like code: they change what your agent does.
- Related: [extending Claude Code](#/pack/ai-claude-code-2026/concept/cc-features-mcp) and [skills in spec-driven work](#/pack/ai-sdd-2026/concept/replanning-and-skills).


*(Personal study notes paraphrased from 'Agent Skills with Anthropic' (DeepLearning.AI × Anthropic). Not affiliated; for personal revision.)*
