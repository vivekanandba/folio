# Controlled: your components, its choice

> You decide how it looks. The agent decides when.

> [!key] You register components as if they were **tools**: a name, a description, and the data each one needs. When it wants to show something, the agent "calls" one with values, and your front end draws the real thing. The agent never sees your code and cannot invent a component you didn't provide.

## What happens

1. You register a pie chart: *"Use for shares of a whole, up to six parts"*, needing labels and numbers.
2. The agent sees one more tool in its list.
3. Someone asks how the budget is split. It calls the tool with the figures.
4. The call travels to the **browser**, which draws your chart.
5. If the user clicks something, that goes back to the agent as the tool's result.

> [!warn] It cannot invent a component, but it can **fill the right one with wrong data**. A beautiful chart makes a wrong number more convincing. Where the figures matter, let the component fetch them itself, and have the agent pass only an identifier.

## The description does the work

If the agent shows a table where you wanted the chart, the cure is usually the **description**: when to use it, when not to, what the fields mean. It is the same lesson as with [skills](#/pack/ai-agent-skills-2026/concept/writing-a-skill) and tools.



```viz
{"type": "annotated", "title": "Which description helps it choose?", "prompt": "Tap each.", "points": [{"label": "\"Pie chart\"", "value": 1, "note": "What it is. Not when to use it."}, {"label": "\"Shows data\"", "value": 1, "note": "So does everything else."}, {"label": "\"Shares of one whole, at most six. Not for change over time\"", "value": 4, "note": "When to use it, and when not to."}]}
```

## The limit

Every new ability needs a new component. With twenty this is comfortable, with two hundred it is a second product. That is where [declarative](#/pack/ai-gen-ui-2026/concept/declarative-ui) begins.

> [!more] Checks at the border
> Each component states the exact shape of its data. Check it before drawing: a missing price should give a tidy "not available", not a broken page.

## Architect's move

- Build the few components that matter and make them excellent.
- Show a loading state while the data arrives; the agent streams, so half-filled is normal.


*(Personal study notes paraphrased from 'Build Interactive Agents with Generative UI' (DeepLearning.AI × CopilotKit). The course is taught by the maker of one such framework; the ideas are kept here, its API is not. Not affiliated; for personal revision.)*
