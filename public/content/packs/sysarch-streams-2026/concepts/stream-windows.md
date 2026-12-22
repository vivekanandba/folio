# Windows: counting what never stops

> A stream has no end, so "how many?" needs a second half: "...since when?"

> [!key] To count, average or detect anything over an endless stream, cut it into **windows**. **Tumbling** windows sit end to end. **Hopping** windows overlap, so results come more often. A **sliding** window moves with every event, so nothing can hide. A **session** window follows one user's activity and ends when they go quiet.

## The four

| Window | Length | A new one starts | An event lands in |
|---|---|---|---|
| **Tumbling** | Fixed | When the last one ends | Exactly one |
| **Hopping** | Fixed | Every *hop*, shorter than the length | Several |
| **Sliding** | Fixed | With every event | Many |
| **Session** | As long as the activity lasts | When a user becomes active | One, per user |

## The edge problem

An alarm fires above ten errors in a window. Eleven errors arrive in two seconds, and a window happens to end in the middle: five on one side, six on the other. Neither window has more than ten. **The alarm never fires.**



```viz
{"type": "sim", "model": "windows", "title": "Find the blind spot", "caption": "Press the burst button with \"New window every\" equal to the length: the burst is split and no alarm fires. Set \"New window every\" one second lower and try again."}
```

Overlap is the cure, and it has a price. Hop every second over a ten-second window and each event is held and counted in ten windows at once.

> [!warn] A hop **longer** than the window leaves gaps between windows. Events that fall in a gap are never counted at all.

## Sessions are different

A session window belongs to one key: one user, one device. It grows while events keep coming and closes after a quiet spell. Choosing that quiet spell is the hard part: too short and one visit becomes two; too long and memory fills with people who left. There is one open window per active user, so split the users over several workers.

> [!more] Where sliding windows earn their cost
> Rate limiting. "No more than 100 requests in any 60 seconds" has to be true of *every* 60 seconds, not of the ones that start on the minute. With a tumbling window a client can send 100 at 0:59 and 100 more at 1:01.

## Architect's move

- Start with tumbling. Move to hopping when a person watches the result or a pattern may cross an edge.
- Use sliding when a rule must hold at every moment, and check what it will cost at your volume.
- Decide [which clock](#/pack/sysarch-streams-2026/concept/late-events) the window runs on.


*(Personal study notes paraphrased from M. Pogrebinsky's course, §8. Not affiliated; for personal revision.)*
