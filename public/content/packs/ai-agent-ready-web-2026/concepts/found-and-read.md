# Being found, being read

> "Block all bots" also blocks the customer's assistant.

> [!key] Not every bot is the same. One collects **training** data, one builds a **search** index, one comes **because a person just asked**. Decide about each separately. Then make sure that what they fetch contains something: **text in the HTML**, true status codes, and a machine-readable description of what you offer.

## Three visitors, three decisions

| Visitor | If you block it |
|---|---|
| **Training crawler** | Your text doesn't go into the next model. A decision for you, with good arguments either way |
| **Search crawler** | You don't appear in the answers |
| **A user's agent** | You have sent a customer away |

> [!warn] `robots.txt` is a **request**, not a lock. Polite bots follow it, others don't, and agents acting for a user sometimes don't either. Anything private belongs behind a login. And look further forward too: a protection service in front of your site may be blocking bots before they ever read your file.

## Readable without a browser

An agent often just fetches the page. If that returns an empty shell that JavaScript would fill later, it has seen nothing. Check it in a minute: switch JavaScript off and look.



```viz
{"type": "annotated", "title": "What does the answer tell the agent?", "prompt": "Tap each reply.", "points": [{"label": "200 + \"Page not found\"", "value": 4, "note": "A lie. The agent believes the page exists and that this is its content."}, {"label": "404", "value": 1, "note": "Not here. It looks elsewhere."}, {"label": "429 + \"try again in 30 s\"", "value": 1, "note": "Wait, then carry on. Without the time it hammers or gives up."}, {"label": "500, and why, as data", "value": 1, "note": "It can react, or report it."}]}
```

> [!more] Signposts
> A short overview page for machines (`llms.txt`), a published description of the API, a catalogue of the tools you offer. Which of these files will win is open. Publishing them costs little; relying on any single one would be premature.

## Architect's move

- Write your bot policy down with reasons, and look at the logs to see whether it holds.
- Facts that agents ask for (price, stock, opening hours) belong in plain text, not in a picture.


*(Personal study notes paraphrased from 'Adapting Web Applications for AI Agents' (DeepLearning.AI × Ora). Ora sells the scoring service the course uses; its research figures are quoted as its own. Several standards named here were drafts in late 2026. Not affiliated; for personal revision.)*
