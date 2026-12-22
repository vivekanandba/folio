# Quick or clever: three ways to build a voice agent

> In a chat, a two-second pause is thinking. On the phone, it is a dead line.

> [!key] A **cascade** turns speech to text, asks a language model, and turns the answer back into speech. It is controllable and slow, and it loses the tone of voice. A **voice-to-voice** model hears and speaks directly: quick and natural, and hard to steer. The **two-agent** design uses both: a quick voice model holds the conversation and hands the hard questions to a clever agent behind it.

| | **Cascade** | **Voice-to-voice** | **Two agents** |
|---|---|---|---|
| Delay per turn | 1–3 s | 0.2–0.5 s | Quick reply; the deep answer follows |
| Hears *how* you said it | No, only the words | Yes | Yes |
| Your own tools and rules | Fully in place | Hard to connect | In place, called when needed |
| Finding a fault | Easy: every step is text | Hard | In between |

(Delays are the course's figures.)

## What tone carries

"Fine." can be agreement or the end of a friendship. Pace, hesitation and stress are lost the moment speech becomes text. For booking a table that hardly matters. For a worried patient it does.

## When has the user finished?

The hardest small problem in voice. Answer after too short a silence and you interrupt people who were only thinking. Wait too long and they ask "hello?".



```viz
{"type": "sim", "model": "voiceTurn", "title": "Whose turn is it?", "caption": "Shorten the wait and count the people you cut off. Lengthen it and listen to the silence. Then switch on the short filler sentence."}
```

*(A simplified model with assumed pauses and delays, not a measurement.)*

> [!tip] The **bridge line**: before doing anything slow, say something short. *"Let me check that for you."* The answer takes just as long. Most of the silence is gone.

> [!more] What else is in the box
> Microphone permission, echo removal, detecting speech, telling speakers apart, telephone lines, reconnecting, interruptions. Only one block of a voice system is about *your* product; the rest is plumbing, and that is why platforms for it exist.

## Architect's move

- Choose the cascade when every word must be controlled, and spend your effort on delay.
- Choose two agents when you already have a good text agent and need a natural conversation.
- Allow the user to interrupt, always.


*(Personal study notes paraphrased from 'Voice for AI Agents and Applications' (DeepLearning.AI × Vocal Bridge). The course is taught by the vendor of one such platform; the ideas are kept here, the product's commands are not. Not affiliated; for personal revision.)*
