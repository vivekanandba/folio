# Save, pause, rewind

> A run you can't stop is not automation. It is a dare.

> [!key] Save the agent's **state after every step**. From that one habit comes a great deal: it can continue after a crash, hold many conversations at once, **stop before a dangerous step** and wait for a person, and go **back** to an earlier point and take another path.

## What state gives you

| You want | You do |
|---|---|
| Continue tomorrow | Load the last saved state of this conversation |
| Serve many people | One state for each, kept apart by a number |
| Ask before sending | Stop **before** that step; go on when somebody agrees |
| Correct it | Change the saved state (*"I meant the other Paris"*) and continue from there |
| Try something else | Take an earlier state and branch off |

Nothing is overwritten: a correction is a **new** state, and the old one remains. So afterwards you can see what the agent wanted to do, and what the person made of it.



```viz
{"type": "annotated", "title": "Where should it pause?", "prompt": "Tap each place.", "points": [{"label": "Before searching the web", "value": 1, "note": "No need. Nothing can break."}, {"label": "Before sending the email", "value": 4, "note": "Yes. It can’t be taken back."}, {"label": "After every step", "value": 2, "note": "After ten approvals nobody reads any more; then the pause protects nothing."}]}
```

> [!warn] **A pause must be enforced outside the model.** "Ask before you send" in the prompt is a request. If the program itself stops before the sending step, it is a rule.

## Going back doesn't undo

You can rewind the agent's memory. You can't rewind the world: the email has been sent, the order placed. If a run is repeated from an earlier point, every step with effects **happens again**, unless it recognises that it has been done.

> [!more] What to show the person
> Not "Continue? yes/no", but **what is about to happen**: this text, to this person, for this amount. And let them change it, not merely approve or refuse. Most corrections are small.

## Architect's move

- Pause before what costs money, reaches others or can't be undone, and nowhere else.
- Test the resume: stop a run in the middle and start it again.


*(Personal study notes paraphrased from 'AI Agents in LangGraph', DeepLearning.AI. Not affiliated; for personal revision.)*
