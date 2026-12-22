# The video service: one file becomes a thousand

> The film never stutters. It just gets a little blurry in the tunnel.

> [!key] An uploaded video is converted into **several qualities**, and each one is cut into **short pieces** of a few seconds. A small text file, the **manifest**, lists them all. The player measures how quickly the last piece arrived and chooses the quality of the **next** one. The server doesn't decide; the player does.

## Two kinds of people, two sets of rules

| | Those who upload | Those who watch |
|---|---|---|
| How many | Thousands | Hundreds of millions |
| What matters | Everything is **correct** and complete | It **always** plays |
| When in doubt | Rather an error than half a video | Rather a list that's a minute old than none |

The same system, and at two places the opposite decision. See [consistent or available](#/pack/sysarch-data-2026/concept/replication-and-cap).

## The way in

**Upload → convert → package and encrypt → announce.** Each step takes something from a queue and passes something on. If ten videos arrive at once, ten machines convert side by side.

> [!warn] Fifty gigabytes shouldn't pass **through** your web servers. They hand out a **signed address**: valid for a short time, for this one file only. The upload then goes straight to storage.



```viz
{"type": "annotated", "title": "What does the player do?", "prompt": "Tap each situation.", "points": [{"label": "Pieces arrive faster than they play", "value": 1, "note": "The next one in better quality."}, {"label": "Pieces arrive only just in time", "value": 3, "note": "The next one a step lower."}, {"label": "Nothing arrives any more", "value": 4, "note": "It plays what is in store and hopes."}]}
```

> [!more] What determines the size?
> Bitrate × length. Half the bitrate, half the size. That's why better compression pays off a thousandfold here: every film is stored in many qualities and delivered millions of times.

## Architect's move

- Ask **per group of users** what matters. "The system must be available" is too coarse.
- Popular films can be brought near the viewers in advance, at night.


*(Personal study notes paraphrased from 'Software Architecture & System Design: Practical Case Studies' (Michael Pogrebinsky, Udemy). Not affiliated; for personal revision.)*
