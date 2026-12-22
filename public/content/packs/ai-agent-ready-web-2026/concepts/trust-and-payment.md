# Whose agent are you, and what may you do?

> "Are you human?" is the wrong question. The honest answer is no.

> [!key] At the checkout an agent has to answer three questions. **Who are you?** A signature shows which agent it is. **For whom do you act?** The user gives it a limited, revocable permission. **How do you pay?** With a payment that is bound to this purchase. And for the last step, a **person** should see the screen and agree.

## Puzzles stop the wrong ones

Picture puzzles fail in both directions: honest agents don't solve them and leave, while programs built to break them get through. Signed requests turn the question round: not *are you a human?* but *who answers for you?*

## Lend the key, don't copy it

| How the agent gets in | What it can do |
|---|---|
| **The user's password** | Everything, for ever, and nobody can tell it from the user |
| **A key for the whole account** | Nearly everything, until someone changes it |
| **A permission for this agent** | "See orders, not change them", for one hour, can be withdrawn |



```viz
{"type": "annotated", "title": "How much should it be allowed?", "prompt": "The more it can cost, the more a person must be involved. Tap each.", "points": [{"label": "Look up prices", "value": 1, "note": "No login needed."}, {"label": "See my orders", "value": 2, "note": "A permission to read."}, {"label": "Change the address", "value": 3, "note": "A permission to change, and a message to the user."}, {"label": "Pay €900", "value": 4, "note": "The user sees amount and recipient, and agrees."}]}
```

## The last mile

Most of the work needs no screen. One moment does: which seat, really this amount? For that, a site can send its **own small screen** into the assistant (an [app in a frame](#/pack/ai-gen-ui-2026/concept/declarative-ui)). The person decides on what they see, and the agent goes on.

> [!warn] An agent that says "the user has agreed" proves nothing. The consent has to come from a screen or a signature that **the agent can't produce itself**.

> [!more] An open construction site
> For identity, permission and payment there are several competing proposals, most of them drafts. Build on the ideas (signed identity, limited permission, consent bound to one purchase) and keep the particular protocol replaceable.

## Architect's move

- Give every permission an end date and an off switch.
- Record what was done by an agent, and for whom. Sooner or later someone will ask.


*(Personal study notes paraphrased from 'Adapting Web Applications for AI Agents' (DeepLearning.AI × Ora). Ora sells the scoring service the course uses; its research figures are quoted as its own. Several standards named here were drafts in late 2026. Not affiliated; for personal revision.)*
