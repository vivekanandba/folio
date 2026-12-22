import { COMPUTES } from '../computes.ts'

/**
 * Drill generators — the museum never runs out of fresh questions.
 *
 * Each template mints a numeric estimate with FRESH parameters and a
 * ground-truth answer computed from the same whitelisted math the widgets
 * use (src/computes.ts) or a closed form stated inline. Seeded by
 * (pack, concept, date): deterministic per day and per device, Wordle-style,
 * with no server and no AI involved.
 *
 * Pure and DOM-free on purpose (the one value import carries an explicit .ts
 * extension) so the whole module runs under `node --experimental-strip-types`
 * for offline verification.
 */

export interface Drill {
  /** Template id, for attempt logging. */
  id: string
  prompt: string
  unit?: string
  min: number
  max: number
  step: number
  answer: number
  /** Accepted relative error, e.g. 0.08 = ±8%. */
  tolerance: number
  debrief: string
}

interface Template {
  id: string
  make: (rand: () => number) => Drill
}

/* ---------------------------------------------------------------- seeding */

export function hashString(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function pick<T>(rand: () => number, arr: T[]): T {
  return arr[Math.floor(rand() * arr.length)]
}

/** Slider bounds that include the answer without giving it away. */
function sliderFor(answer: number): { min: number; max: number; step: number } {
  const max = niceCeil(answer * (2.2 + (answer % 1)))
  const step = max > 2000 ? 10 : max > 200 ? 1 : max > 20 ? 0.5 : 0.01
  return { min: 0, max, step }
}

function niceCeil(n: number): number {
  const mag = Math.pow(10, Math.floor(Math.log10(Math.max(1, n))))
  return Math.ceil(n / mag) * mag
}

const L = 100000 // ₹1 lakh

/* -------------------------------------------------------------- templates */

const TEMPLATES: Record<string, Template[]> = {
  // ——— Software Architecture ———
  'sysarch-lss-2026::quality-attributes': [
    {
      id: 'qa-downtime',
      make(rand) {
        const avail = pick(rand, [99, 99.5, 99.9, 99.95, 99.99])
        const answer = COMPUTES.downtime({ availability: avail })
        return {
          id: 'qa-downtime',
          prompt: `Your SLA promises ${avail}% availability. Roughly how many minutes of downtime per year does that allow?`,
          unit: 'min/yr',
          ...sliderFor(answer),
          answer,
          tolerance: 0.08,
          debrief: `(1 − ${avail}/100) × 525,600 = **${Math.round(answer).toLocaleString()} min/yr**. Each extra nine cuts allowed downtime ~10× — price the target from the business cost of an outage.`,
        }
      },
    },
    {
      id: 'qa-capacity',
      make(rand) {
        const servers = pick(rand, [2, 3, 4, 6, 8, 10])
        const serviceMs = pick(rand, [5, 10, 20, 25, 40])
        const answer = servers * (1000 / serviceMs)
        return {
          id: 'qa-capacity',
          prompt: `${servers} servers, each handling one request in ${serviceMs} ms. What's the maximum stable traffic (req/s) before the queue starts growing?`,
          unit: 'req/s',
          ...sliderFor(answer),
          answer,
          tolerance: 0.05,
          debrief: `Capacity = servers × (1000 / service ms) = ${servers} × ${1000 / serviceMs} = **${answer} req/s**. Past this knee, waiting time — not processing — owns your p99.`,
        }
      },
    },
    {
      id: 'qa-mtbf',
      make(rand) {
        const mtbfH = pick(rand, [20, 50, 100, 200])
        const mttrMin = pick(rand, [15, 30, 60, 120])
        const answer = (mtbfH / (mtbfH + mttrMin / 60)) * 100
        return {
          id: 'qa-mtbf',
          prompt: `A single node fails on average every ${mtbfH} hours and takes ${mttrMin} minutes to repair. What availability (%) does it deliver?`,
          unit: '%',
          min: 90,
          max: 100,
          step: 0.01,
          answer,
          tolerance: 0.003,
          debrief: `Availability = MTBF / (MTBF + MTTR) = ${mtbfH} / (${mtbfH} + ${(mttrMin / 60).toFixed(2)}) ≈ **${answer.toFixed(2)}%**. You can buy nines by failing less (MTBF up) or repairing faster (MTTR down) — repair speed is usually cheaper.`,
        }
      },
    },
  ],

  'sysarch-data-2026::replication-and-cap': [
    {
      id: 'rc-read-quorum',
      make(rand) {
        const n = pick(rand, [3, 5, 7, 9])
        const w = 1 + Math.floor(rand() * (n - 1))
        const answer = n - w + 1
        return {
          id: 'rc-read-quorum',
          prompt: `Every record has ${n} copies and a write waits for ${w} of them. How many copies must a read ask so it can never miss the latest write?`,
          unit: 'copies',
          min: 0,
          max: n + 1,
          step: 1,
          answer,
          tolerance: 0.01,
          debrief: `The two groups must share a node: R + W > N, so R ≥ ${n} − ${w} + 1 = **${answer}**. With one fewer, a read can land entirely on copies the write never reached.`,
        }
      },
    },
    {
      id: 'rc-lost-writes',
      make(rand) {
        const writes = pick(rand, [50, 100, 200, 400])
        const lagMs = pick(rand, [100, 200, 500, 2000])
        const answer = (writes * lagMs) / 1000
        return {
          id: 'rc-lost-writes',
          prompt: `A leader takes ${writes} writes a second and copies them to its follower ${lagMs} ms later. It dies without warning. About how many confirmed writes are lost?`,
          unit: 'writes',
          min: 0,
          max: answer * pick(rand, [3, 4, 5, 6]),
          step: 1,
          answer,
          tolerance: 0.08,
          debrief: `Whatever had not left yet dies with it: ${writes} × ${lagMs / 1000} s = **${answer} writes**. Waiting for the follower brings this to zero, and adds ${lagMs} ms to every write.`,
        }
      },
    },
  ],

  'sysarch-streams-2026::stream-windows': [
    {
      id: 'sw-copies',
      make(rand) {
        const hop = pick(rand, [5, 10, 15, 30])
        const answer = pick(rand, [2, 4, 6, 12])
        const size = hop * answer
        return {
          id: 'sw-copies',
          prompt: `Windows are ${size} seconds long and a new one starts every ${hop} seconds. How many windows does one event land in?`,
          unit: 'windows',
          min: 0,
          max: 20,
          step: 1,
          answer,
          tolerance: 0.01,
          debrief: `${size} ÷ ${hop} = **${answer}**. That is the price of a hopping window: each event is kept and counted ${answer} times over, in exchange for a fresh result every ${hop} seconds.`,
        }
      },
    },
    {
      id: 'sw-split',
      make(rand) {
        const limit = pick(rand, [10, 20, 50, 100])
        // Each half can hold exactly the limit without tripping it.
        const answer = 2 * limit
        return {
          id: 'sw-split',
          prompt: `An alarm fires when a tumbling window holds more than ${limit} errors. What is the largest burst, falling across one window edge, that can pass without any alarm?`,
          unit: 'errors',
          min: 0,
          max: limit * pick(rand, [3, 4, 5, 6, 8]),
          step: 1,
          answer,
          tolerance: 0.02,
          debrief: `${limit} on each side of the edge: **${answer}**, twice the limit, and neither window has *more than* ${limit}. A window that overlaps the edge would have seen them together.`,
        }
      },
    },
  ],

  // ——— RAG ———
  'ai-rag-2026::rag-pipeline': [
    {
      id: 'rag-chunks',
      make(rand) {
        const size = pick(rand, [500, 1000, 2000])
        const overlap = size / 10
        const answer = pick(rand, [8, 12, 25, 40, 60])
        const length = size + (answer - 1) * (size - overlap)
        return {
          id: 'rag-chunks',
          prompt: `A document of ${length.toLocaleString('en')} characters is cut into chunks of ${size.toLocaleString('en')}, each overlapping the last by ${overlap}. How many chunks is that?`,
          unit: 'chunks',
          min: 0,
          max: answer * pick(rand, [3, 4, 5, 6]),
          step: 1,
          answer,
          tolerance: 0.06,
          debrief: `The first chunk covers ${size.toLocaleString('en')}; each further one adds ${(size - overlap).toLocaleString('en')} new characters. 1 + (${length.toLocaleString('en')} − ${size.toLocaleString('en')}) ÷ ${(size - overlap).toLocaleString('en')} = **${answer}**. Overlap is why you store more text than you started with.`,
        }
      },
    },
  ],
  'ai-rag-2026::better-retrieval': [
    {
      id: 'rag-window-tokens',
      make(rand) {
        const keep = pick(rand, [2, 3, 4, 6])
        const window = pick(rand, [1, 2, 3, 5])
        const answer = keep * (2 * window + 1) * 25
        return {
          id: 'rag-window-tokens',
          prompt: `You keep ${keep} matches and give the model each one with ${window} sentence${window > 1 ? 's' : ''} on either side. At about 25 tokens a sentence, how many tokens of context is that?`,
          unit: 'tokens',
          min: 0,
          max: answer * pick(rand, [3, 4, 5, 6]),
          step: 5,
          answer,
          tolerance: 0.08,
          debrief: `Each match brings ${window} + 1 + ${window} = ${2 * window + 1} sentences. ${keep} × ${2 * window + 1} × 25 = **${answer} tokens**, paid on every question. Keeping fewer matches is usually the cheapest saving.`,
        }
      },
    },
  ],

  // ——— Fast inference ———
  'ai-fast-inf-2026::measuring-speed': [
    {
      id: 'fi-chain',
      make(rand) {
        const calls = pick(rand, [3, 4, 5, 8])
        const tps = pick(rand, [50, 100, 200])
        const seconds = pick(rand, [2, 4, 6])
        const tokens = tps * seconds
        const answer = calls * COMPUTES.answerTime({ ttft: 0.5, tokens, tps })
        return {
          id: 'fi-chain',
          prompt: `An agent makes ${calls} calls, one after another. Each takes 0.5 s to its first token, then writes ${tokens} tokens at ${tps} a second. How long is the chain?`,
          unit: 's',
          min: 0,
          max: answer * pick(rand, [3, 4, 5, 6]),
          step: 0.5,
          answer,
          tolerance: 0.06,
          debrief: `One call: 0.5 + ${tokens} ÷ ${tps} = ${0.5 + seconds} s. Times ${calls}: **${answer} s**. In a chain every delay is paid once per step, so shortening the chain is worth as much as a faster model.`,
        }
      },
    },
  ],
  'ai-fast-inf-2026::memory-wall': [
    {
      id: 'fi-road',
      make(rand) {
        const weightsGB = pick(rand, [10, 20, 40, 80])
        const bandwidth = pick(rand, [1000, 2000, 4000, 8000])
        const answer = bandwidth / weightsGB
        return {
          id: 'fi-road',
          prompt: `A model has ${weightsGB} GB of weights and memory delivers ${bandwidth.toLocaleString('en')} GB a second. Every token needs all the weights once. What is the most tokens per second one reader can get?`,
          unit: 'tok/s',
          min: 0,
          max: answer * pick(rand, [3, 4, 5, 6]),
          step: 0.5,
          answer,
          tolerance: 0.06,
          debrief: `${bandwidth.toLocaleString('en')} ÷ ${weightsGB} = **${answer} tokens a second**, however fast the processor is. To go faster for one reader: smaller weights, faster memory, or more chips sharing the weights.`,
        }
      },
    },
  ],

  // ——— Voice agents ———
  'ai-voice-2026::voice-architectures': [
    {
      id: 'va-silence',
      make(rand) {
        const wait = pick(rand, [400, 500, 600, 800])
        const stt = pick(rand, [200, 300])
        const llm = pick(rand, [600, 900, 1400, 2000])
        const tts = pick(rand, [100, 200])
        const answer = wait + stt + llm + tts
        return {
          id: 'va-silence',
          prompt: `A voice agent waits for ${wait} ms of quiet, needs ${stt} ms to transcribe, ${llm} ms to think and ${tts} ms to begin speaking. How long is the silence, with no filler sentence?`,
          unit: 'ms',
          min: 0,
          max: 8000,
          step: 10,
          answer,
          tolerance: 0.03,
          debrief: `One after another: ${wait} + ${stt} + ${llm} + ${tts} = **${answer} ms**. ${answer > 2000 ? 'Over two seconds, and many callers think the line is dead.' : 'Noticeable, and not far from where callers give up.'} A short "let me check" would cut it to about ${wait + tts} ms.`,
        }
      },
    },
  ],

  // ——— LLM Inference (vLLM) ———
  'ai-vllm-inf-2026::kv-cache-memory': [
    {
      id: 'kv-size',
      make(rand) {
        const tokensK = pick(rand, [8, 16, 32, 64, 128])
        const answer = COMPUTES.kvCacheGB({ tokensK })
        return {
          id: 'kv-size',
          prompt: `At ~0.32 GB per 1K tokens (fp16, Llama-2-7B-class), how much GPU memory does the KV cache need for ${tokensK}K tokens of active context?`,
          unit: 'GB',
          ...sliderFor(answer),
          answer,
          tolerance: 0.06,
          debrief: `${tokensK}K × 0.32 GB ≈ **${answer.toFixed(1)} GB** — and it grows linearly with every concurrent conversation. This is why paged attention and cache budgets, not weights, dominate serving memory.`,
        }
      },
    },
    {
      id: 'kv-users',
      make(rand) {
        const tokensK = pick(rand, [4, 8, 16])
        const poolGB = pick(rand, [80, 160, 180, 320])
        const gb = COMPUTES.kvCacheGB({ tokensK })
        const answer = COMPUTES.usersFit({ poolGB, gb })
        return {
          id: 'kv-users',
          prompt: `Each user session holds ${tokensK}K tokens of KV cache (~${gb.toFixed(1)} GB). With a ${poolGB} GB cache pool, how many concurrent users fit?`,
          unit: 'users',
          ...sliderFor(answer),
          answer,
          tolerance: 0.05,
          debrief: `⌊${poolGB} / ${gb.toFixed(1)}⌋ = **${answer} users**. Concurrency is a memory budget: shrink per-user context (or quantize the cache) and the same GPUs serve more people.`,
        }
      },
    },
  ],
  'ai-vllm-inf-2026::quantization': [
    {
      id: 'quant-mem',
      make(rand) {
        const paramsB = pick(rand, [7, 13, 34, 70])
        const bits = pick(rand, [4, 8, 16])
        const answer = COMPUTES.modelMemory({ paramsB, bits })
        return {
          id: 'quant-mem',
          prompt: `A ${paramsB}B-parameter model stored at ${bits}-bit. Roughly how much memory do the weights need?`,
          unit: 'GB',
          ...sliderFor(answer),
          answer,
          tolerance: 0.06,
          debrief: `${paramsB}B × ${bits}/8 bytes = **${answer.toFixed(0)} GB**. Halving the bit-width halves the weights — which is why W8 or W4 is often the difference between "fits on one GPU" and "doesn't fit at all".`,
        }
      },
    },
    {
      id: 'quant-gpus',
      make(rand) {
        const paramsB = pick(rand, [13, 34, 70])
        const bits = pick(rand, [8, 16])
        const gpuGB = pick(rand, [24, 40, 80])
        const gb = COMPUTES.modelMemory({ paramsB, bits })
        const answer = COMPUTES.gpusNeeded({ gb, gpuGB })
        return {
          id: 'quant-gpus',
          prompt: `Weights for a ${paramsB}B model at ${bits}-bit (~${gb.toFixed(0)} GB), on ${gpuGB} GB GPUs. How many GPUs just to hold the weights?`,
          unit: 'GPUs',
          min: 0,
          max: 12,
          step: 1,
          answer,
          tolerance: 0.01,
          debrief: `⌈${gb.toFixed(0)} / ${gpuGB}⌉ = **${answer}**. Quantization isn't (only) about speed — it's a hardware-count multiplier on your bill.`,
        }
      },
    },
  ],

  // ——— Agents that improve, memory, tables, review, local ———
  'ai-agents-improve-2026::four-loops': [
    {
      id: 'ag-attempts',
      make(rand) {
        const p = pick(rand, [30, 40, 50, 60, 70])
        const tries = pick(rand, [2, 3, 4])
        const answer = COMPUTES.passWithin({ p, tries })
        return {
          id: 'ag-attempts',
          prompt: `An agent passes its check ${p}% of the time, and each new attempt has the same chance, independent of the last. With ${tries} attempts allowed, what percentage of tasks passes in the end?`,
          unit: '%',
          min: 0,
          max: 100,
          step: 0.5,
          answer,
          tolerance: 0.03,
          debrief: `${tries === 2 ? 'Both' : `All ${tries}`} fail with a chance of ${(1 - p / 100).toFixed(1)}^${tries}, so **${answer.toFixed(1)}%** pass. Each further attempt adds less than the one before. If a task is simply too hard, no number of attempts helps.`,
        }
      },
    },
  ],
  'ai-device-memory-2026::teach-and-forget': [
    {
      id: 'dm-fresh',
      make(rand) {
        const half = pick(rand, [5, 7, 10, 14, 30])
        const halvings = pick(rand, [1, 2, 3])
        const answer = COMPUTES.freshness({ days: half * halvings, half })
        return {
          id: 'dm-fresh',
          prompt: `A memory loses half its freshness every ${half} days. It started at 100%. How fresh is it after ${half * halvings} days?`,
          unit: '%',
          min: 0,
          max: 100,
          step: 0.5,
          answer,
          tolerance: 0.04,
          debrief: `${half * halvings} ÷ ${half} = ${halvings} half-${halvings === 1 ? 'life' : 'lives'}: **${answer}%** is left. Freshness should decide between similar memories, not hide the only one that fits.`,
        }
      },
    },
  ],
  'ai-tabular-2026::reading-predictions': [
    {
      id: 'tb-precision',
      make(rand) {
        const cases = pick(rand, [10, 20, 50, 100])
        const recall = pick(rand, [80, 90])
        const falseAlarm = pick(rand, [2, 5, 10])
        const answer = COMPUTES.flaggedReal({ people: 1000, cases, recall, falseAlarm })
        return {
          id: 'tb-precision',
          prompt: `1,000 people are tested and ${cases} of them are ill. The test finds ${recall}% of the ill and wrongly flags ${falseAlarm}% of the healthy. What percentage of those flagged is really ill?`,
          unit: '%',
          min: 0,
          max: 100,
          step: 0.5,
          answer,
          tolerance: 0.05,
          debrief: `Rightly flagged: ${((recall * cases) / 100).toFixed(0)}. Wrongly flagged: ${((falseAlarm * (1000 - cases)) / 100).toFixed(1)}. So **${answer.toFixed(0)}%** of the flagged are ill. The rarer the illness, the more of the alarms are false, with the very same test.`,
        }
      },
    },
  ],
  'ai-code-review-2026::measuring-a-reviewer': [
    {
      id: 'cr-f1',
      make(rand) {
        const p = pick(rand, [10, 20, 30, 40, 50, 60])
        const r = pick(rand, [40, 60, 80, 90, 100])
        const answer = COMPUTES.f1({ precision: p, recall: r })
        return {
          id: 'cr-f1',
          prompt: `A reviewer has a precision of ${p}% and a recall of ${r}%. What is its F1, in per cent?`,
          unit: '%',
          min: 0,
          max: 100,
          step: 0.5,
          answer,
          tolerance: 0.04,
          debrief: `2 × ${p} × ${r} ÷ (${p} + ${r}) = **${answer.toFixed(1)}%**; the ordinary average would be ${(p + r) / 2}. The further apart the two are, the more F1 leans towards the smaller.`,
        }
      },
    },
  ],
  'ai-cloud-to-local-2026::running-locally': [
    {
      id: 'cl-fits',
      make(rand) {
        const paramsB = pick(rand, [4, 8, 12, 20, 27, 32])
        const bits = pick(rand, [4, 6, 8])
        const answer = COMPUTES.modelMemory({ paramsB, bits })
        return {
          id: 'cl-fits',
          prompt: `You want to run a model with ${paramsB} billion parameters on your laptop, at ${bits} bits each. How many GB do the weights alone take?`,
          unit: 'GB',
          min: 0,
          max: answer * pick(rand, [3, 4, 5, 6]),
          step: 0.5,
          answer,
          tolerance: 0.05,
          debrief: `${paramsB} × ${bits} ÷ 8 = **${answer} GB**. Then come the conversation and everything else that is running, so leave a good part of the memory free.`,
        }
      },
    },
  ],

  // ——— Case studies, browser agents ———
  'sysarch-cases-2026::photo-feed': [
    {
      id: 'cs-storage',
      make(rand) {
        const millions = pick(rand, [5, 20, 50, 100, 200])
        const mb = pick(rand, [0.2, 0.5, 2, 4])
        const answer = millions * mb // million × MB = TB
        return {
          id: 'cs-storage',
          prompt: `${millions} million people each upload one picture a day. Stored, a picture takes ${mb} MB. How many terabytes are added each day?`,
          unit: 'TB',
          min: 0,
          max: answer * pick(rand, [3, 4, 5, 6]),
          step: 0.5,
          answer,
          tolerance: 0.05,
          debrief: `A million MB is a terabyte, so ${millions} million × ${mb} MB = **${answer} TB** a day, about ${((answer * 365) / 1000).toFixed(1)} PB a year. One line of arithmetic tells you that pictures don't belong in a database.`,
        }
      },
    },
  ],
  'ai-browser-agents-2026::errors-add-up': [
    {
      id: 'ba-chain',
      make(rand) {
        const p = pick(rand, [80, 90, 95, 98, 99])
        const steps = pick(rand, [5, 8, 10])
        const answer = COMPUTES.chainPass({ p, steps })
        return {
          id: 'ba-chain',
          prompt: `An agent gets each step right ${p}% of the time, and no error is noticed. The task has ${steps} steps. What percentage of tasks succeeds?`,
          unit: '%',
          min: 0,
          max: 100,
          step: 0.5,
          answer,
          tolerance: 0.05,
          debrief: `${(p / 100).toFixed(2)}^${steps} = **${answer.toFixed(0)}%**. All steps must succeed, so the chances multiply. Halving the steps helps about as much as halving the errors, and a check after the important ones helps too.`,
        }
      },
    },
  ],

  // ——— Mutual Fund Insight ———
  'finance-mfi-2026-07::expense-ratio-ter': [
    {
      id: 'ter-lost',
      make(rand) {
        const principalL = pick(rand, [5, 10, 20, 50])
        const grossReturn = pick(rand, [10, 12, 14])
        const expenseRatio = pick(rand, [0.5, 1, 1.5, 2])
        const years = pick(rand, [10, 15, 20])
        const answer = COMPUTES.feeImpact({ principal: principalL * L, grossReturn, expenseRatio, years }) / L
        return {
          id: 'ter-lost',
          prompt: `₹${principalL}L invested at ${grossReturn}% gross for ${years} years, with a ${expenseRatio}% expense ratio. Roughly how much is lost to fees (₹ lakh)?`,
          unit: '₹ L',
          ...sliderFor(answer),
          answer,
          tolerance: 0.1,
          debrief: `Gross grows at ${grossReturn}%, net at ${grossReturn - expenseRatio}% — the gap compounds to **₹${answer.toFixed(1)}L**. The fee cuts your growth *rate*, so its cost rises with the horizon.`,
        }
      },
    },
  ],
  'finance-mfi-2026-07::sip-vs-lumpsum': [
    {
      id: 'sip-corpus',
      make(rand) {
        const monthlyK = pick(rand, [5, 10, 15, 25])
        const rate = pick(rand, [10, 12, 14])
        const years = pick(rand, [10, 15, 20])
        const answer = COMPUTES.sipFuture({ monthly: monthlyK * 1000, rate, years }) / L
        return {
          id: 'sip-corpus',
          prompt: `A ₹${monthlyK}k monthly SIP at ${rate}% for ${years} years. Roughly what corpus does it build (₹ lakh)?`,
          unit: '₹ L',
          ...sliderFor(answer),
          answer,
          tolerance: 0.1,
          debrief: `≈ **₹${answer.toFixed(0)}L** on ₹${((monthlyK * 12 * years) / 100).toFixed(1)}L invested — the rest is compounding. Notice how the answer bends with years far more than with the monthly amount.`,
        }
      },
    },
  ],
  'finance-mfi-2026-07::rolling-returns': [
    {
      id: 'rolling-cagr',
      make(rand) {
        const start = 100
        // Curated pairs keep the implied CAGR in the realistic 7–24% band.
        const [multiple, years] = pick(rand, [
          [2, 5], [2, 10], [4, 10], [4, 15], [8, 10], [8, 15], [16, 15], [16, 20],
        ])
        const answer = COMPUTES.impliedCagr({ start, end: start * multiple, years })
        return {
          id: 'rolling-cagr',
          prompt: `An investment turned ${multiple}× in ${years} years. What CAGR (% a year) does that imply?`,
          unit: '%',
          min: 0,
          max: 40,
          step: 0.1,
          answer,
          tolerance: 0.05,
          debrief: `${multiple}^(1/${years}) − 1 ≈ **${answer.toFixed(1)}%** a year. Multiples flatter over long windows — always translate them back to an annual rate before comparing funds.`,
        }
      },
    },
  ],
  'finance-mfi-2026-07::invit-yields': [
    {
      id: 'invit-income',
      make(rand) {
        const principalL = pick(rand, [5, 10, 25])
        const yieldPct = pick(rand, [6, 7.5, 9, 11])
        const answer = COMPUTES.simpleIncome({ principal: principalL * L, yield: yieldPct }) / 1000
        return {
          id: 'invit-income',
          prompt: `₹${principalL}L in an InvIT distributing ${yieldPct}% a year. Roughly what annual income is that (₹ thousand)?`,
          unit: '₹ k',
          ...sliderFor(answer),
          answer,
          tolerance: 0.06,
          debrief: `${principalL}L × ${yieldPct}% = **₹${answer.toFixed(0)}k a year** — before asking the harder question: how much of that distribution is real yield vs return of your own capital?`,
        }
      },
    },
  ],

  // ——— Wealth Insight ———
  'equity-wi-2026-07::wealth-creators': [
    {
      id: 'wc-runway',
      make(rand) {
        const startCr = pick(rand, [40, 80, 150, 400])
        const rate = pick(rand, [18, 20, 25])
        const years = pick(rand, [10, 15, 20])
        const answer = COMPUTES.compound({ principal: startCr, rate, years })
        return {
          id: 'wc-runway',
          prompt: `A ₹${startCr} crore business compounds value at ~${rate}% for ${years} years. Roughly what is it worth then (₹ crore)?`,
          unit: '₹ cr',
          ...sliderFor(answer),
          answer,
          tolerance: 0.1,
          debrief: `${startCr} × 1.${rate}^${years} ≈ **₹${Math.round(answer).toLocaleString()} cr** (${(answer / startCr).toFixed(0)}×). The outcome lives in the exponent — rate × years — which intuition always underestimates.`,
        }
      },
    },
  ],
}

/* ------------------------------------------------------------------- api */

/** Concepts that can mint drills, as `packId::conceptId` keys. */
export function drillableConcepts(): string[] {
  return Object.keys(TEMPLATES)
}

/**
 * Today's drill for a concept — same (concept, date) always mints the same
 * drill, so the daily challenge matches across devices. Null when the concept
 * has no templates (the gauntlet falls back to flashcards alone).
 */
export function dailyDrill(packId: string, conceptId: string, dateISO: string): Drill | null {
  const templates = TEMPLATES[`${packId}::${conceptId}`]
  if (!templates?.length) return null
  const rand = mulberry32(hashString(`${packId}::${conceptId}::${dateISO}`))
  const template = templates[Math.floor(rand() * templates.length)]
  return template.make(rand)
}
