# Leaving the chat: one canvas, two workers

> The best assistant doesn't describe the change. It makes it, where you can see it.

> [!key] In a **canvas app** the agent works in your product, not in a box beside it. Two mechanisms make that possible. **Front-end tools:** the agent can press your buttons, such as opening a panel or selecting a row. **Shared state:** agent and user edit the **same** list, and each sees the other's changes at once.

## A to-do list for two

The agent adds five tasks. You tick one and rename another. Ask "what's left?", and it knows, because there is one list and both of you hold it.

| Without shared state | With it |
|---|---|
| The agent describes what it would change | It changes it |
| You copy its answer into the app | It is already there |
| It talks about a task you deleted | It has seen you delete it |



```viz
{"type": "annotated", "title": "Tool or state?", "prompt": "Tap each.", "points": [{"label": "Open the task panel", "value": 2, "note": "A front-end tool: an action on the screen, done once."}, {"label": "The list of tasks", "value": 4, "note": "Shared state: both sides read and change it, all the time."}, {"label": "Scroll to the new task", "value": 2, "note": "A front-end tool."}]}
```

## When both write

Two hands on one list will collide. Decide beforehand: a person's edit **wins** over the agent's, changes are small (this task, not the whole list), and every change the agent makes to the list can be **undone**.

> [!warn] Whatever the user could do wrongly, the agent can do faster. Things that cost money, delete or send need a **confirmation** in the interface. An instruction in the prompt is a request, not a lock.

> [!more] The same idea in sound
> A [voice agent in an app](#/pack/ai-voice-2026/concept/voice-in-an-app) meets exactly this problem: speaking and clicking change one state, and one side must own it.

## Architect's move

- Let the agent use the **same functions** as your buttons, with the same rights and checks.
- Show what it is doing, step by step. A silent change looks like a fault.


*(Personal study notes paraphrased from 'Build Interactive Agents with Generative UI' (DeepLearning.AI × CopilotKit). The course is taught by the maker of one such framework; the ideas are kept here, its API is not. Not affiliated; for personal revision.)*
