# The same words on both sides

> It learnt with "Please answer the following question about Python:". In use somebody leaves that out. Nobody notices, except the users.

> [!key] A tuned model has got used to a certain **form**. If it gets a different one in production, quality falls, quietly, without any error message. This gap between training and use is called **skew**. The cure is simple: **one** template, in **one** place, used by both sides.

| In training | In use | |
|---|---|---|
| Instruction + question | Instruction + question | Good |
| Instruction + question | Question only | Worse, and nobody says so |
| "Python question:" | "Question:" | A small gap. It adds up |



```viz
{"type": "annotated", "title": "Where does skew creep in?", "prompt": "Three gaps. Tap each.", "points": [{"label": "The template was copied, then changed on one side", "value": 4, "note": "The classic."}, {"label": "In training clean sentences, in use typing on a phone", "value": 3, "note": "Users don’t write like your examples."}, {"label": "Product names have changed since", "value": 2, "note": "The world moves on."}]}
```

> [!warn] Your evaluation doesn't notice: it uses the **training** template. Test the whole path, exactly as a user's question takes it.

> [!more] At once or overnight?
> **At once**, over an address: for a chat. **As a batch**: a week's reviews overnight, cheaper and with nobody waiting. A question before building: does anyone actually need the answer right away?

## Architect's move

- The template is code: one file, a version, a test that both sides use it.
- Now and then draw 50 real questions from production and compare them with the training data.


*(Personal study notes paraphrased from 'LLMOps' (DeepLearning.AI × Google Cloud). The model tuned there has since been retired; the practices remain. Not affiliated; for personal revision.)*
