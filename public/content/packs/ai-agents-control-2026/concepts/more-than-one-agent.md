# When a second agent helps

> Two heads are better than one, provided they don't share the same one.

> [!key] A second agent helps for four reasons. **A fresh look:** someone who didn't write it finds the mistakes. **Focus:** few tools and one task for each. **A division of duties:** one proposes, another carries out. **Time:** independent parts run at once. It doesn't help if both know the same, do the same and wait for each other. Every handover costs time, money and detail.

## Write, criticise, improve

The simplest pattern, and often the most useful: one drafts, one criticises, the first revises. A critic who is told "give feedback" stays vague. **Several critics with one question each** (is it correct? is it legal? is it clear?) are concrete, and someone combines their answers.

Set the end beforehand: at most two or three rounds. After that, usually only the words change.

## Propose and carry out

In the course's chess game, the player proposes a move and a **board** that isn't a language model checks whether it is legal and makes it. The model can be as creative as it likes; it can't break the rules. The same idea protects a database: the model asks, a program checks.



```viz
{"type": "annotated", "title": "Does a second agent help?", "prompt": "Tap each task.", "points": [{"label": "Review the contract the first one wrote", "value": 4, "note": "Yes: a fresh look."}, {"label": "Research three markets", "value": 3, "note": "Yes: independent, at the same time."}, {"label": "Rename a file, then open it", "value": 1, "note": "No. A handover for nothing."}]}
```

> [!warn] A critic that is the same model with the same information often shares its blind spots. Give it something **different**: the source to check against, a checklist, a test that runs.

> [!more] How to write a role
> The crewAI course compares it with hiring: a clear role, a goal, and only the tools the job needs. "Research assistant" gets you general remarks. "Checks every figure against the annual report and names the page" gets you work.

## Architect's move

- Begin with one agent. Divide it when you can say **which** of the four reasons applies.
- Let checks that a program can do be done by a program.


*(Personal study notes paraphrased from 'AI Agentic Design Patterns with AutoGen' and 'Multi AI Agent Systems with crewAI', DeepLearning.AI. Not affiliated; for personal revision.)*
