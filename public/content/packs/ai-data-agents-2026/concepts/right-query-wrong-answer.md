# Right query, wrong answer

> The sum is zero. The calculation is correct. In the hospital there are 10,000 people.

> [!key] A query can be **perfectly correct** and the answer wrong all the same, because the **data** doesn't mean what you think. The most frequent case: a zero that isn't a zero but "nobody reported anything". Checking the calculation twice doesn't help here. What helps is a look at a **second column** that ought to fit.

## The course's example

"How many people were admitted to hospital in Texas in July 2020?" The query adds up the column. Result: **0**. A second calculation by a different method: also 0. The agent remarks that zero is odd, and reports it all the same.

In the same file, in the column beside it: over **10,000** people in hospital there on 15 July. So the zeros are gaps. And the total for the whole country is too low as well, without anyone noticing.



```viz
{"type": "annotated", "title": "What finds the error?", "prompt": "Three checks. Tap each.", "points": [{"label": "Calculate the same thing a second way", "value": 2, "note": "Finds errors in the calculation. Here: 0 again."}, {"label": "Look at a related column", "value": 4, "note": "10,000 in hospital and nobody admitted? That can’t be."}, {"label": "Ask whether it is plausible at all", "value": 3, "note": "Zero, in Texas, in July 2020?"}]}
```

## Other ways data deceives

- **Empty isn't zero.** An average skips empty cells and includes zeros.
- **Counted twice:** joining two tables can multiply rows, and the total grows.
- **What does the column mean?** "Date": ordered, sent or paid?

> [!warn] Tell the agent that it may say **"the data doesn't show that"**. Otherwise it will make a sentence out of every zero.

> [!more] A second method is still useful
> The course has the agent calculate each result in two ways and speak up if they differ. That catches wrong filters and wrong totals. Just don't mistake agreement for truth: both looked at the same holes.

## Architect's move

- For every important column, write down one sentence: what does empty mean, what does zero mean?
- For each important figure, name a second one that must fit. Have both queried.


*(Personal study notes paraphrased from 'Building Your Own Database Agent' (DeepLearning.AI × Microsoft). Not affiliated; for personal revision.)*
