# Context beats model

> Shown only the change, even a genius sees only the change.

> [!key] What a reviewer finds often depends more on **what it is shown** than on how clever it is: the ticket with its acceptance criteria, the conventions of the code base, the code that is affected. With context, real faults turn up that are **invisible** in the change itself. But not *everything*: too much drowns the important part. **Select.**

## The missing line

A new endpoint, neat and working. What's missing is the login check that every other endpoint has. In the change there is nothing wrong to be seen, because what's wrong isn't there. Only someone who knows the others notices.

| The course's small tests (15 changes) | Real among reported | Found of existing |
|---|---|---|
| Change only | 33% | 57% |
| Change + patterns + ticket | 51% | 100% |

In a second test the **15 most relevant** pieces of code did better than all 99, at a ninth of the length.



```viz
{"type": "annotated", "title": "What did it have to know?", "prompt": "Four findings. Tap each.", "points": [{"label": "Capture allowed though the payment is under review", "value": 4, "note": "The ticket: \"must be refused with 409\"."}, {"label": "Missing login check", "value": 4, "note": "The other endpoints."}, {"label": "Variable never used", "value": 1, "note": "Nothing. The change is enough."}, {"label": "Another service relies on the old field", "value": 4, "note": "The other repository."}]}
```

> [!warn] Fifteen invented changes are an indication, not proof. And the course compared different **contexts**, never different models: that context beats a better model is the thesis of its maker, who sells context. Try it with your own: take twenty old changes in which a fault was found **later**, and see whether the reviewer finds it.

## A thin ticket helps nobody

"Allow capture." Without acceptance criteria there is nothing to measure the change against, neither for a machine nor for a colleague.

> [!more] How the selection works
> Split the code by functions and classes, find the pieces most similar to the change, hand those over. That is [RAG](#/pack/ai-rag-2026/concept/rag-pipeline) for code. For connections without similar words, a graph of calls and joint changes helps.

## Architect's move

- Write down your unwritten rules. Everyone gains, not only the machine.
- Give it the ticket. That is the cheapest improvement there is.


*(Personal study notes paraphrased from 'AI Code Review' (DeepLearning.AI × Qodo). The course is taught by the maker of a review tool; its measurements are small and quoted as its own. Not affiliated; for personal revision.)*
