# Four gates between an agent and your product

> If the agent can't use your site, the task still gets done. Just not with you.

> [!key] A person says "book me a flight" and their agent does the visiting. It passes four gates: can it **find** you, can it **read** you, can it **use** you, can it **pay** you? A site can be perfect for people and fail at the first. The gates come in order: whatever is wrong at an early one hides everything after it.

| Gate | Typical failure | First repair |
|---|---|---|
| **Find** | The crawler is blocked, nothing describes what you offer | Decide on purpose whom you let in |
| **Read** | The page is empty until JavaScript has run | Put the content in the HTML |
| **Use** | It must guess its way through menus and pop-ups | Offer tools or an API |
| **Pay** | "Prove that you are human" | Let it prove *whose agent* it is |



```viz
{"type": "annotated", "title": "Where did it fail?", "prompt": "Tap each trace.", "points": [{"label": "403 Forbidden", "value": 4, "note": "Find. It was turned away at the door; nothing else matters yet."}, {"label": "Sees only \"Loading…\"", "value": 3, "note": "Read. Many agents don’t run a browser."}, {"label": "Clicks for 40 seconds, gives up", "value": 2, "note": "Use. The door is open and the building is a maze."}, {"label": "Stops at the picture puzzle", "value": 1, "note": "Pay. All that work, and no sale."}]}
```

## A failed agent doesn't come back empty-handed

It answers anyway, from other people's pages: a blog, a competitor, an old article. In the vendor's study, a site that agents could read supplied 78% of the answer about itself, a blocked one 58%. What the rest says about you is no longer up to you.

> [!warn] Treat such figures with care. They come from a company that sells the cure. The mechanism (blocked means described by others) is easy to check yourself: ask an assistant about your own product.

> [!more] Most of this isn't new
> Content in the HTML, honest status codes, clear labels, a documented API: that is good craft for search engines, for screen readers and for slow phones. Agents have only made it more expensive to do without.

## Architect's move

- Send an agent to do your most important task, and watch. Note the first gate at which it stops.
- Repair that one, and send it again.


*(Personal study notes paraphrased from 'Adapting Web Applications for AI Agents' (DeepLearning.AI × Ora). Ora sells the scoring service the course uses; its research figures are quoted as its own. Several standards named here were drafts in late 2026. Not affiliated; for personal revision.)*
