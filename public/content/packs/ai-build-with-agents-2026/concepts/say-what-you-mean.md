# You get what you said

> "Save the page results." It did. You had meant the *script's* results.

> [!key] An agent does what the words say, not what you had in mind. So a good request names the **result**, the **input**, the **tools** you want used, and an **example** by which you can both tell that it's done. And it says what has to **stay as it is**. "Make it simpler" on its own is an invitation to remove things.

## Three parts that can be reused

| Part | Its job | Example |
|---|---|---|
| **Role** | From what point of view | "You write short, clear Python" |
| **Task** | What to do | "Count the words on all pages of a category" |
| **Form** | What the answer should look like | "One comment per function" |

Role and form stay the same; the task changes. That turns a good prompt into a tool.

## Small words, large differences



```viz
{"type": "annotated", "title": "What do you get?", "prompt": "Four requests. Tap each.", "points": [{"label": "\"Show me how to go through a list\"", "value": 2, "note": "An explanation with several ways."}, {"label": "\"Write code that goes through a list\"", "value": 2, "note": "One piece of code."}, {"label": "\"Remember the page results\"", "value": 3, "note": "A stored list of pages. The slow counting runs again every time."}, {"label": "\"Remember the final word counts\"", "value": 1, "note": "What you wanted."}]}
```

## Show instead of describing

A sketch says in a second where something belongs. But it says **too much** as well: the red of your felt pen ends up as red in the app. So add which parts of the drawing count.

> [!warn] The agent wasn't there when you talked it over at lunch. If something important was said, write it down.

> [!more] What are the experts' words for it?
> "Meta tags for search engines" gets you further than "that stuff at the top of the page". If you don't know the term, ask for it first: *what is this called, and which libraries exist for it?* Then use it in your request.

## Architect's move

- End a request to change something with: "Do not remove any functionality."
- For something larger, first ten minutes with pen and paper. More on this in [the feature cycle](#/pack/ai-sdd-2026/concept/feature-cycle).


*(Personal study notes paraphrased from 'Build Apps with Windsurf's AI Coding Agents' (DeepLearning.AI × Windsurf), 'Vibe Coding 101 with Replit' (DeepLearning.AI × Replit) and 'Pair Programming with a Large Language Model' (DeepLearning.AI × Google). The tools shown have changed since filming; the habits have not. Not affiliated; for personal revision.)*
