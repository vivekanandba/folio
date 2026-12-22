# Extraction: a form for messy text

> The cheapest use of function calling involves no function at all.

> [!key] To fill in arguments, a model must find facts in text. So **describe the facts you want as if they were arguments** and force the call: out comes structured data. **Tagging** gives one verdict on the whole text (tone, language). **Extraction** finds **every** item of a kind, usually as a list.

"Mary had a little lamb" with `ownership(owner, thing)` gives `owner="Mary", thing="lamb"`. Nobody ever runs `ownership`.

## Shape matters

Names and addresses as **two lists** work until somebody has three addresses, and then nobody knows what belongs to whom. Use a list of **records**, each with a name and its addresses. The structure of your form should be the structure of the facts.

## Permission to say nothing



```viz
{"type": "annotated", "title": "\"Joe is 30, his mum is Martha.\" How old is Martha?", "prompt": "Tap each version of the form.", "points": [{"label": "Age is required", "value": 1, "note": "Martha: 0, or some other invention. The form had to be filled in."}, {"label": "Age is optional", "value": 3, "note": "Often left empty, sometimes guessed."}, {"label": "Optional, and \"don’t guess\"", "value": 4, "note": "Left empty. That is the right answer."}]}
```

> [!warn] A required field for something the text doesn't say is **an order to invent it**. Make fields optional, say "do not guess", and allow an empty list.

## Long texts

Split, extract from each piece, combine, remove duplicates. And test with a text that contains **nothing**: the right answer is an empty list.

> [!more] What the text talks about, and what it is
> Asked for "papers", a model listed the article itself. And examples inside a text ("Paper A by Author A") were extracted as real. Say what is meant: *"papers mentioned in this article, not the article itself, not made-up examples."*

## Architect's move

- Use named fields with descriptions and fixed choices wherever possible.
- Check against the source: does the extracted email address actually appear in the text?


*(Personal study notes paraphrased from 'Function-Calling and Data Extraction with LLMs' (Nexusflow) and 'Functions, Tools and Agents with LangChain' (LangChain), both DeepLearning.AI. Not affiliated; for personal revision.)*
