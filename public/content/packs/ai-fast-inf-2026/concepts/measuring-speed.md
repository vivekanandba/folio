# Measuring speed: starts, streams, finishes

> "It's fast" is three different claims.

> [!key] Three numbers describe how a model's answer feels. **Time to first token (TTFT):** how soon anything appears. **Tokens per second:** how quickly the text flows. **Inter-token latency (ITL):** the gap between tokens, which is the same thing seen from the reader's side. **Total time** is what a program waits for; TTFT is what a person notices.

**Total ≈ TTFT + tokens ÷ tokens per second.**



```viz
{"type": "what-if", "title": "How long will it take?", "compute": "answerTime", "inputs": [{"key": "ttft", "label": "Time to first token", "min": 0.1, "max": 5, "step": 0.1, "value": 1.5, "unit": "s", "decimals": 1}, {"key": "tokens", "label": "Tokens in the answer", "min": 50, "max": 8000, "step": 50, "value": 800}, {"key": "tps", "label": "Tokens per second", "min": 20, "max": 2000, "step": 10, "value": 80}], "output": {"label": "Total time", "unit": "s", "decimals": 1}, "caption": "Short answers are ruled by the first number, long ones by the last."}
```

## Why speed matters more now

A plain answer is one pass. A reasoning model writes far more than it shows you: the course puts it at around a hundred times the tokens. Agents chain such calls, for more than a thousand times the tokens of a plain answer. Each call waits for the one before, so **every delay is multiplied by the length of the chain**.

## Measure it fairly

- Same prompt, same limit on the length of the answer, same place on the network.
- Take the time **yourself**, around the call. A provider's own figures leave out the network and your code.
- To get TTFT you must **stream**: without streaming there is no first token to time.
- Repeat it. One run tells you about one moment.

> [!warn] A benchmark is about a model, a provider, a length and a day. The course's table (one model, eight providers, measured by Artificial Analysis in June 2026) runs from about 30 to about 1,200 tokens per second. Such a table goes out of date in weeks, and this one was chosen by the company at the top of it.

> [!more] Fast start or fast finish?
> For a person reading, a quick start and a steady flow are enough: nobody reads a thousand tokens a second. For a program that needs the complete answer before it can act, such as a tool call, TTFT matters only as part of the total.

## Architect's move

- Decide who is waiting, a person or a program, and choose the number that matches.
- Set the target in seconds for the whole flow, not for one call.
- Next: [where the time goes](#/pack/ai-fast-inf-2026/concept/memory-wall).


*(Personal study notes paraphrased from 'Fast LLM Inference with Cerebras' (DeepLearning.AI × Cerebras). The course is made by the vendor whose chip it recommends; its figures are quoted as the course's own. Not affiliated; for personal revision.)*
