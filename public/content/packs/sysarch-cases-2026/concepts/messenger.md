# The messenger: which wire goes to Asha?

> Finding the message is easy. Finding the **phone** is the problem.

> [!key] For a message to arrive at once, the server must be able to speak **first**. So each phone keeps a line open (**WebSocket**) to one of many servers. Ravi's phone hangs on server 3, Asha's on server 41. A **connection register** knows who is where. If Asha isn't connected, the message waits in the database until she comes back.

## The journey of a message

1. Ravi's phone sends it over its open line to server 3.
2. It is **stored**. From now on it can't get lost.
3. The register says: Asha is on server 41.
4. Server 41 sends it down Asha's line.
5. No entry? Then a push notification, and the message is fetched on the next start.



```viz
{"type": "annotated", "title": "Why not simply ask every few seconds?", "prompt": "Two ways to find out. Tap each.", "points": [{"label": "A million phones asking every 5 seconds", "value": 4, "note": "200,000 questions a second, and nearly every answer is: nothing new."}, {"label": "An open line", "value": 1, "note": "Quiet, until there is something. Then at once."}]}
```

## Groups and channels

In a group of ten the message is delivered to each member. In a channel with 100,000 it's the [celebrity problem](#/pack/sysarch-cases-2026/concept/photo-feed) again: store it once, tell those who are online, and the others fetch it when they look.

> [!warn] Lines break off all the time: a lift, a tunnel, a server restart. Then the same message may arrive **twice**. Give each one a number from the sender's phone, and the receiver discards what it already has.

> [!more] What order are they shown in?
> Clocks on phones are wrong. So let the server number the messages **within a conversation**. Between two different conversations nobody cares. An index on conversation and number then finds "the last fifty" at once.

## Architect's move

- First store, then deliver. Never the other way round.
- Whoever holds a connection is **not interchangeable**. Restart such servers one at a time, and give the phones time to come back.


*(Personal study notes paraphrased from 'Software Architecture & System Design: Practical Case Studies' (Michael Pogrebinsky, Udemy). Not affiliated; for personal revision.)*
