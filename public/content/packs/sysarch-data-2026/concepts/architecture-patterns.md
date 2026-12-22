# Three patterns: tiers, microservices, events

> A pattern is a guideline other people already paid to learn.

> [!key] **Multi-tier** splits a system by role and suits most systems to begin with. **Microservices** split the business logic into services that small teams own end to end, for when one codebase has become the bottleneck. **Event-driven** design replaces "call that service" with "announce what happened". With none of them you drift into the **big ball of mud**: everything talks to everything.

## Multi-tier

Three tiers cover most web systems: **presentation** (shows things), **application** (all the business logic), **data** (stores things). Each tier is a separate running program and calls only the next one. No skipping.

A **tier** is a separate process; a **layer** is a division inside one. An app with tidy layers is still one tier.

The weak spot is the middle. All the logic in one codebase means bigger and bigger machines, and more and more people editing the same files.

## Microservices

| | One application | Microservices |
|---|---|---|
| Suits | Small team, simple product | Many teams, complex product |
| A bug | Can take everything down | Is contained in one service |
| Overhead | Little | A distributed system, with all that brings |

Two rules decide whether you get the benefits:

1. **One capability per service.** Billing. Matching. Images.
2. **One database per service.** Share one and a column rename breaks two teams at once. Some duplicated data is the accepted price.

> [!warn] Services that share a database are a monolith with network calls: all of the cost, none of the independence. The test: **does a typical change touch one service and one team?**

> [!tip] Start with one application. Split it when it hurts, along the lines where it hurts.

## Event-driven

An **event** is an unchangeable statement that something happened: *OrderPlaced*. The sender publishes it to a [broker](#/pack/sysarch-data-2026/concept/message-brokers) and doesn't know who listens. Adding a listener changes nothing for the sender.

Two patterns build on that:

- **Event sourcing** — keep the list of events, not just the latest state. Today's balance is the sum of everything that happened. Nothing is ever deleted: a mistake is fixed by adding a **compensating** event. Snapshots save you from replaying years.
- **CQRS** — separate the side that writes from the side that reads. The read side keeps a ready-made view, updated by events. It is also how you "join" data owned by two services.

> [!more] What events cost
> The read side trails the write side by a moment, so a user can save something and not see it yet. And no one place shows the whole flow any more. That is why you measure and trace more, not less.

## Architect's move

- Default: three tiers, one application.
- Split by business capability when teams block each other, and split the data with it.
- Use events between services, direct calls where the user is waiting for the answer.
- The storage behind all this follows [its own trade-offs](#/pack/sysarch-data-2026/concept/replication-and-cap).


*(Personal study notes paraphrased from M. Pogrebinsky's course, §7. Not affiliated; for personal revision.)*
