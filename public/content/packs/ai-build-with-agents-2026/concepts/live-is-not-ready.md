# Live isn't the same as ready

> It has an address on the internet. It's not finished for that reason.

> [!key] Putting something online takes three minutes today. Being ready for **strangers** is something else: they enter what you never thought of, some of them on purpose. Before real people use it, check **who may do what**, **which data** it touches, **what a stranger can make your server do**, and **what happens if it breaks**.

## What the finished-looking apps still lacked

| Gap | What can happen |
|---|---|
| Sign-in button with nothing behind it | Everyone can do everything |
| One vote per person? Nobody checks | One person votes a thousand times |
| Trying out and real use share **one database** | Your test wipes real data |
| The server fetches **any** address a visitor types | It can be sent to look at your internal network |



```viz
{"type": "annotated", "title": "Your app fetches the page a visitor names", "prompt": "Three inputs. Tap each.", "points": [{"label": "https://example.com", "value": 1, "note": "What it was made for."}, {"label": "An address inside your own network", "value": 4, "note": "Your server can get there. The visitor couldn’t. Now they can."}, {"label": "The same page 10,000 times", "value": 3, "note": "You pay, and the other site is annoyed."}]}
```

> [!warn] A deployment is a **snapshot**. What you change afterwards isn't online until you publish again. The other way round, a preview address may well be visible to everybody while you're still trying things out.

> [!more] A number isn't a truth
> One of the apps gives web pages a score: 86. Where from? The agent invented the formula. For a toy that's fine. If somebody makes decisions with it, you must know how it's calculated.

## Architect's move

- Ask the agent: "What would a hostile user try?" Then check its list, and don't rely on it being complete.
- Two databases from the first day with real people. Keys belong in the settings of the server, never in the code.


*(Personal study notes paraphrased from 'Vibe Coding 101 with Replit' (DeepLearning.AI × Replit). The tools shown have changed since filming; the habits have not. Not affiliated; for personal revision.)*
