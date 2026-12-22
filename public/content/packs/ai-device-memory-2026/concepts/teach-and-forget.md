# Teaching and forgetting

> A good memory isn't one that keeps everything. It's one that brings up the right thing.

> [!key] **Teaching** means storing a few examples. More views of the same thing make it easier to recognise from new angles. **Forgetting** comes in two kinds: **deleting** for good, and **fading**, where older memories count for less, so that the newest locker code wins over the old one.

## Teaching in a minute

Two photos of the duck, and it recognises it in a third. Nothing was trained: the photo's nearest neighbour is now a duck and no longer a bicycle. A wrong picture is just as easy to remove.

## Meaning and freshness

"What is my locker code?" There are two notes with codes, equally similar. You want the **latest**. So the score is made of similarity and freshness, where freshness **halves** after a fixed time:



```viz
{"type": "what-if", "title": "How fresh is it still?", "compute": "freshness", "inputs": [{"key": "days", "label": "Age of the memory", "min": 0, "max": 60, "step": 1, "value": 14, "unit": "days"}, {"key": "half", "label": "Half-life", "min": 1, "max": 60, "step": 1, "value": 7, "unit": "days"}], "output": {"label": "Freshness", "unit": "%", "decimals": 0}, "caption": "After one half-life 50%, after two 25%. A short half-life suits locker codes, a long one suits birthdays."}
```

> [!warn] One half-life for everything is wrong. The code expires, the allergy doesn't. Mark lasting facts and exempt them from fading.

## Forgetting on request

"Forget that" must mean: gone, not merely less likely. That includes copies, backups and any version already synchronised to a server. A memory that only fades is still there.

> [!more] What about duplicates?
> Seen every day, the mug soon has a thousand points and crowds out everything else. Keep a few **different** views and count the rest.

## Architect's move

- Offer three buttons: correct, forget, show me what you know about this.
- Test forgetting like any other function: afterwards, does it still turn up?


*(Personal study notes paraphrased from 'Building AI Assistants with On-Device Memory' (DeepLearning.AI × Qdrant). Not affiliated; for personal revision.)*
