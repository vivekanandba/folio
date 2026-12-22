# Declarative and open-ended: loosening the grip

> Give it bricks, not houses. Or give it clay, and stand back.

> [!key] **Declarative:** you define a catalogue of blocks (title, figure, chart, button) and how each looks. The agent sends a **description** of a layout as data, and your front end draws it. **Open-ended:** the agent brings in a whole outside app, or writes new interface code that runs in a sandbox. More freedom, less certainty, at every step.

## Declarative, in two flavours

- **The agent arranges.** "A sales dashboard" becomes a title, three figures and two charts. New every time.
- **You arrange, it fills.** You design the layout once, the agent supplies the data. Predictable, without programming a component.

What travels is **data, not code**. So the same description can be drawn on the web, on a phone or in a chat app, each with its own look, and nothing it says can run on your users' machines.

## Open-ended, in two flavours

- **Bring in an app.** A whiteboard or a design tool appears inside your chat, in a frame of its own. It works at once, it looks like itself and not like you, and it is an app within an app.
- **Write it on the spot.** The agent generates the interface. Astonishing and uneven: slower, costlier, sensitive to every word of the prompt.

> [!warn] Code that a model wrote a second ago must never run with your page's rights. It belongs in an **isolated frame**, without access to the login, the data or the rest of the page.



```viz
{"type": "annotated", "title": "What crosses the wire?", "prompt": "Tap each to compare the risk.", "points": [{"label": "Controlled", "value": 1, "note": "A component’s name and its data."}, {"label": "Declarative", "value": 2, "note": "A description of a layout, made of your blocks."}, {"label": "Open-ended", "value": 4, "note": "Actual code. That is why it needs a sandbox."}]}
```

> [!more] The price of the middle
> A catalogue must be built before anything works at all, and layouts put together by a model are never quite as good as designed ones. It pays when you have many screens that few people use. For the one that everybody uses, build it by hand.

## Architect's move

- Ask how many different screens there will be, not how exciting each could be.
- Let popular layouts graduate: when many people ask for the same one, make it a [controlled component](#/pack/ai-gen-ui-2026/concept/controlled-ui).


*(Personal study notes paraphrased from 'Build Interactive Agents with Generative UI' (DeepLearning.AI × CopilotKit). The course is taught by the maker of one such framework; the ideas are kept here, its API is not. Not affiliated; for personal revision.)*
