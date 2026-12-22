# Designing a marketplace: two customers, one system

> Hundreds of merchants need it correct. Millions of shoppers need it fast.

> [!key] A marketplace has two kinds of user who want opposite things, so it gets **two kinds of guarantee**: browsing stays available and may be slightly old; **stock and checkout** must be right. The order itself runs as a series of steps recorded as **events**, so that one that stops halfway can be found and finished.

## Different needs, different promises

| | Merchants | Shoppers |
|---|---|---|
| How many | Hundreds | Tens of millions a day |
| Speed | Under a second is fine | A product page in 200 ms |
| Must be | Correct stock (**CP**) | Browsing always up (**AP**), checkout correct (**CP**) |

## Say what you will not build

Payment and delivery go to outside companies. So do reviews and sign-up, in this exercise. Writing down what is **out** of scope is as useful as writing what is in.

With several people and outside services involved, draw a **sequence diagram**: who calls whom, in what order. Checkout is: work out the price, record the order and reserve stock, charge the card, book delivery, tell everyone.

## The order that stopped halfway

Card charged, and then the delivery company's system is down. A plain database row says "in progress" and nothing more.

So each step is written down as an event: *received, stock reserved, paid*. A **recovery** service looks for orders whose list stops short and carries on from the next step. The same list is the audit trail when a customer calls.



```viz
{"type": "annotated", "title": "What does the recovery service do?", "prompt": "Three orders, found stopped. Tap each.", "points": [{"label": "received", "value": 2, "note": "Next step: reserve stock."}, {"label": "received, reserved", "value": 2, "note": "Next step: charge the card. Ask the payment company first whether it was already charged."}, {"label": "received, reserved, paid", "value": 4, "note": "Next step: book delivery. Do not charge again."}]}
```

> [!warn] "Try that step again" is only safe if doing it twice does no harm. Send the payment company the same order reference each time, so a repeat is recognised.

## Making the shop fast

- Keep the merchant's large original photo; show shoppers a small **thumbnail**, from a CDN.
- Keep products in one store and a **search index** built from it beside it: written in one place, read in another.
- Cache the popular products and searches. Refresh them now and then.
- Run in several regions, and let a global load balancer send each shopper to the nearest one that is healthy.

> [!more] The course in one sentence
> From a vague request to an architecture by one repeatable route: questions, requirements, API, functional design, then one refinement per quality. The [method](#/pack/sysarch-streams-2026/concept/design-method) is what you keep; the diagram is different every time.


*(Personal study notes paraphrased from M. Pogrebinsky's course, §10. Not affiliated; for personal revision.)*
