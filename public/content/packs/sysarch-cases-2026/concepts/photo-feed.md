# The photo feed: do the work before or after?

> One person posts. Fifty million phones want to know. When do you do the work?

> [!key] A timeline is **read** far more often than it is written to. So don't put it together when it is opened. Build it in advance: with every post, enter it in each follower's list (**writing ahead**). For someone with fifty million followers that takes too long, so their posts are fetched **on opening**. Doing one for most and the other for a few is called a **hybrid**.

| | Write ahead | Fetch on opening |
|---|---|---|
| Work on posting | One entry per follower | One entry |
| Work on opening | Read one list | Ask for every person followed |
| Goes wrong with | Famous authors | People who follow many |



```viz
{"type": "sim", "model": "timeline", "title": "Where do you draw the line?", "caption": "Authors with more followers than the limit are fetched on opening. Watch both figures as you move the limit."}
```

*(A simplified model with three assumed kinds of author: 200, 50,000 and 50 million followers. The reader follows 180, 15 and 5 of them.)*

## The rest of the system

- **Pictures** go into an object store, and only the address goes into the database. Delivery is through a [CDN](#/pack/sysarch-data-2026/concept/edge-gateway-cdn).
- **Searching for users** gets its own store, built for searching, and is kept up to date by events. Writing here, reading there: that is **CQRS**.
- **Pictures are made smaller** in the background. Nobody waits for that.

> [!warn] The ready-made list is a **copy**. If someone deletes a picture or unfollows, the copy is out of date until somebody corrects it. Decide how long that may take.

> [!more] How much is it?
> The course plans for 500 million pictures of 2 MB a day: a petabyte, every day. Such a sum takes one line, and it decides: this doesn't go into a database.

## Architect's move

- Work out the ratio of reading to writing. It tells you on which side the work belongs.
- Look for the exception that ruins the average. Here it is the celebrity.


*(Personal study notes paraphrased from 'Software Architecture & System Design: Practical Case Studies' (Michael Pogrebinsky, Udemy). Not affiliated; for personal revision.)*
