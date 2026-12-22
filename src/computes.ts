/**
 * Whitelisted numeric computations shared by `what-if` widgets (src/widgets.ts)
 * and live estimates (src/sessions/estimate.ts). No eval / arbitrary
 * expressions — a spec picks one compute by name; inputs are read by key.
 *
 * Pure and dependency-free so it runs offline under
 * `node --experimental-strip-types` for testing. Keep the name whitelist in
 * tools/lint/referential.ts in sync when adding a compute.
 */
export const COMPUTES: Record<string, (v: Record<string, number>) => number> = {
  // Future value of a lump sum: principal grown at rate% for years.
  compound: (v) => (v.principal ?? 0) * Math.pow(1 + (v.rate ?? 0) / 100, v.years ?? 0),
  // Future value of a monthly SIP at annual rate% over years (end-of-month).
  sipFuture: (v) => {
    const i = (v.rate ?? 0) / 1200
    const n = (v.years ?? 0) * 12
    return i ? (v.monthly ?? 0) * ((Math.pow(1 + i, n) - 1) / i) * (1 + i) : (v.monthly ?? 0) * n
  },
  // Inflation-adjusted (real) return, in %.
  realReturn: (v) => ((1 + (v.nominal ?? 0) / 100) / (1 + (v.inflation ?? 0) / 100) - 1) * 100,
  // Income-like yield after stripping return-of-capital, in %.
  weightedYield: (v) => (v.yield ?? 0) * (1 - (v.returnOfCapital ?? 0) / 100),
  // Availability % → downtime minutes per year ((1 - a/100) × 525,600).
  downtime: (v) => (1 - (v.availability ?? 0) / 100) * 525600,
  // Money lost to fees: gross FV minus net FV over `years` on `principal`.
  feeImpact: (v) => {
    const gross = (v.principal ?? 0) * Math.pow(1 + (v.grossReturn ?? 0) / 100, v.years ?? 0)
    const net = (v.principal ?? 0) * Math.pow(1 + ((v.grossReturn ?? 0) - (v.expenseRatio ?? 0)) / 100, v.years ?? 0)
    return gross - net
  },
  // CAGR implied by growing from `start` to `end` over `years`, in %.
  impliedCagr: (v) => (Math.pow((v.end ?? 0) / (v.start || 1), 1 / (v.years || 1)) - 1) * 100,
  // Yearly income on `principal` at `yield` %, in currency units.
  simpleIncome: (v) => ((v.principal ?? 0) * (v.yield ?? 0)) / 100,
  // Downtime minutes per year → implied availability %.
  availabilityPct: (v) => (1 - (v.downtime ?? 0) / 525600) * 100,
  // KV-cache size in GB for `tokensK` thousand tokens (Llama-3-70B geometry:
  // 2 × 80 layers × 8 KV heads × 128 dim × 2 bytes ≈ 320 KB/token → 0.32 GB/K).
  kvCacheGB: (v) => (v.tokensK ?? 0) * 0.32,
  // Weight memory in GB: `paramsB` billion params at `bits` per weight.
  modelMemory: (v) => (v.paramsB ?? 0) * ((v.bits ?? 16) / 8),
  // 80-GB-class GPUs needed just to hold `gb` of weights.
  gpusNeeded: (v) => Math.ceil((v.gb ?? 0) / (v.gpuGB || 80)),
  // Concurrent requests of `gb` each that fit in a `poolGB` cache pool.
  usersFit: (v) => Math.floor((v.poolGB ?? 180) / Math.max(0.01, v.gb ?? 1)),
  // Seconds until a whole answer has arrived: first token, then the flow.
  answerTime: (v) => (v.ttft ?? 0) + (v.tokens ?? 0) / Math.max(1, v.tps ?? 1),
  // LoRA: numbers trained in two width × rank strips, as % of the full width².
  loraShare: (v) => ((2 * (v.rank ?? 0)) / Math.max(1, v.width ?? 1)) * 100,
  // Federated training: server traffic in GB, down and up for each client.
  fedTraffic: (v) => ((v.modelMB ?? 0) * 2 * (v.clients ?? 0) * (v.rounds ?? 0)) / 1000,
  // Chance (%) that at least one of `tries` equal, independent attempts passes.
  passWithin: (v) => (1 - Math.pow(1 - (v.p ?? 0) / 100, v.tries ?? 1)) * 100,
  // What is left (%) of a memory's freshness, halving every `half` days.
  freshness: (v) => Math.pow(0.5, (v.days ?? 0) / Math.max(1e-9, v.half ?? 1)) * 100,
  // Harmonic mean of precision and recall, all in %.
  f1: (v) => {
    const p = v.precision ?? 0
    const r = v.recall ?? 0
    return p + r > 0 ? (2 * p * r) / (p + r) : 0
  },
  // Share (%) of the flagged that are real: `cases` among `people`, the test
  // finds `recall`% of them and wrongly flags `falseAlarm`% of the rest.
  flaggedReal: (v) => {
    const hits = ((v.recall ?? 0) / 100) * (v.cases ?? 0)
    const alarms = ((v.falseAlarm ?? 0) / 100) * ((v.people ?? 0) - (v.cases ?? 0))
    return hits + alarms > 0 ? (hits / (hits + alarms)) * 100 : 0
  },
  // Chance (%) that `steps` independent steps, each p% right, all succeed.
  chainPass: (v) => Math.pow((v.p ?? 0) / 100, v.steps ?? 1) * 100,
  // Bloom filter: chance (%) of a wrong "perhaps", at `bits` per entry and
  // `hashes` marks per entry (the usual approximation, (1 − e^(−k/b))^k).
  bloomMaybe: (v) => Math.pow(1 - Math.exp(-(v.hashes ?? 1) / Math.max(1e-9, v.bits ?? 1)), v.hashes ?? 1) * 100,
  // Total network time for `trips` one-way trips of `ms` each.
  tripTime: (v) => (v.trips ?? 0) * (v.ms ?? 0),
}
