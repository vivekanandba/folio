# How much freedom does it need?

> "Is it an agent?" is the wrong question. "What does the model get to decide?" is the right one.

> [!key] Agency comes in **steps**: the model writes text; it chooses a **path**; it chooses a **tool** and its arguments; it decides **whether to go on**; it writes and runs its own **code**. Each step makes more possible and less certain. Take the lowest step that does the job.

| The model decides… | Example | You lose |
|---|---|---|
| Nothing about the course | Summarise this | – |
| Which path | Complaint or question? | A little |
| Which tool, with what | Look up order 4711 | Which calls happen |
| Whether to continue | Research until you know enough | How long it takes and what it costs |
| The code that runs | Analyse this file | What can happen at all |

## Actions as code

Usually an agent asks for one tool at a time. A **code agent** writes a small program instead: a loop over four countries and three look-ups is one step, not twelve. Fewer rounds, less cost, fewer chances to go wrong on the way. And it can build itself a function that nobody provided.



```viz
{"type": "what-if", "title": "Rounds, one call at a time", "compute": "tripTime", "inputs": [{"key": "trips", "label": "Countries", "min": 1, "max": 20, "step": 1, "value": 4}, {"key": "ms", "label": "Look-ups for each", "min": 1, "max": 10, "step": 1, "value": 3}], "output": {"label": "Rounds with the model", "unit": "rounds", "decimals": 0}, "caption": "If the look-ups don’t depend on the model’s judgement, one short program does them all in a single round."}
```

> [!warn] Whatever makes code agents strong makes them dangerous: they can do things you didn't think of. They belong in a [sandbox](#/pack/ai-agents-control-2026/concept/containing-code), without exception.

> [!more] What the frameworks are for
> They supply the loop, the memory, the connections between agents. The ideas underneath are the same, and there are few of them. If you know the ideas you can read any framework's manual in an afternoon. The [agentic engineering hall](#/pack/ai-agentic-engg-2026/concept/agent-foundations) goes through several of them.

## Architect's move

- Write the steps down. If the list never changes, build a program and not an agent.
- Go up a step only when the lower one has demonstrably failed.


*(Personal study notes paraphrased from 'Building Code Agents with Hugging Face smolagents' and 'Multi AI Agent Systems with crewAI', DeepLearning.AI. Not affiliated; for personal revision.)*
