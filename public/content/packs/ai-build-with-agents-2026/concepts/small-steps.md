# Small steps, and a way back

> The third attempt at repairing the repair is where projects die.

> [!key] **One small request, look at the result, save, next request.** Each saved state is a place you can return to. If the agent goes the wrong way, don't argue with it: **go back** to before the mistake, files *and* conversation, and ask more clearly. The failed attempts would otherwise stay in the conversation and confuse everything that follows.

## Why going back beats repairing



```viz
{"type": "annotated", "title": "Three attempts later", "prompt": "It has gone wrong. Tap each way out.", "points": [{"label": "Keep repairing", "value": 4, "note": "Three half-solutions in the code, three wrong tracks in the conversation."}, {"label": "Back to before the mistake", "value": 1, "note": "Clean code, a clean conversation, and you know now what to say."}]}
```

## The rhythm

1. A first version with **only** what it needs in order to be a first version.
2. One feature. Try it out. Save.
3. The next feature, best in a **new conversation**.
4. Something broken? Find the **cause** first, in order, as with a lamp that won't light: plugged in? bulb? cable? Then tell the agent what you've found.

> [!warn] When you report a fault, say **how it should be**, **how it is**, and paste the **actual error message**. "Doesn't work" leaves it to guess.

> [!more] First in memory, then in a database
> In one of the courses the voting app first keeps its scores in memory until voting works, and gets a database only afterwards. Two simple steps instead of one difficult one: and when something breaks you know which of the two it was.

## Architect's move

- Save **before** every larger request, not after it.
- If you have explained the same thing twice, write it down as a rule for the project.


*(Personal study notes paraphrased from 'Vibe Coding 101 with Replit' (DeepLearning.AI × Replit) and 'Build Apps with Windsurf's AI Coding Agents' (DeepLearning.AI × Windsurf). The tools shown have changed since filming; the habits have not. Not affiliated; for personal revision.)*
