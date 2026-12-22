# See, decide, click, look again

> A website is made for eyes and a mouse. The agent has neither.

> [!key] A browser agent goes round in a loop: **read** the page (its structure, a screenshot, or both), **choose one action** (click, type, scroll), **carry it out**, and look at what has happened. One action per round, and an upper limit on the rounds. **Reading** a page and **acting** on it are two different abilities, and many tasks need only the first.

## Two ways to see

| | Structure (HTML) | Screenshot |
|---|---|---|
| Shows | All text, names of buttons | What a person sees |
| Hard | Very long; much that's invisible | Small print; what's below the edge |

Both have blind spots. Cut the page off after 150,000 characters, and nobody is told that the end is missing.

## First: only read

"Give me all courses as a table" needs no click. Hand over the page and a **form** to fill in (title, address, level), and you get tidy data. If the question needs a second page, reading is no longer enough:



```viz
{"type": "annotated", "title": "Is reading enough?", "prompt": "Three tasks. Tap each.", "points": [{"label": "List all courses on this page", "value": 1, "note": "Yes. One page, one form."}, {"label": "What does the first course teach?", "value": 3, "note": "No. That is on another page: click."}, {"label": "Register me for it", "value": 4, "note": "No. And somebody should agree first."}]}
```

> [!warn] Asked for three courses on a subject when the page has only one, a model likes to deliver three. Say that fewer are allowed, or it fills the gap.

> [!more] Is there an easier way?
> Often a site has an interface for programs, or offers its functions to agents directly: see [a door for agents](#/pack/ai-agent-ready-web-2026/concept/a-door-for-agents). Clicking through pages is the slowest and most fragile way, and the only one that works nearly everywhere.

## Architect's move

- Try in this order: an interface, reading, clicking.
- Save a picture of the page for every step. Without it you'll never find out where it went wrong.


*(Personal study notes paraphrased from 'Building AI Browser Agents' (DeepLearning.AI × AGI Inc). Its results are the authors' own, on one website. Not affiliated; for personal revision.)*
