# A request isn't a lock

> "Please never use DELETE." What if it does?

> [!key] In the instructions you can **ask** the agent only to read. Whether it can do anything else is decided by the **database**: give it an account that may only read, and only the tables it needs. Then even the cleverest attack ends with "permission denied". What it *should* do goes in the prompt. What it *can* do goes into the permissions.

## Three locks

1. **An account that can only read.** No writing, no deleting, no other tables.
2. **Fixed slots for values.** The query is fixed; the value travels separately and is never read as a command.
3. **Limits.** At most so many rows, at most so many seconds. A careless query over a billion rows is a breakdown too.

## Why fixed slots?

```sql
-- glued together: the value can become part of the command
"... WHERE state = '" + state + "'"
-- a slot: the value stays a value
"... WHERE state = :state"
```



```viz
{"type": "annotated", "title": "state = … ?", "prompt": "Two values. Tap each.", "points": [{"label": "Texas", "value": 1, "note": "Both work."}, {"label": "Texas’ OR ’1’ = ’1", "value": 4, "note": "Glued: every row comes back. In a slot: a state by that name doesn’t exist."}]}
```

That the value comes from the **model** makes it no better. The model got it from the user, or from a document somebody else wrote.

> [!warn] Reading is dangerous too. An agent that can read the salaries will tell somebody the salaries, if only they ask cleverly enough. So it may read only what **this person** may read.

> [!more] What about table names?
> A slot works for values, not for names of tables or columns. If the model is to choose one, compare its choice with a **list** of permitted names, and take the name from your list.

## Architect's move

- Log in with the agent's account yourself and run `DELETE FROM orders WHERE 1 = 0`, for each table it can read. That matches no row, so nothing is lost even if it's allowed. "Permission denied" is your proof.
- Rights for the agent: those of the person asking, never more.


*(Personal study notes paraphrased from 'Building Your Own Database Agent' (DeepLearning.AI × Microsoft). Not affiliated; for personal revision.)*
