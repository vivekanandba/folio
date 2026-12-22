# Choosing a team and a way of working

> Two identical teams, two ways of working, two different results.

> [!key] There is no best set-up, only one that suits the **project**. Ask: **What happens if it goes wrong?** **How broad are the people?** **How closely are the parts connected?** **How urgent is it?** **How clear is the goal?** **Can it be undone?** From the answers follow the team, the way of working together, and what the work is steered by.

## Three teams

| Team | Strong in | Suits |
|---|---|---|
| **Specialists together** (product, front end, back end, design, test) | Depth, independent checks | Regulated or risky work |
| **A pair** (product and engineering) | Agreement within minutes | Most new products |
| **Builders side by side**, each with a whole slice | Speed, no handing over | Experiments, internal tools |

"Generalist" doesn't mean knowing a little of everything. It means **depth in one field, and help from AI in the neighbouring ones**. The depth is what lets you notice when the AI is talking nonsense next door.

## What steers the work?



```viz
{"type": "annotated", "title": "What do you give the AI?", "prompt": "Tap each.", "points": [{"label": "A conversation", "value": 1, "note": "Quick, for experiments. Nobody can check later what was wanted."}, {"label": "An example", "value": 2, "note": "For looks and format: \"like this\"."}, {"label": "A specification", "value": 4, "note": "For serious work: people agree on it, and it is the best prompt you can write."}, {"label": "Tests", "value": 4, "note": "For clear rules: a tax form is right or wrong."}]}
```

## The same company, three ways

| Project | Team | Together | Steered by |
|---|---|---|---|
| Suggest categories, due in a month | Pair | Jointly, in short loops | Specification |
| Playground for ideas | Builders | In parallel | Conversation |
| Yearly tax form | Specialists | One after another | Tests |

> [!warn] Working in parallel only pays if the parts are **really** separate. Two agents that build half of the same thing each will produce two sensible halves that don't fit.

> [!more] Handing over costs more than it used to
> The reasons for a decision now often lie in a chat between one person and their AI, and nobody else has seen it. Write down **why**, not only what: in the specification or in a decision log.

## Architect's move

- Ask the six questions per project, not per company.
- See [spec-driven development](#/pack/ai-sdd-2026/concept/feature-cycle) for the third way of steering.


*(Personal study notes paraphrased from 'Adapting Teamwork for AI-Assisted Software Development' (DeepLearning.AI × Microsoft). The company in the case study is invented by the course. Not affiliated; for personal revision.)*
