# Giving your agent a voice, and a telephone

> Your agent is the brain. It needs ears, a mouth, and sometimes a phone.

> [!key] Two more places for voice. **In front of an agent:** a voice layer holds the conversation and passes real questions to your text agent, whose whole interface is *question in, answer out*. **As a tool:** the agent itself decides to make a call, just as it might send an email. Either way, your prompts, tools and tests stay as they are.

## In front of an agent

The voice layer handles greetings, turn-taking and "sorry, could you repeat that?". When a real question comes, it says a bridge line and asks your agent.

How does it know what is a real question? From the **description** you gave of your agent: what it is good at, and when to call it. Too vague, and it makes answers up; too broad, and it consults your agent about the weather.

> [!tip] **Text first.** Build and test the agent in writing. If it is wrong in text, a voice will only make it wrong more charmingly.

Speech is not writing. Shorten, drop the links, read numbers the way people say them. If the wording is legally fixed, ask for it to be read **word for word**.

## As a tool

"Call the patient and confirm 2 pm tomorrow." The model picks `make_phone_call`, as it would pick any [tool](#/pack/ai-mcp-2026/concept/mcp-primitives). Three parts make it work:

- **A caller with a fixed character:** who it is, how it talks, what it must never do.
- **A purpose, given for each call.** Required, because without it the caller has nothing to say.
- **A tidy result:** outcome, notes, where to find the transcript. Not the technical details.



```viz
{"type": "annotated", "title": "What goes where?", "prompt": "Tap each line.", "points": [{"label": "\"Be polite, say you are an assistant, never discuss prices\"", "value": 3, "note": "The caller’s fixed instructions."}, {"label": "\"Confirm 2 pm tomorrow\"", "value": 4, "note": "The purpose: different for each call."}, {"label": "\"Confirmed. Asked about parking.\"", "value": 3, "note": "The result, given back to the model."}]}
```

> [!warn] A phone call reaches a real person. Say that it is an automated assistant, respect recording and consent rules, limit which numbers it may dial, and let a human approve calls that matter.

## Architect's move

- Already have a text agent? Put voice in front of it; don't rebuild it.
- Give the call tool as few powers as an intern on their first day.


*(Personal study notes paraphrased from 'Voice for AI Agents and Applications' (DeepLearning.AI × Vocal Bridge). The course is taught by the vendor of one such platform; the ideas are kept here, the product's commands are not. Not affiliated; for personal revision.)*
