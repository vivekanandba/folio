# Who decides what appears on the screen?

> Text-only agents are the command line of this decade.

> [!key] **Generative UI** lets an agent answer with something to look at or act on: a chart, a card, a form. There are three ways, and they differ in **who holds the pen**. **Controlled:** you build the components, the agent picks one and fills it. **Declarative:** you supply building blocks, the agent arranges them. **Open-ended:** the agent writes the interface itself, or brings in a whole outside app.

| | **Controlled** | **Declarative** | **Open-ended** |
|---|---|---|---|
| The agent decides | Which component, with what data | How to arrange your blocks | Everything |
| Looks | Exactly as designed | Consistent, not perfect | Anything, for better or worse |
| Speed and reliability | Highest | Middle | Lowest |
| Every new need costs | A new component | Usually nothing | No building; if written on the spot, the most generation time and tokens |
| Best for | The few screens everyone uses | The many that few people use | One-off and experimental |



```viz
{"type": "annotated", "title": "Which end fits?", "prompt": "Tap each request.", "points": [{"label": "Flight results at an airline", "value": 4, "note": "Controlled. It is the shop window: it must be perfect."}, {"label": "An internal page for lost laptops", "value": 3, "note": "Declarative. Used twice a month; correct matters, pretty does not."}, {"label": "\"Explain gravity with something I can play with\"", "value": 2, "note": "Open-ended. Nobody could have built it beforehand."}]}
```

## Why this is hard with ordinary web machinery

A web page asks, a server answers, done. An agent runs for minutes, streams as it goes, asks you something in the middle, and hands over to another agent. Text, tool calls and state changes all arrive at once. So it needs a **stream of events in both directions**, not a request and a reply.

> [!more] Three connections, three standards
> Agent to **tools and data**: [MCP](#/pack/ai-mcp-2026/concept/mcp-architecture). Agent to **other agents**: A2A. Agent to **the user's screen**: AG-UI, the one this course is about. The point of a standard here is that you can change the agent without touching the screen: in the course, two small edits swapped one vendor's agent for another's.

## Architect's move

- Start with controlled components for the three things users ask for most.
- Move along the spectrum only when the number of components starts to hurt.
- Sometimes the best interface is a sentence. Don't draw a chart of two numbers.


*(Personal study notes paraphrased from 'Build Interactive Agents with Generative UI' (DeepLearning.AI × CopilotKit). The course is taught by the maker of one such framework; the ideas are kept here, its API is not. Not affiliated; for personal revision.)*
