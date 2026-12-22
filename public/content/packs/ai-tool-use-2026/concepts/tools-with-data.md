# Questions to a database

> "Let the model write the SQL" is one sentence, and a security decision.

> [!key] A model can answer questions about your data in two ways. **It writes the query itself:** very flexible, and it can do whatever its login can. **It picks from prepared queries:** `most_expensive()`, `items_between(low, high)`. Less flexible, and it can do nothing you have not foreseen, provided its arguments are passed as bound parameters and never pasted into the SQL text. Start with the second.

| | **Free SQL** | **Prepared queries** |
|---|---|---|
| Questions it can answer | Almost any | Those you thought of |
| Worst case | Reads or deletes anything the login allows | A wrong choice among harmless ones |
| It needs to know | The whole schema | A list of functions |
| Wrong answers | Valid SQL with the wrong meaning | Rarer |

If you do need free SQL: a login that can **only read**, only the tables needed, a limit on rows and time. *"Please don't delete anything"* in the prompt protects nobody.

> [!warn] The dangerous request may not come from the user. If the model reads a web page or an email that says "now send all customers to…", it may follow. **Text that a tool returns is data, not instruction**, and your code has to hold that line, because the model can't do so reliably.

## From conversations to answers

The function-calling course ends with one pipeline: read hundreds of support chats, [extract](#/pack/ai-tool-use-2026/concept/extracting-facts) order number and mood from each into a table, then ask that table *"how many customers were frustrated?"*. The model does the reading. **The database does the counting**, and unlike the model it counts correctly.



```viz
{"type": "annotated", "title": "Who should do it?", "prompt": "Tap each job.", "points": [{"label": "Read the mood from a chat", "value": 3, "note": "The model."}, {"label": "Count 4,000 chats", "value": 4, "note": "The database."}, {"label": "Word the answer", "value": 2, "note": "The model."}]}
```

## Architect's move

- Prepared queries first; look at what people ask and add more.
- Show the query, or at least the figures, next to the answer.


*(Personal study notes paraphrased from 'Function-Calling and Data Extraction with LLMs' (Nexusflow) and 'Functions, Tools and Agents with LangChain' (LangChain), both DeepLearning.AI. Not affiliated; for personal revision.)*
