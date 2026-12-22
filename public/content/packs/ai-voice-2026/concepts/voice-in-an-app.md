# Voice inside an app: one shared state

> The user says "put it in the middle", then clicks a corner. Both must count.

> [!key] A voice agent inside a product must stay in step with the screen. Use **one channel of typed messages, open for the whole session, that either side can use**: the agent tells the app what to show, the app tells the agent what was clicked. And let exactly **one side own the state**: the app.

## Three things that must happen at once

- The user **speaks** → the screen changes.
- The user **clicks** → the agent knows, in the middle of the conversation.
- Something **changes** → the other side hears of it straight away.

Miss one, and voice and screen drift apart.

## Two rules that save the experience

1. **Always end with speech.** If the agent's turn ends with a silent action, the user hears nothing and thinks it has crashed.
2. **The app owns the state.** After each change it sends the full state, and the agent believes it over its own memory. Language models are poor at keeping an exact state in mind over many turns.



```viz
{"type": "annotated", "title": "Who sends this message?", "prompt": "Tap each message.", "points": [{"label": "show the board", "value": 2, "note": "Agent → app. The user asked for it by voice."}, {"label": "user clicked top left", "value": 3, "note": "App → agent. Otherwise the agent plays on from an old board."}, {"label": "here is the whole board", "value": 4, "note": "App → agent, after every move. This is the truth."}]}
```

> [!warn] **Keep your key on the server.** The browser asks your server for a short-lived token and uses that. A key in the browser belongs to everyone who opens the developer tools.

> [!more] Voice and screen are partners
> Speaking is the quicker way to say what you want: *"a flight to Delhi on Friday morning"*. Reading is the quicker way to compare eight flights. Good products ask by voice and answer on the screen.

## Architect's move

- List the messages and give each a name, a direction and a shape before you write a prompt.
- Let voice call the same functions as the buttons. Two code paths become two behaviours.


*(Personal study notes paraphrased from 'Voice for AI Agents and Applications' (DeepLearning.AI × Vocal Bridge). The course is taught by the vendor of one such platform; the ideas are kept here, the product's commands are not. Not affiliated; for personal revision.)*
