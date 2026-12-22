# A skill is a folder the agent opens when it needs it

> If you have explained it three times, write it down once.

> [!key] A **skill** is a folder with a `SKILL.md` file in it: a name, a description, and instructions. It can also hold reference documents, scripts and templates. The agent always sees the **name and description**; it opens the rest only when a task matches. That is **progressive disclosure**, and it is why an agent can own hundreds of skills without drowning in them.

## Before and after

Every Monday you upload a spreadsheet, paste the rules for moving budget, describe the numbers you want and the shape of the report. With a skill you upload the spreadsheet and say *"analyse this week's campaign"*. Same model, same data. The method moved from your prompt into a folder.

## Three layers

| Layer | What it holds | When it is loaded |
|---|---|---|
| **Metadata** | Name and description | Always |
| **Instructions** | The body of `SKILL.md` | When a task matches |
| **Resources** | References, scripts, templates | Only if the instructions call for them |



```viz
{"type": "what-if", "title": "What do idle skills cost?", "compute": "tripTime", "inputs": [{"key": "trips", "label": "Skills installed", "min": 1, "max": 300, "step": 1, "value": 100}, {"key": "ms", "label": "Tokens for each name and description", "min": 20, "max": 300, "step": 10, "value": 100}], "output": {"label": "Always in the context", "unit": "tokens", "decimals": 0}, "caption": "The instructions behind each one may run to thousands of tokens. They cost nothing until opened."}
```

## What belongs in one

- **Expertise:** house style, a review checklist, how *your* company counts a customer.
- **A repeated procedure:** the weekly report, preparing for a client call.
- **A new ability:** filling in PDF forms, building slides, with scripts that do the exact parts.

> [!tip] Two properties make skills worth the trouble. They are **portable**: an open format, usable in different agents. And they **combine**: a brand skill, a slides skill and an analysis skill together make a finished deck.

> [!more] What the agent must be able to do
> Very little: read and write files, and run commands. That is the bet behind skills. Instead of a special agent for each job, take **one general agent** and give it the knowledge for the job at hand.

## Architect's move

- Look through your last month of prompts. Whatever you pasted more than twice is a skill.
- Then learn [how to write one](#/pack/ai-agent-skills-2026/concept/writing-a-skill), and [when not to](#/pack/ai-agent-skills-2026/concept/skill-or-tool).


*(Personal study notes paraphrased from 'Agent Skills with Anthropic' (DeepLearning.AI × Anthropic). Not affiliated; for personal revision.)*
