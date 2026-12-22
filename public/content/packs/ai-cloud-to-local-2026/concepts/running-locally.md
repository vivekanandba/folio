# On your own machine

> "Local" doesn't mean "under the desk". It means: you decide who reads along.

> [!key] A local model runs on a computer **you** control: laptop, office server, your own cloud. The code stays there, and a run costs only electricity. In exchange you have to make it **fit**: the weights, the space for the conversation, and your ordinary work, all in the same memory. It will be slower, and weaker than the largest ones.

## Does it fit?

**Weights ≈ parameters × bits ÷ 8.** Twelve billion parameters at 8 bits: about 12 GB.



```viz
{"type": "what-if", "title": "How much memory do the weights take?", "compute": "modelMemory", "inputs": [{"key": "paramsB", "label": "Parameters", "min": 1, "max": 70, "step": 1, "value": 12, "unit": "billion"}, {"key": "bits", "label": "Bits per number", "min": 4, "max": 16, "step": 4, "value": 8}], "output": {"label": "For the weights alone", "unit": "GB", "decimals": 1}, "caption": "Add the conversation (the longer, the more) and everything else that is running. A quarter of the memory should stay free."}
```

Fewer bits: smaller, and a little less exact. See [quantisation](#/pack/ai-vllm-inf-2026/concept/quantization).

## Keep the conversation short

A long context takes memory and makes everything slower. So: small tasks, fresh starts, 40,000 tokens instead of 200,000. What sounds like a limit is a good habit anyway.

> [!warn] **Local isn't automatically safe.** The model runs at home, but the agent can still call web pages and send files. Privacy depends on **both**. And some model files can run code when they are loaded: take them only from sources you trust.

> [!more] Half and half
> Often the best compromise: plan in the cloud with a strong model, carry out locally. But then the plan, and whatever the large model reads for it, does leave the building. If that mustn't happen, half and half isn't an option.

## Architect's move

- First test in the chat window whether the model runs smoothly at all. Only then connect the agent.
- Include your time in the cost. A free model you wait for isn't free.


*(Personal study notes paraphrased from 'AI Coding Workflows: From Cloud to Local' (DeepLearning.AI × JetBrains). Its figures come from single runs building one small app. Not affiliated; for personal revision.)*
