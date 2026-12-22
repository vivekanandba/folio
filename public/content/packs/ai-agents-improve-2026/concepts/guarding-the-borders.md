# Guarding the borders

> Getting from 80% to 99% reliable takes months. Blocking the worst mistakes takes an afternoon.

> [!key] A **guardrail** is an ordinary, predictable check placed where something **crosses a border** of the harness: from the user, to the model, to a tool, back from a tool, out to the user. It can **reject**, **blank out**, or **ask a person**. It doesn't make the agent wiser. It makes certain mistakes impossible.

## Every border, its own check

| Border | Example |
|---|---|
| User → harness | Blank out an identity number typed into the question |
| Harness → tool | Refuse to read files named `.env` |
| Tool → harness | Blank out anything that looks like a key |
| Harness → model | Last look: nothing secret leaves the house |
| Model → harness | Is this answer suitable for a child? |
| Harness → user | No other patient's data in the reply |

## Two locks on one door

The file organiser refuses to open files with suspicious **names**, and blanks out anything in other files that **looks like** a key. Someone will one day paste a key into `project-notes.txt`. The first lock would miss it.



```viz
{"type": "annotated", "title": "Refuse, blank out, or ask?", "prompt": "Tap each case.", "points": [{"label": "Reading .env", "value": 4, "note": "Refuse. There is never a good reason here."}, {"label": "A key inside ordinary notes", "value": 3, "note": "Blank out. The rest of the file is useful."}, {"label": "Moving a confidential file", "value": 2, "note": "Ask. It is probably right, and a person should know."}]}
```

> [!warn] Pattern checks catch what they were written for. A key in a new format gets through. So they come **on top of** giving the agent little access, never instead of it.

> [!more] What to do after a refusal
> Tell the model, in plain words: "Reading this file is not allowed." Usually it finds another way. If you fail silently, it tries again and again.

## Architect's move

- Draw your harness, mark every arrow, and ask at each one: what must never cross here?
- For code that agents write themselves: [a sandbox](#/pack/ai-agents-control-2026/concept/containing-code).


*(Personal study notes paraphrased from 'Agent Harness Engineering' (OpenWorker), DeepLearning.AI. Not affiliated; for personal revision.)*
