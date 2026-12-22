# The assistant asks, the model predicts

> "70%," says the assistant. It has made that up.

> [!key] Two different questions sound alike. *"Did customer 1042 leave?"* is in the table: **look it up**. *"Will customer 1046 leave?"* isn't anywhere: **predict**. A language model will answer the second one too, fluently and without any basis. So give it a tool that calculates, and the rule: **never estimate yourself, always ask the model.**

## Who does what

| Language model | Tabular model |
|---|---|
| Understands the question | Learns from the rows with known outcomes |
| Finds the right table and columns | Gives probabilities |
| Explains the result, asks back | Says nothing about why you want to know |

Connected through [MCP](#/pack/ai-mcp-2026/concept/mcp-architecture), with a [skill](#/pack/ai-agent-skills-2026/concept/what-is-a-skill) that sets the rules: what to fetch, what to compare with, what goes in the report.

## The rule that is broken most easily



```viz
{"type": "annotated", "title": "Which rows may it learn from?", "prompt": "Three files. Tap each.", "points": [{"label": "History with known outcomes", "value": 1, "note": "Yes. That is what it is for."}, {"label": "Test rows", "value": 4, "note": "Never. Otherwise it is marking its own exam with the answers beside it."}, {"label": "Current customers, outcome open", "value": 2, "note": "They are what is to be predicted."}]}
```

An agent that finds all three files in one folder will gladly learn from all of them. So keep them apart by **rights**, not merely by name.

> [!warn] A number with a decimal point looks measured. Have the assistant say **where it comes from**: "from the model, trained on 5,634 customers", or "I'm guessing".

> [!more] Is the whole plausible?
> A quick check: in the course's example, 26.5% of past customers had left. The model's average for the current ones was 26.1%. That fits. If it said 60%, either the world has changed or something is broken.

## Architect's move

- Have lookup and prediction answered by **different tools**. Then the record shows which it was.
- Start by predicting something whose outcome you will know in a month.


*(Personal study notes paraphrased from 'Tabular Foundation Models for Data Science Agents' (DeepLearning.AI × Prior Labs). The course is taught by the maker of the model it uses; its comparisons are quoted as its own. Not affiliated; for personal revision.)*
