# The search box that finishes your words

> You type "wea". Before you've lifted your finger, "weather" is there.

> [!key] Suggestions must arrive **faster than you type**. There's no time for calculating. So everything is worked out **in advance**: for each beginning of a word, a ready list of the ten most frequent completions. Asking is then just looking up. Counting goes on in the background, every half hour or so.

| Beginning | Ready list |
|---|---|
| `w` | weather, whatsapp, walmart, … |
| `we` | weather, wetransfer, web, … |
| `wea` | weather, weather tomorrow, wearable, … |

## Two halves that hardly know each other

**Looking up:** tiny, extremely fast, for every key press. **Collecting:** large, slow, at leisure. It counts what was searched for, calculates new lists and swaps the old ones for them. If collecting fails, the suggestions are a little out of date. Nobody notices.



```viz
{"type": "annotated", "title": "What makes it fast?", "prompt": "Three tricks. Tap each.", "points": [{"label": "Results worked out in advance", "value": 4, "note": "One lookup instead of a search."}, {"label": "Only every second or third key press asks", "value": 2, "note": "If you type quickly, you don’t want the steps between."}, {"label": "The phone remembers \"we\"", "value": 3, "note": "When you delete a letter, the answer is already there."}]}
```

> [!warn] Spread the beginnings by first letter, and the server with "s" suffocates while "x" sleeps. So divide by **load**, and give a beginning that suddenly becomes hot several copies.

> [!more] Not everything needs counting
> For "which ten are the most frequent?" a **sample** is enough. Whether "weather" was searched for 80 million times or 81 changes nothing about its place. For rare completions it does matter, but they aren't in the top ten.

## Architect's move

- Ask of every slow calculation: must it happen **now**?
- Filter the suggestions. What is frequent isn't always something you want to suggest.


*(Personal study notes paraphrased from 'Software Architecture & System Design: Practical Case Studies' (Michael Pogrebinsky, Udemy). Not affiliated; for personal revision.)*
