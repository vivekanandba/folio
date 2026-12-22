# Look for yourself

> "✓ Successfully completed" is a sentence. Not a test.

> [!key] A model describes its work with the same confidence whether it's right or wrong. A pattern that keeps coming back: **right place, wrong detail, confident tone**. So: run it, open the file, click the button, look at the value. And read the **explanation** too: it's often there that you notice the code doesn't do what it says.

## Five jobs, five typical faults

| Job | What went wrong in the course |
|---|---|
| **Simplify** | Nicer code, but the list now came out **backwards** |
| **Test** | It tested a delete function that **doesn't exist** |
| **Speed up** | Good code, wrong explanation of it |
| **Find a bug** | Right function, and a repair that still crashes on the empty case |
| **Write** | Used a library and forgot to import it |



```viz
{"type": "annotated", "title": "Which check would have caught it?", "prompt": "Tap each fault.", "points": [{"label": "List comes out backwards", "value": 3, "note": "Run old and new with the same input."}, {"label": "Test for something that doesn’t exist", "value": 2, "note": "Run it: it fails at once."}, {"label": "Crashes on the empty case", "value": 4, "note": "Try the empty case. Always."}]}
```

## The green test that proves nothing

"Repair the failing test" can always be done by changing the **expected value**. Sometimes that's right: in one example the test really was wrong, and a calculation on paper showed it. So ask each time: *was the test wrong or the program?* and have it shown to you.

> [!warn] Working and **wanted** are two questions. The page reacts at once to every choice, fine, but you'd rather press a button first. Only you know that.

> [!more] Old code nobody understands
> Have it explained, and have a description written: say **for whom** and in what form. That makes a good first draft. It says what the code does. **Why** it was written like that isn't in it; that you must add. And check the rules of your company before you paste its code anywhere.

## Architect's move

- With every change, try the empty, the very large and the wrong input.
- Compare: same input, old version, new version.


*(Personal study notes paraphrased from 'Pair Programming with a Large Language Model' (DeepLearning.AI × Google), 'Build Apps with Windsurf's AI Coding Agents' (DeepLearning.AI × Windsurf) and 'Vibe Coding 101 with Replit' (DeepLearning.AI × Replit). The tools shown have changed since filming; the habits have not. Not affiliated; for personal revision.)*
