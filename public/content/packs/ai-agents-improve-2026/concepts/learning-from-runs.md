# Learning from its own runs

> Monday it takes an hour to find the fix. Tuesday it takes an hour to find the same fix.

> [!key] A run leaves a **trace**: what was tried, what failed, what finally worked. A second model can read many traces and turn a recurring lesson into a **reusable instruction**. From then on every agent starts there. Because it then applies **everywhere**, a person must approve it first.

## Four kinds of memory

| Memory | Holds | Example |
|---|---|---|
| **Working** | This session | The error message just now |
| **Episodic** | What happened | "On Monday the tests failed until…" |
| **Semantic** | Facts | "This project uses Postgres" |
| **Procedural** | How it's done | "Here, tests run with `make test`" |

Turning experience into procedure is the step that saves most. In the course's example, one bug costs 9,000 tokens each day it is rediscovered, and next to nothing once it is written down.

## Look for the pattern

One failure is an accident. In the course, four of five first drafts failed on the **same** criterion, with almost the same feedback. That isn't four mistakes. It is one gap in the instructions. After one approved change all five passed the first time. (The bill didn't fall, by the way. Despite fewer attempts it even rose a little.)



```viz
{"type": "annotated", "title": "What do you do with it?", "prompt": "Tap each observation.", "points": [{"label": "Failed once, never again", "value": 1, "note": "Nothing. Note it and move on."}, {"label": "The same feedback in 4 of 5 runs", "value": 4, "note": "Change the instructions."}, {"label": "Works, but there is a shorter way", "value": 2, "note": "Perhaps. Test whether it is really better."}]}
```

## Why a person has to agree

- An approved mistake is repeated on **every** matching task, until someone notices.
- Traces contain text from outside. A page the agent read could have planted an "instruction" there.
- Somebody has to know who changed what, and why. A rejection **with a reason** makes the next proposal better.

> [!warn] Measure before and after on the **same** tasks, and then on new ones. Otherwise you have tuned the agent to five documents.

> [!more] A graph instead of a longer memory
> In a large code base the difficulty is **finding** the right files. Searching by word misses files that belong together without sharing a word. A graph of imports, calls and "always changed together" finds them. In the course's own test of ten tasks, the typical one took about a tenth less time; three of the ten took longer. See [knowledge graphs](#/pack/ai-rag-2026/concept/knowledge-graphs).

## Architect's move

- Once a week, read what the grader wrote. The third repetition is a change to the instructions.
- Give every learnt rule an owner and a date. Rules get old.


*(Personal study notes paraphrased from 'Building Adaptive AI Agents' (Oracle) and 'Loop Engineering with LangChain Deep Agents', DeepLearning.AI. Not affiliated; for personal revision.)*
