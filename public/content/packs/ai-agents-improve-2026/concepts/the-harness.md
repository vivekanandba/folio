# The harness: everything that isn't the model

> The model has the ideas. The harness has the hands, the memory and the brakes.

> [!key] An **agent** is a language model plus a **harness**: the code that calls the model in a loop, gives it tools, runs what it asks for, and keeps the record. You write clear instructions and choose the tools. The model decides what to do next, until it says it is done or the harness stops it.

## The loop

1. The harness sends the task and everything that has happened so far.
2. The model answers with a tool call: *list this folder*.
3. The harness runs it and adds the result to the record.
4. Back to 1, until the model answers in words.

The same recipe makes very different agents. Give it `list_dir`, `make_dir`, `move_file` and it tidies a folder. Give it `look_up_order` and `issue_refund` and it is a support agent. **The tools you hand over decide what it can be.**



```viz
{"type": "annotated", "title": "Whose job is it?", "prompt": "Tap each task.", "points": [{"label": "Which file goes where?", "value": 2, "note": "The model. That needs judgement."}, {"label": "Actually moving the file", "value": 3, "note": "The harness. It runs the tool."}, {"label": "Stopping after 30 rounds", "value": 4, "note": "The harness. A model that is lost doesn’t notice."}, {"label": "Remembering last week", "value": 4, "note": "The harness. The model starts every call from nothing."}]}
```

> [!warn] What you leave out protects you too. The course's file organiser has **no delete tool**. It can't delete your files; at worst one lands where you don't look for it (as long as moving never overwrites). It can still **read** too much, and that is what the borders are for.

> [!more] Prompt, context, harness, loop
> Four rings, each around the last. The **prompt** says what you want. The **context** is what it sees at this moment. The **harness** is what it can do and what stops it. The **loops** outside decide when it runs, whether the result is good enough, and how it gets better.

## Architect's move

- Start with three tools and good instructions. Add a tool when a real task fails for lack of one.
- Then guard [the borders](#/pack/ai-agents-improve-2026/concept/guarding-the-borders).


*(Personal study notes paraphrased from 'Agent Harness Engineering' (OpenWorker) and 'Loop Engineering with LangChain Deep Agents', DeepLearning.AI. Not affiliated; for personal revision.)*
