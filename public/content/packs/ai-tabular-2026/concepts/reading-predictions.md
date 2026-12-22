# Reading what it says

> "Ill" or "healthy" is an answer. "81%" is information.

> [!key] A good prediction comes **with its uncertainty**: a probability for yes-or-no questions, a **range** for numbers. How good it is can't be said with one number either. **Precision:** how many of those I flagged were right? **Recall:** how many of those that mattered did I flag? Which counts more depends on what a mistake costs.

## Yes or no

920 patients, some with heart disease. The model gives each a probability. **Where you draw the line is your decision, not the model's.**



```viz
{"type": "sim", "model": "threshold", "title": "Healthy, ill, and the line between", "caption": "The healthy score around 40, the ill around 40 plus the gap, each with some spread. Move the line, then change how common the illness is and watch precision.", "params": {"share": 20}}
```

*(A simplified model with assumed curves.)*

| | Really ill | Really healthy |
|---|---|---|
| **Flagged** | Hit | False alarm |
| **Not flagged** | **Missed** | Rightly left alone |

Precision = hits ÷ all flagged. Recall = hits ÷ all ill.

> [!warn] **"95% correct" can be worthless.** If 5% are ill and the model calls everyone healthy, it is right 95% of the time and finds nobody. So always look at what the simplest possible rule would achieve.

## How much?

"€76,000" sounds exact. "€76,000, and in eight cases of ten between 61,000 and 90,000" tells you how much to rely on it. A **narrow** range: sure. A **wide** one: guessing.

> [!more] Is 80% really 80%?
> Take all the cases for which it said 80%. If about 80 in 100 of them turned out that way, the model is **calibrated**, and you can calculate with its numbers. Many models rank well and are far too sure of themselves.

## Architect's move

- Work out what a miss and a false alarm cost. Then draw the line.
- For forecasts, give it what you know about the future: weekday, holiday, season.


*(Personal study notes paraphrased from 'Tabular Foundation Models for Data Science Agents' (DeepLearning.AI × Prior Labs). The course is taught by the maker of the model it uses; its comparisons are quoted as its own. Not affiliated; for personal revision.)*
