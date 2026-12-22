# Cutting the work to size

> The small model isn't stupid. The piece was too big.

> [!key] What a strong model works out for itself, you have to provide for a small one: **small stages** with a test of their own, **few permissions**, a **limit** on the number of steps, and the instruction to report instead of tinkering. An instruction is only a request. What must hold belongs in the **settings**.

| Difficulty with small models | What helps |
|---|---|
| Goes round in circles | At most 12 steps, then stop |
| Damages files when editing | Write whole small files instead of patching |
| Wanders through the project | Name the files; switch off searching |
| "Repairs" things nobody asked for | Run the test once, report, stop |
| Changes the specification | No permission to write there |



```viz
{"type": "annotated", "title": "Request or rule?", "prompt": "The same wish, twice. Tap each.", "points": [{"label": "\"Please don’t change specs/\"", "value": 2, "note": "A request. It usually works."}, {"label": "No write permission for specs/, in the shell either", "value": 4, "note": "A rule. It doesn’t depend on whether the model listens."}]}
```

## Stage by stage

Not "build the app", but stage 1, test, look, stage 2. In the course's run, a fault turned up in the third stage. The large model wrote a short **repair order**, the small one carried it out. In a single long run it would have been buried under everything that came after.

> [!warn] Green tests from the same model that wrote the code prove little. Look yourself: open the page, fill in the form. It takes two minutes.

> [!more] It helps the large ones too
> Clear stages, named files, a test for each step: that makes every agent better, and every colleague. Small models only punish you sooner for leaving it out.

## Architect's move

- If a stage fails twice, **divide it** instead of trying a third time.
- Keep good hand-overs. They are templates for the next project.


*(Personal study notes paraphrased from 'AI Coding Workflows: From Cloud to Local' (DeepLearning.AI × JetBrains). Its figures come from single runs building one small app. Not affiliated; for personal revision.)*
