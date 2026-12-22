# A large one to think, small ones to do

> You don't need a chief surgeon to hold the clamp.

> [!key] Much of a coding task is routine. So let a **strong model** plan, divide and check, and let **smaller ones** carry out single pieces. What makes it work is the **hand-over**: a note saying exactly what to do, in which files, following which pattern, and how to test it. The smaller the model, the more exact the note.

## What a good hand-over contains

1. The one task, in a sentence.
2. The files concerned, and those that are **off limits**.
3. The details it can't guess: field names, addresses, status codes.
4. A pattern to follow from the existing code.
5. The command that proves it.



```viz
{"type": "annotated", "title": "Which hand-over will succeed?", "prompt": "Tap each.", "points": [{"label": "\"Add complaints\"", "value": 1, "note": "The large model might. The small one invents."}, {"label": "\"Create complaints.py like orders.py; fields: id, text, date; test with pytest tests/\"", "value": 4, "note": "There is hardly anything left to guess."}]}
```

## Is it worth it?

In one comparison in the course: cost down by a fifth, time **up** by two fifths. In another, with a different agent and much cheaper models, the large model **alone** was both cheaper and faster than either way of dividing the same work. More hands need more coordination, and the large model writes notes and checks. For a tiny task, dividing costs more than it saves.

> [!warn] Cheap attempts that fail are dear. If the small model needs three rounds and then the large one after all, you have paid for four.

> [!more] What else you gain
> Each helper starts with an empty desk and only its own task in front of it. The main conversation doesn't fill up with file contents. That is often worth more than the price difference.

## Architect's move

- Let the large model check the small one's work, and let **tests** check both.
- Start with work that is dull and easy to test.


*(Personal study notes paraphrased from 'AI Coding Workflows: From Cloud to Local' (DeepLearning.AI × JetBrains). Its figures come from single runs building one small app. Not affiliated; for personal revision.)*
