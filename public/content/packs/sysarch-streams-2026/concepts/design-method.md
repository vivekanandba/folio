# From a vague request to an architecture

> "Build something like Reddit." The method matters more than the answer, because there is no single answer.

> [!key] Five steps, always in this order. **Ask** questions. Write down **what it does** and **how well it must do it**. Define the **API**. Draw the **functional** architecture. Then go through the quality attributes **one at a time** and refine.

## Worked example: a discussion forum

**What it does:** sign up, post, comment, vote. The front page shows the most popular posts of the last 24 hours, where popularity = upvotes − downvotes.

**How well:** millions of users, 99% of requests under 500 ms, 99.9% available, never lose a post. A slightly old vote count is fine.

**API:** list the *things* (users, posts, comments, votes, images), give each an address, and pick a method for each action.

> [!tip] Two details worth remembering. Login is a **POST**, never a GET: a GET would put the password in the address, where logs and histories keep it. And every list is **paged**, because one day somebody's post has a hundred thousand comments.

**Functional architecture:** one service each for users, posts and comments, votes, and ranking.

## Two problems worth stealing

**The double vote.** A counter cannot tell whether you already voted. Store the votes themselves, one record per person and post, and count those. Add the time of each vote and "the last 24 hours" comes free.

**The front page.** Ranking every post on every visit is hopeless, and nobody needs it perfect to the second. A job ranks them every few minutes; the page reads a ready-made list.

## Then refine, one quality at a time

| For | Reach for |
|---|---|
| Scale | Load balancers, sharding |
| Speed | CDN, cache, index, vote totals stored with the post |
| Availability | Replicas, a broker, a second data centre |
| Never losing data | Replicas **and** backups |



```viz
{"type": "annotated", "title": "Why both replicas and backups?", "prompt": "Tap each accident.", "points": [{"label": "A disk dies", "value": 3, "note": "Replicas save you. Another copy takes over at once."}, {"label": "Someone deletes the wrong table", "value": 4, "note": "Replicas faithfully delete it too. Only a backup brings it back."}]}
```

> [!more] Keep a post's comments together
> Shard comments by **post first, comment second**, and all of one post's comments sit on one shard. Reading a page of comments asks one machine instead of all of them. The shard key should match the question you ask most.

## Architect's move

- Do not draw a box until you have written the numbers.
- Go through qualities one at a time. Each addition should answer to a line in the requirements.
- The parts themselves are in [building blocks](#/pack/sysarch-data-2026/concept/load-balancing) and [replication and CAP](#/pack/sysarch-data-2026/concept/replication-and-cap).


*(Personal study notes paraphrased from M. Pogrebinsky's course, §10. Not affiliated; for personal revision.)*
