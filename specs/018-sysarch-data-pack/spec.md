# Spec 018 — Building Blocks, Data & Patterns (sysarch §5–7) + storage machines

**Status:** agreed (user, 2026-12-22: "Whatever is fully complete, why don't
you get started on that? The architectural plans, RAG, Cerebras, voice agents")
**Constitution check:** Art. I (machines hand-written), Art. III (each model
lands with analytic tests), Art. VI (whitelisted models), Art. VIII (debriefs
claim only what the machine or rule set proves).

## Why

The architecture pack stops at §4 because §5–10 were empty templates. They are
written now. §5–7 are the vocabulary of every design discussion (what a broker
is for, why a shared database undoes a split, what CAP asks of you), and the
storage half has dynamics that prose cannot carry. specs/001 described those
machines and waited for the notes; this delivers them.

## What

A pack, `sysarch-data-2026`, in the Software hall: 6 concepts, 18 sessions.

1. `load-balancing` — one address, health, DNS versus GSLB versus balancer.
2. `message-brokers` — decoupling in time, buffering, queue versus stream.
3. `edge-gateway-cdn` — the gateway's three rules; distance as latency.
4. `choosing-a-store` — ACID as a transfer, the NoSQL three, big files.
5. `replication-and-cap` — index, replicate, partition; quorums; CAP.
6. `architecture-patterns` — tiers, microservices, events.

Two machines (specs/001):

- **`quorum`** — N, W, R and node reliability; sampled stale reads, exact
  availability, kill and repair.
- **`replication`** — a leader and followers; lag, sync or async, leader kill,
  promotion, writes lost.

## Decisions

- Quorum arithmetic is **not in the course**. It is marked "beyond the course"
  in the concept and named in the pack's source line.
- The notes' "Practical link" paragraphs describe the owner's employer's
  systems. The repository and the site are public, so **none of that goes into
  a pack**. A content test refuses the heading; names are refused by the
  private, git-ignored `.house-gates.denylist`.
- The notes class Cassandra as a document store with a caveat. It is left out
  rather than taught wrongly.

- Found while looking at these pages by day: the knob labels of every machine
  and what-if on a concept page were 1.17:1, near-invisible, since the day
  theme shipped. The in-browser audit measured one concept page, and that one
  has no machine. Fixed here, and a page with both joins the audit.

## Not in scope

§8–10 (the next pack). Network partitions inside the quorum machine.

## Acceptance criteria — each line names its gate

- [x] Quorum: consistency ≡ R + W > N, and availability equals the binomial,
      for every N ≤ 9 *(sim-models.test.ts)*
- [x] Replication: lag monotone; a kill promotes within 3 s; losses equal the
      backlog *(sim-models.test.ts)*
- [x] Both labs start unsolved and are won by the solution their debrief
      gives; the quorum lab has exactly one answer *(sim-models.test.ts)*
- [x] The blueprint is winnable and both designed traps fail *(blueprint.test.ts)*
- [x] Registries match the linter's lists *(content-contract.test.ts)*
- [x] No pack file carries the notes' "Practical link" heading
      *(content-contract.test.ts)*; that no such detail arrives reworded is
      held by the private denylist and by review
- [x] The concept page boots with both machines *(smoke)*
- [x] Knob labels on a concept page read in both themes *(e2e audit)*
- [x] Drills for the storage concept *(generators.test.ts)*
