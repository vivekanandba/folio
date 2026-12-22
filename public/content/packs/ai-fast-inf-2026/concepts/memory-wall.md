# The memory wall: hauling, not thinking

> Most of the time, the calculator is waiting for the numbers to arrive.

> [!key] To produce **one** token, a model uses **all** its weights (or, if it is a mixture of experts, all the active ones). On a GPU those weights sit in memory beside the chip and must be carried in, for every token. The carrying takes longer than the arithmetic. That is what "**memory-bound**" means, and it is why faster maths alone does not give faster text.

## A sum worth remembering

A model with 140 GB of weights, and memory that delivers 8 TB per second: 140 ÷ 8,000 = 17.5 ms for one pass over the weights. So one reader gets at most about 57 tokens a second from that memory, however strong the processor is.



```viz
{"type": "sim", "model": "llmServe", "title": "Haul the weights, do the maths", "caption": "Watch \"GPU doing math\" at batch size 1. Then raise the batch: the haul is shared, and each reader waits a little longer. This machine uses 1.5 TB/s memory.", "params": {"batch": 1}}
```

## Three ways out

- **Share the trip.** Carry the weights in once and use them for many readers: **batching**. Better total output, and each reader waits longer: on the machine above, about half as long again at a batch of 30, and double at 64.
- **Carry less.** Smaller numbers ([quantisation](#/pack/ai-vllm-inf-2026/concept/quantization)), or a model that uses only part of itself for each token.
- **Don't carry.** Keep the weights **on the chip**, beside the arithmetic. That needs a very large chip.

## The third way: a chip as big as a wafer

Chips are made many at a time on a round wafer, which is then cut up so that faulty pieces can be thrown away. Cut small, each piece has room for only a little fast memory.

The wafer-scale design does not cut. It connects **around** the faulty spots and keeps the whole wafer as one processor.

| (the course's figures) | GPU | Wafer |
|---|---|---|
| Fast memory on the chip | ~80 MB | 44 GB |
| Memory speed | 8 TB/s | 21,000 TB/s |
| What travels for each token | The weights | The token |

> [!warn] Comparing a wafer with **one** GPU flatters the wafer. It is a far larger, dearer and hungrier machine. The fair comparison is cost for each answer at the speed you need, and the course does not give it.



```viz
{"type": "annotated", "title": "What moves?", "prompt": "Tap each.", "points": [{"label": "GPU", "value": 2, "note": "The weights travel to the processor, every token. The token stays put."}, {"label": "Several GPUs", "value": 2, "note": "The weights travel, and partial results must cross between chips as well."}, {"label": "Wafer", "value": 4, "note": "Weights stay where they are, layer beside layer. The token travels through them."}]}
```

> [!more] When the model does not fit
> 44 GB does not hold a 70-billion-parameter model, so it is split **between layers** over several wafers (the course says about four). Only the small result of a layer crosses from one to the next. The weights still never move.

## Architect's move

- Think in bytes moved per token: it explains batching, quantisation and special chips with one idea.
- Most people never choose the chip. They choose a **provider**, and now you know what is behind its numbers.


*(Personal study notes paraphrased from 'Fast LLM Inference with Cerebras' (DeepLearning.AI × Cerebras). The course is made by the vendor whose chip it recommends; its figures are quoted as the course's own. Not affiliated; for personal revision.)*
