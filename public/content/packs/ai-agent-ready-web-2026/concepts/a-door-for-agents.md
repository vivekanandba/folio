# A door instead of a window

> Watching a machine click through your menus is like posting a letter through a keyhole.

> [!key] Agents can operate pages meant for people: slowly, expensively, unreliably. Better to offer **tools**. On the server through an API or [MCP](#/pack/ai-mcp-2026/concept/mcp-architecture), or in the page itself (**WebMCP**): the page registers functions such as `book_flight(from, to, date)`, and the agent calls them instead of hunting for the button.

| | Clicking | Tool in the page |
|---|---|---|
| "Find yoga leggings" (vendor's test) | 41 s, 17 turns | 6 s, 3 turns |
| After a redesign | Breaks | Still works, if you keep the function |
| Who decides what is possible | The agent, by trying | You, by what you offer |

## Good tools

- **Whole tasks, not gestures.** `book_flight`, not `click_button`.
- **Named with verbs, described like instructions**, with exact input.
- **Marked:** does it only read, or does it have consequences?
- **The same rules as for people.** The tool calls the same functions as your buttons, with the same checks.

## Tools are not know-how

The course's example is a trap: *find a flight under $400 with a carry-on bag.* The agent finds one for $389 and starts booking. With bag and fees it costs $441. It had every tool and had not been told to **add the fees before comparing**. That belongs in a [skill](#/pack/ai-agent-skills-2026/concept/what-is-a-skill): the procedure your best employee would follow.



```viz
{"type": "annotated", "title": "$389 or over budget?", "prompt": "Add it up. Tap each step.", "points": [{"label": "Fare", "value": 1, "note": "$389"}, {"label": "+ carry-on", "value": 2, "note": "$427"}, {"label": "+ mandatory fees", "value": 4, "note": "$441. Over the $400 limit, by $41."}]}
```

> [!warn] What visitors have written on your site (reviews, comments, profiles) also reaches the agent. Someone may hide instructions there. **Mark foreign text as untrusted**, and don't let a tool with consequences depend on it.

## Architect's move

- Offer three tools for the three most common tasks, not a hundred.
- Watch where agents go wrong, and write that down as instructions.


*(Personal study notes paraphrased from 'Adapting Web Applications for AI Agents' (DeepLearning.AI × Ora). Ora sells the scoring service the course uses; its research figures are quoted as its own. Several standards named here were drafts in late 2026. Not affiliated; for personal revision.)*
