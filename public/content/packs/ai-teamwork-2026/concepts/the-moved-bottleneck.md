# The bottleneck has moved

> Widen the road before the bridge, and you get a longer queue at the bridge.

> [!key] AI makes **writing** code much faster. Features ship when they are **decided, reviewed, tested and released**, and those steps haven't sped up by themselves. So work piles up in front of the slowest of them. In the course's case, a team opened 94% more changes and released only 12% more features. To get faster, look for the queue, not for more code.

| Per sprint | Before AI | Six months later | After changing how they worked |
|---|---|---|---|
| Changes opened | 34 | 66 | 78 |
| **Features released** | **8** | **9** | **14** |
| Hours until first review | 4 | 12 | 6 |
| Work redone or reverted | 8% | 19% | 9% |

*(An invented company, made to teach. The pattern is what matters.)*

## Why a limit makes you faster



```viz
{"type": "sim", "model": "reviewQueue", "title": "The review queue", "caption": "Coders open ten changes a day, reviewers manage five. Lower the limit on open reviews and watch the waiting time, and what gets finished."}
```

When the queue has a limit, whoever has just finished coding can't put another change on the pile. So they do what is really needed: **help review**. More gets finished than while the pile was still growing. The lower the limit, the sooner that starts and the shorter the wait. *(A simplified model with assumed rates.)*

> [!tip] The limit belongs at the **slowest** step. Many teams have one on "in progress", from the days when writing was slow, and none on "in review", where everything now lies waiting.

## The six new queues

Review; redoing what was built on a misunderstanding; endless weighing of options; waiting for somebody to decide; merging changes that contradict each other; and everything outside engineering, such as legal, design and support.

> [!more] More code isn't more value
> Every change has to be read, tested, run and maintained. Counting changes or tokens rewards exactly what fills the queue. Count what reaches users and stays there.

## Architect's move

- Find the column with the oldest cards. That is your bottleneck.
- Change **one thing** per sprint and measure waiting time and rework.


*(Personal study notes paraphrased from 'Adapting Teamwork for AI-Assisted Software Development' (DeepLearning.AI × Microsoft). The company in the case study is invented by the course. Not affiliated; for personal revision.)*
