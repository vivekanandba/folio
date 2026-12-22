# Index, replicate, partition — and what CAP makes you choose

> Replicas each hold all of the data. Shards each hold some of it.

> [!key] Three separate techniques. An **index** makes a lookup faster. **Replication** keeps copies, so data survives and reads spread out. **Partitioning** (sharding) splits data that no longer fits on one machine. Copies on different machines can disagree, and when the network between them breaks you must choose: refuse the request (**consistency**) or risk an old answer (**availability**).

| Technique | Buys | Costs |
|---|---|---|
| **Index** | A jump instead of a full scan | Space, and slower writes: every insert updates every index |
| **Replication** | Failover, more read capacity | Copies can lag or disagree |
| **Partitioning** | More data and load than one machine can hold | Something must know which shard has what |

> [!tip] Match the technique to the noun in the problem. "Queries are slow" → index. "We can't lose data" → replicate. "It doesn't fit" → partition.

## A leader and its followers

The usual arrangement: one **leader** takes every write and streams it to **followers**, which can answer reads. Copying takes time, and that gap is where the trouble lives.



```viz
{"type": "sim", "model": "replication", "title": "Leader and followers", "caption": "Kill the leader and count the lost writes. Then make writes wait for the followers, and look at what each write now costs. With no followers nobody can take over: writes stop for 12 seconds while the machine restarts, and here we assume its disk survived."}
```

- **Asynchronous:** writes are quick, followers trail, and a dead leader takes the last few confirmed writes with it.
- **Synchronous:** nothing confirmed is lost, and every write pays for the trip.

## Quorums: agreeing without a leader

*(Beyond the course.)* Keep **N** copies. A write waits for **W** of them; a read asks **R** and takes the newest. If **R + W > N**, the two groups must share at least one copy, so a read always meets the latest finished write.



```viz
{"type": "sim", "model": "quorum", "title": "Turn the quorum knobs", "caption": "Start at W=1, R=1 and watch stale reads. Raise either until the overlap reaches 1. Then kill nodes: writes and reads carry on among those still alive, until too few are left.", "params": {"n": 3, "w": 1, "r": 1}}
```

> [!warn] The overlap promise is about writes that **finished**. Two clients writing at once, or a write that reached only some copies before failing, still need a rule for which version wins.

## CAP

When the network splits a distributed store in two (a **partition**), a node cut off from the rest has a choice for each request:

- **CP** — return an error rather than an answer that may be wrong. *"One item left", a bank balance.*
- **AP** — answer with what it has, which may be old. *A like count, a view counter.*

The rest of the time you can have both. "CA" describes a single machine, which has no network to break.

> [!more] It is a dial, and you set it per kind of data
> The same shop can run its stock count CP and its product reviews AP. And the C in CAP (every read sees the latest write) is not the C in ACID (the rules are never broken).

## Architect's move

- For each kind of data, finish the sentence: *"during a network split I would rather show ___ than ___."*
- Replicate for safety, partition for size. Most large systems do both at once.
- What to store in the first place is [a separate choice](#/pack/sysarch-data-2026/concept/choosing-a-store).


*(Personal study notes paraphrased from M. Pogrebinsky's course, §6. Not affiliated; for personal revision.)*
