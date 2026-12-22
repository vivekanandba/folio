# Function calling: the model asks, your code acts

> The model never presses the button. It hands you a note saying which button, and why.

> [!key] You describe your functions: name, purpose, parameters. The model answers either in plain text or with **a call**: a name and arguments, as text. **Your** program runs the function and sends the result back, and the model turns that into an answer. Everything that really happens, happens in your code.

## The loop

1. Question and function descriptions go to the model.
2. It returns `get_weather(city="Pune")`.
3. Your code checks it, runs it, gets 31 °C.
4. The result goes back to the model.
5. *"It is 31 degrees in Pune."*

> [!warn] Between steps 2 and 3 lies all your safety. The arguments were **written by a language model**, possibly under the influence of text it has just read. Check types, ranges and permissions exactly as for input from a stranger.

## The description is the interface

The model sees no code, only your words. The course's example: asked for a *sad* clown, it drew a happy one, because the parameter was described as "start and end angle of the mouth" and nothing said which angles look sad. The function was fine. **The description was not.**



```viz
{"type": "annotated", "title": "What does each part tell the model?", "prompt": "Tap each part.", "points": [{"label": "Name", "value": 2, "note": "What it does, at a glance: get_weather."}, {"label": "Description", "value": 4, "note": "When to use it, and when not."}, {"label": "Parameter descriptions", "value": 4, "note": "What to extract, and in what form: \"city and country, e.g. Pune, India\"."}, {"label": "Allowed values", "value": 3, "note": "A fixed list leaves no room for invention: celsius or fahrenheit."}]}
```

## May it, must it, mustn't it?

You can leave the choice to the model, forbid calls, or **force** one. Forcing is useful for [extraction](#/pack/ai-tool-use-2026/concept/extracting-facts) and dangerous elsewhere: forced to report the weather in answer to "hi!", a model simply invents a city.

> [!more] Every description costs tokens, every time
> All functions you offer are sent along with every request. Fifty tools are a long preface, and more to confuse. Offer the few that fit the situation.

## Architect's move

- Write descriptions for a clever colleague who has never seen your system.
- When it calls wrongly, improve the words first, then add an example.
- A shared standard for offering tools: [MCP](#/pack/ai-mcp-2026/concept/mcp-architecture).


*(Personal study notes paraphrased from 'Function-Calling and Data Extraction with LLMs' (Nexusflow) and 'Functions, Tools and Agents with LangChain' (LangChain), both DeepLearning.AI. Not affiliated; for personal revision.)*
