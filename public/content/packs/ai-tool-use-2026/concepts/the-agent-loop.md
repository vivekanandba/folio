# From a call to an agent

> An agent is a loop with a way out.

> [!key] Let the model call a tool, **show it the result**, and let it decide again: another call, or the final answer? That loop is an **agent**. It needs three things: a record of the steps so far, a **stop** that doesn't depend on the model, and handling for tools that fail.

```
repeat (at most 8 times):
    ask the model, with everything done so far
    if it answers in words: done
    otherwise run the tool, and note the call and its result
```

## Two kinds of memory

- **Steps in this task:** which tools were called, with what result. Without them it does the same search for ever.
- **The conversation:** what was said before. Without it, "and in Delhi?" has no meaning.

The model itself remembers nothing. Whatever it should know, you send every time.

## When a tool fails

Don't crash, and don't hide it. **Give the error to the model** as the result: "no city called Puna". Often it corrects itself. After the second identical failure, stop.



```viz
{"type": "annotated", "title": "How does the loop end?", "prompt": "Tap each ending.", "points": [{"label": "It answers in words", "value": 2, "note": "The normal end."}, {"label": "Eight steps reached", "value": 4, "note": "The emergency brake. Without it, a confused model runs all night at your expense."}, {"label": "It wants to delete something", "value": 4, "note": "Pause, and ask a person."}]}
```

> [!warn] **Read and act are different.** Looking up may run freely. Whatever pays, sends or deletes needs a confirmation that your code demands, not the prompt.

> [!more] Do you need a loop at all?
> If the steps are always the same, write them down as a program and use the model only where judgement is needed. It is cheaper, quicker and testable. A loop is for tasks where the next step depends on what the last one found.

## Architect's move

- Log every step: call, arguments, result. That is how you will find the fault.
- More on patterns: [agent foundations](#/pack/ai-agentic-engg-2026/concept/agent-foundations).


*(Personal study notes paraphrased from 'Function-Calling and Data Extraction with LLMs' (Nexusflow) and 'Functions, Tools and Agents with LangChain' (LangChain), both DeepLearning.AI. Not affiliated; for personal revision.)*
