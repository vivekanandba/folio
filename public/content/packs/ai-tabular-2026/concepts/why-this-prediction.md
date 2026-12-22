# Why does it say that?

> "The computer says no" is not a reason.

> [!key] Three questions, three pictures. **Why this case?** For one prediction, show which values pushed it up and which down. **What matters in general?** Collect that over many cases. **How does it react?** Change one column and leave the others as they are. All three explain **the model**, not the world.

| Question | Picture | Example |
|---|---|---|
| Why this patient? | Contributions, from the average to the result | Three blocked vessels +30 points, normal scan −3 |
| What matters overall? | All contributions of all patients | Blocked vessels ahead of everything else |
| How does it react? | A curve for one column | Higher maximum pulse, lower risk |



```viz
{"type": "annotated", "title": "From the average to this patient", "prompt": "Follow the contributions. Tap each. (Rounded.)", "points": [{"label": "Average: 45%", "value": 1, "note": "Where everybody starts."}, {"label": "Three blocked vessels", "value": 4, "note": "+30 points"}, {"label": "Other findings", "value": 3, "note": "+26 points altogether"}, {"label": "Normal scan", "value": 1, "note": "−3 points"}, {"label": "Result: 98%", "value": 4, "note": "45 + 30 + 26 − 3"}]}
```

> [!warn] **A contribution isn't a cause.** The model notices that patients with this medicine are more often ill. It would be absurd to stop the medicine. The explanation tells you what the model looks at. Whether that has anything to do with causes is another question entirely.

## What it's good for

- **Finding faults.** If the patient number is the most important column, something has leaked.
- **Talking to experts.** "It pays attention to the pulse" can be judged by a doctor. "98%" can't.
- **Being accountable** to those it concerns.

> [!more] Columns that belong together
> Height in centimetres and height in inches: the model needs only one, and the contributions are divided arbitrarily between them. So don't read too much into the order of columns that say the same thing.

## Architect's move

- For every important model, look at five single cases, not only at the summary.
- Ask of the top column: could we even have known this **at the time of the prediction**?


*(Personal study notes paraphrased from 'Tabular Foundation Models for Data Science Agents' (DeepLearning.AI × Prior Labs). The course is taught by the maker of the model it uses; its comparisons are quoted as its own. Not affiliated; for personal revision.)*
