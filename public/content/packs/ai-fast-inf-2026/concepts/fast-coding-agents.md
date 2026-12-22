# Working with a very fast coding agent

> At 1,200 tokens a second, bad habits produce bad code sooner.

> [!key] A fast coding model moves the bottleneck from **writing** to **deciding and checking**. So: **plan** with the strongest model, **carry out** with the fast one in small steps, **verify after every step** instead of at the end, and keep the state in **files**, because a fast model fills its context in no time.

## Four habits

1. **Two models, two jobs.** The strong one plans. The fast one does one item of the plan at a time.
2. **Check constantly.** Tests, types and lint cost seconds. Run them after each step, while the change is small enough to understand.
3. **Ask for options.** In the time one version used to take, get five and choose. Best where taste decides: layouts, names, structure.
4. **Fence it in.** A limit on the size of a change, no commit before the tests pass, no destructive commands. Two or three sessions at most, and only on separate work.

> [!warn] More agents means more to review. The code arrives faster; **your reading speed has not changed**. When you start approving without reading, you have too many.

## Memory lives in files

Context fills in seconds, and quality slips as it fills. The course's rule of thumb: crisp below about 30%, small slips up to 60%, early instructions fading after that, and start afresh from 80%. So the state lives outside the conversation:

| File | Holds |
|---|---|
| `AGENTS.md` | House rules, commands, traps |
| `PLAN.md` | The checklist, and what "done" means |
| `PROGRESS.md` | What was done, what failed, what is next |
| `VERIFY.md` | The exact commands that prove it works |

A new session reads them, does one item, verifies it, updates the log, and ends. Nothing important was in its memory.



```viz
{"type": "annotated", "title": "How full is the context?", "prompt": "The course’s rule of thumb. Tap each band.", "points": [{"label": "0–30%", "value": 4, "note": "Sharp. The best time for the difficult part."}, {"label": "30–60%", "value": 3, "note": "Good, with small slips."}, {"label": "60–80%", "value": 2, "note": "Early instructions fade. Finish the step."}, {"label": "80–100%", "value": 1, "note": "Write the state to the files and start a new session."}]}
```

> [!more] This is not new
> Plan, small steps, verify, write it down: [the same discipline](#/pack/ai-claude-code-2026/concept/cc-workflow) that slower agents need. Speed only removes the time in which you might have noticed the mistake.

## Architect's move

- Write `VERIFY.md` first. An agent that can check itself needs you less.
- Keep steps small enough to throw away.
- See also [spec-driven development](#/pack/ai-sdd-2026/concept/feature-cycle).


*(Personal study notes paraphrased from 'Fast LLM Inference with Cerebras' (DeepLearning.AI × Cerebras). The course is made by the vendor whose chip it recommends; its figures are quoted as the course's own. Not affiliated; for personal revision.)*
