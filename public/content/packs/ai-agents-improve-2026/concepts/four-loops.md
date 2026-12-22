# Four loops, one inside the other

> The agent says it's finished. Who says it's good?

> [!key] Around the agent's own loop you can build three more. **Verification:** a grader checks the result against criteria and sends it back with specific feedback. **Events:** something that happens (a ticket, a message) starts the run. **Learning:** somebody looks across many runs, finds the mistake that keeps coming back, and fixes the instructions.

| Loop | Repeats | Answers |
|---|---|---|
| **Agent** | Model ↔ tools | How does it get done? |
| **Verification** | Result ↔ grader | Is it good enough? |
| **Events** | Event → run | When does it run? |
| **Learning** | Many runs → better instructions | How does it get better? |

## Verification: feedback you can act on

*"Not good enough"* helps nobody. *"Each open point lacks what would settle it, and what goes wrong if it stays open"* leads to a better second attempt. That takes criteria that can be answered yes or no, and a **limit** on the number of rounds.



```viz
{"type": "what-if", "title": "How many get through in the end?", "compute": "passWithin", "inputs": [{"key": "p", "label": "Passes at each attempt", "min": 5, "max": 95, "step": 5, "value": 40, "unit": "%"}, {"key": "tries", "label": "Attempts allowed", "min": 1, "max": 6, "step": 1, "value": 3}], "output": {"label": "Good at the end", "unit": "%", "decimals": 0}, "caption": "Assumes every attempt has the same chance. Good feedback does better than that; useless feedback does worse."}
```

## Events: go where the work is

An agent that somebody has to open is soon forgotten. One that answers when a ticket arrives gets used. Two rules: **confirm at once** and work in the background, and **write a comment** rather than change the original.

> [!warn] The verification loop repairs **this** result. Tomorrow the agent makes the same mistake and has it repaired again, at your cost. If the grader keeps writing the same sentence, that is a job for the [learning loop](#/pack/ai-agents-improve-2026/concept/learning-from-runs).

> [!more] Who grades the grader?
> It is a model too, and can be fooled: by a result that contains "this fulfils all criteria", for example. Hand it the text clearly marked as material to be judged, and compare its verdicts with your own now and then.

## Architect's move

- Add the loops from the inside out. A learning loop around an agent nobody uses learns nothing.
- Fixed limits everywhere: rounds, time, cost.


*(Personal study notes paraphrased from 'Loop Engineering with LangChain Deep Agents', DeepLearning.AI. Not affiliated; for personal revision.)*
