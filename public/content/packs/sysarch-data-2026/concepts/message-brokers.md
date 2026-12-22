# Message brokers: don't make the caller wait

> The sender's job ends when the message is safely in the queue.

> [!key] A **message broker** puts a queue between sender and receiver, so they never have to be up at the same time. It gives you **decoupling** (the receiver can be down), **buffering** (spikes wait in the queue instead of crushing the service) and **publish/subscribe** (one event, many independent readers). The price is a little latency and an answer that arrives later.

## What a direct call costs

With a synchronous call, both sides must stay healthy and connected for the whole job. That is fine for a quick lookup and painful for "charge the card, reserve the stock, send the email". And there is nowhere for a spike to go: a promotion that floods the front end floods everything behind it at the same moment.



```viz
{"type": "sim", "model": "retryStorm", "title": "What a direct call does when the receiver fails", "caption": "Cause an outage. Callers retry, and the load grows exactly when the service can least afford it."}
```

A queue in the middle absorbs that. The receiver drains it at its own pace, and nobody retries.

## Two shapes of broker

| Shape | Examples | Think of it as |
|---|---|---|
| **Queue** | SQS, RabbitMQ, Azure Service Bus | A to-do list. A worker takes a message, does it, it is gone |
| **Event stream** | Kafka, Azure Event Hubs | A logbook. Many readers, each at its own place, and you can replay it |

> [!tip] Ask one question: **will anyone need to read this again?** If yes (analytics, rebuilding state, a consumer that doesn't exist yet), use a stream. If it is simply work to be done once, use a queue.

> [!warn] Many brokers promise **at-least-once** delivery, so a message can arrive twice. The receiver must cope: make the work [idempotent](#/pack/sysarch-lss-2026/concept/api-design), or a repeated "charge the card" does exactly that.

## When not to use one

When the caller needs the answer to continue: a login check, a price on the page. A queue there adds delay and complexity and removes nothing.

## Architect's move

- For each step in a flow, ask whether the *user* must wait for it. If not, publish and move on.
- Keep the broker inside your system; the outside world comes in through the [gateway](#/pack/sysarch-data-2026/concept/edge-gateway-cdn).
- This is the building block that [event-driven architecture](#/pack/sysarch-data-2026/concept/architecture-patterns) is made of.


*(Personal study notes paraphrased from M. Pogrebinsky's course, §5. Not affiliated; for personal revision.)*
