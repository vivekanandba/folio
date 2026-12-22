# Testing a conversation

> Read the transcript and everything looks fine. Listen to the recording and you would hang up.

> [!key] Text tests compare words. A voice turn is also **timing, tone and turn-taking**, and none of these appear in a transcript. Use two layers: **numbers** you can calculate, to stop a release that got worse, and a **judge** that listens to the recording against a stated **objective**.

## Why it is harder

- A new voice can sound robotic on certain phrases while the transcript stays identical.
- A transcript doesn't show that the agent talked over the user.
- A live call cannot be repeated. The recording and the log are the only evidence.
- A correct answer four seconds late is a wrong answer.

## Two layers

| | **Numbers** | **Judge** |
|---|---|---|
| Examples | Word errors, time to first sound, right tool with the right arguments, calls completed | Did the tone fit? Did it recover from an interruption? Was the goal reached? |
| Good for | Failing a build automatically | Finding out *what* to change |
| Weak at | Everything that needs judgement | Being perfectly repeatable |



```viz
{"type": "annotated", "title": "Which layer catches it?", "prompt": "Tap each fault.", "points": [{"label": "First sound after 2.4 s, was 0.7", "value": 4, "note": "Numbers. It should stop the release."}, {"label": "Cheerful voice, bad news", "value": 4, "note": "The judge. No number notices."}, {"label": "Booked Tuesday instead of Thursday", "value": 3, "note": "Numbers, if you check the tool’s arguments."}]}
```

> [!warn] **Without an objective, a judge grades the mood.** "Have a good conversation" passes nearly everything. "Confirm the appointment, or record a new time" can fail, and so can teach you something.

## The loop

Call → score → change one thing → **call again** → score against the same objective. A fault is repaired when a *new* call does better, not when the change looks sensible. One call is an anecdote: keep a **set** of situations, such as voicemail, a noisy street, an interruption, a caller who is unsure.

> [!more] The boring middle
> The course's interview makes the point well: the model is no longer the obstacle. Deploying, watching, testing and improving are. Someone calls at 2 am in a dialect you never tried, your payment system is slow, and you must know about it within the hour, not from an angry post a week later.

## Architect's move

- Record, with consent, and log every tool call from the first day.
- Put time to first sound on a dashboard and give it a limit.
- The same discipline as [testing retrieval](#/pack/ai-rag-2026/concept/rag-triad): fixed cases, one change, compare.


*(Personal study notes paraphrased from 'Voice for AI Agents and Applications' (DeepLearning.AI × Vocal Bridge). The course is taught by the vendor of one such platform; the ideas are kept here, the product's commands are not. Not affiliated; for personal revision.)*
