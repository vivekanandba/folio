# Writing a skill that fires, and works

> A brilliant skill with a vague description never gets opened.

> [!key] The **description** decides *whether* a skill is used; the **body** decides *how well*. The description must say **what it does and when to use it**, in the words people really use. Keep the body short, link to detail, and choose how much **freedom** to leave: loose directions where many ways are right, an exact script where only one is.

## The description is the trigger

It is the only thing the agent sees before deciding.

| | |
|---|---|
| ❌ | "Helps with documents" |
| ✅ | "Fills in PDF forms and extracts their fields. Use when the user has a PDF form, or asks to complete, sign or read one" |

The name is lowercase with hyphens and matches its folder. The course suggests the *-ing* form: `analyzing-campaigns`.

## How much freedom?



```viz
{"type": "annotated", "title": "Choose the level on purpose", "prompt": "Tap each level.", "points": [{"label": "High", "value": 2, "note": "\"Write a friendly summary.\" Many good answers exist. Say what matters and step back."}, {"label": "Medium", "value": 3, "note": "A template or an example to adapt. There is a preferred way, and variation is fine."}, {"label": "Low", "value": 4, "note": "\"Run scripts/fill_form.py with these fields.\" One exact sequence; anything else breaks."}]}
```

Too little freedom makes a skill brittle. Too much makes it unpredictable. Ask: *if it does this differently, does something break?*

## Keeping it short

- The body under about 500 lines. Everyday things in it, rarities in `references/`.
- References **one step** away. A file that points to a file that points to a file will not be followed.
- For each script say whether to **run** it or **read** it.
- Exact work, such as sums, dates and file formats, goes in a script. The model decides; the script calculates.

## Test it

Write cases: a request, the input files, and what must be true of the result. Run them without the skill too: if there is no difference, you don't need it. Test on every model you will use, and test that it **stays closed** when the task is a different one.

> [!warn] A skill can contain scripts, and the agent will run them with your permissions. Read a skill from a stranger as carefully as you would a program from one.

## Architect's move

- Write the description last, when you know what the skill does. Then ask a colleague when they would use it.
- When it misbehaves, look first at whether it fired at all.


*(Personal study notes paraphrased from 'Agent Skills with Anthropic' (DeepLearning.AI × Anthropic). Not affiliated; for personal revision.)*
