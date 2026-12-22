/**
 * Whitelisted simulation models — the museum's working machines.
 *
 * Same trust model as widgets' COMPUTES: content JSON picks a model by id and
 * sets numeric knobs; there is no eval and no arbitrary code path. Each model
 * is a tiny fixed-timestep system: `init` builds state, `step` advances it by
 * dt seconds of sim time, `readouts` project scalars for display and goals.
 */

export interface SimParam {
  key: string
  label: string
  min: number
  max: number
  step: number
  value: number
  unit?: string
  /** Allowed values; the knob snaps to the nearest (e.g. real bit-widths). */
  snap?: number[]
}

export interface SimSeries {
  key: string
  label: string
  color: string
}

export interface SimReadout {
  key: string
  label: string
  unit?: string
  decimals?: number
}

export interface SimAction {
  id: string
  label: string
  apply: (state: SimState, params: Record<string, number>) => void
}

export interface SimState {
  t: number
  /** Rolling series for the strip chart (engine trims length). */
  series: Record<string, number[]>
  /** Scalars readouts/goals read from. */
  scalars: Record<string, number>
  /** Model-private scratch space. */
  scratch: Record<string, unknown>
}

export interface SimModel {
  id: string
  title: string
  params: SimParam[]
  series: SimSeries[]
  readouts: SimReadout[]
  actions?: SimAction[]
  init: (params: Record<string, number>) => SimState
  step: (state: SimState, params: Record<string, number>, dt: number) => void
}

function baseState(): SimState {
  return { t: 0, series: {}, scalars: {}, scratch: {} }
}

function push(state: SimState, key: string, v: number): void {
  ;(state.series[key] ??= []).push(v)
}

function percentile(sorted: number[], p: number): number {
  if (!sorted.length) return 0
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))
  return sorted[idx]
}

/* ------------------------------------------------------------------ queue --
 * A request queue in front of c parallel servers: the latency "knee" made
 * touchable. Below capacity the queue drains and p99 hugs service time;
 * past it, waiting time dominates and latency runs away.                    */
const queue: SimModel = {
  id: 'queue',
  title: 'Request queue',
  params: [
    { key: 'rps', label: 'Traffic', min: 50, max: 1500, step: 10, value: 400, unit: 'req/s' },
    { key: 'servers', label: 'Servers', min: 1, max: 12, step: 1, value: 5 },
    { key: 'serviceMs', label: 'Service time', min: 5, max: 50, step: 1, value: 10, unit: 'ms' },
  ],
  series: [
    { key: 'p99', label: 'p99 latency (ms)', color: '#f4a26b' },
    { key: 'p50', label: 'p50 latency (ms)', color: '#4fd1c5' },
  ],
  readouts: [
    { key: 'p99', label: 'p99', unit: 'ms', decimals: 0 },
    { key: 'p50', label: 'p50', unit: 'ms', decimals: 0 },
    { key: 'util', label: 'Utilisation', unit: '%', decimals: 0 },
    { key: 'queueLen', label: 'In queue', decimals: 0 },
  ],
  init(params) {
    const s = baseState()
    s.scratch.queueLen = 0
    s.scratch.lat = [] as number[]
    void params
    return s
  },
  step(state, params, dt) {
    const rps = params.rps ?? 400
    const servers = params.servers ?? 3
    const serviceMs = params.serviceMs ?? 20
    const capacity = servers * (1000 / serviceMs) // req/s the fleet can absorb
    let q = state.scratch.queueLen as number

    // Arrivals with light noise; departures bounded by capacity.
    const arrivals = rps * dt * (0.9 + Math.random() * 0.2)
    const served = Math.min(q + arrivals, capacity * dt)
    q = Math.max(0, q + arrivals - served)
    state.scratch.queueLen = q

    // Latency for a request finishing now: queue wait + service.
    const waitMs = (q / capacity) * 1000
    const jitter = 0.85 + Math.random() * 0.3
    const latency = (waitMs + serviceMs) * jitter
    const lat = state.scratch.lat as number[]
    lat.push(latency)
    if (lat.length > 120) lat.splice(0, lat.length - 120)

    const sorted = [...lat].sort((a, b) => a - b)
    state.scalars.p50 = percentile(sorted, 50)
    state.scalars.p99 = percentile(sorted, 99)
    state.scalars.util = Math.min(100, (rps / capacity) * 100)
    state.scalars.queueLen = Math.round(q)
    state.scalars.servers = servers
    state.scalars.rps = rps
    push(state, 'p50', state.scalars.p50)
    push(state, 'p99', state.scalars.p99)
    state.t += dt
  },
}

/* --------------------------------------------------------------- failover --
 * N replicas failing and being repaired: availability = MTBF/(MTBF+MTTR),
 * and the "kill a node" button makes redundancy visceral. Sim time runs at
 * hours-per-second so the nines accumulate while you watch.                 */
const failover: SimModel = {
  id: 'failover',
  title: 'Replica fleet',
  params: [
    { key: 'replicas', label: 'Replicas', min: 1, max: 6, step: 1, value: 2 },
    { key: 'mtbfH', label: 'MTBF', min: 5, max: 300, step: 5, value: 60, unit: 'h' },
    { key: 'mttrM', label: 'MTTR', min: 2, max: 120, step: 2, value: 30, unit: 'min' },
  ],
  series: [
    { key: 'up', label: 'Replicas up', color: '#4fd1c5' },
    { key: 'avail', label: 'Availability (%)', color: '#e3c88d' },
  ],
  readouts: [
    { key: 'avail', label: 'Observed avail', unit: '%', decimals: 3 },
    { key: 'predNines', label: 'Design nines', decimals: 1 },
    { key: 'downMinYr', label: 'Downtime/yr', unit: 'min', decimals: 0 },
    { key: 'up', label: 'Up now', decimals: 0 },
  ],
  actions: [
    {
      id: 'kill',
      label: 'Kill a node',
      apply(state) {
        const nodes = state.scratch.nodes as { up: boolean; timer: number }[]
        const alive = nodes.filter((n) => n.up)
        if (alive.length) alive[Math.floor(Math.random() * alive.length)].up = false
      },
    },
  ],
  init(params) {
    const s = baseState()
    const n = Math.round(params.replicas ?? 2)
    s.scratch.nodes = Array.from({ length: n }, () => ({ up: true, timer: 0 }))
    s.scratch.upTime = 0
    s.scratch.total = 0
    return s
  },
  step(state, params, dt) {
    // 1 real second ≈ 2 simulated hours: the year of uptime happens on stage.
    const hours = dt * 2
    const want = Math.round(params.replicas ?? 2)
    const mtbfH = params.mtbfH ?? 60
    const mttrH = (params.mttrM ?? 30) / 60
    let nodes = state.scratch.nodes as { up: boolean; timer: number }[]

    // Knob changed: grow/shrink the fleet (new nodes join healthy).
    if (nodes.length !== want) {
      nodes = nodes.slice(0, want)
      while (nodes.length < want) nodes.push({ up: true, timer: 0 })
      state.scratch.nodes = nodes
    }

    for (const node of nodes) {
      if (node.up) {
        if (Math.random() < hours / mtbfH) { node.up = false; node.timer = 0 }
      } else {
        node.timer += hours
        // Repairs complete on average after MTTR (probabilistic per tick).
        if (Math.random() < hours / mttrH) { node.up = true; node.timer = 0 }
      }
    }

    const up = nodes.filter((n) => n.up).length
    const serviceUp = up > 0 ? 1 : 0
    state.scratch.upTime = (state.scratch.upTime as number) + serviceUp * hours
    state.scratch.total = (state.scratch.total as number) + hours

    const avail = ((state.scratch.upTime as number) / Math.max(1e-9, state.scratch.total as number)) * 100
    const nines = avail >= 100 ? 5 : -Math.log10(1 - avail / 100)
    state.scalars.avail = avail
    state.scalars.nines = Math.min(5, nines)
    state.scalars.up = up
    state.scalars.replicas = want

    // Design (analytic) availability for active-active independent replicas:
    // per-node unavailability u = MTTR/(MTBF+MTTR); service is down when ALL are.
    const u = mttrH / (mtbfH + mttrH)
    const predAvail = (1 - Math.pow(u, want)) * 100
    state.scalars.predAvail = predAvail
    state.scalars.predNines = predAvail >= 100 ? 5 : Math.min(5, -Math.log10(1 - predAvail / 100))
    state.scalars.downMinYr = (1 - predAvail / 100) * 525600
    push(state, 'up', up)
    push(state, 'avail', avail)
    state.t += dt
  },
}

/* --------------------------------------------------------------- compound --
 * Capital compounding against fee drag: each real second is a year. The gap
 * between the gross and net curves is the invisible cost made visible.      */
const compound: SimModel = {
  id: 'compound',
  title: 'Compounding engine',
  params: [
    { key: 'monthly', label: 'Monthly SIP', min: 1000, max: 100000, step: 1000, value: 10000, unit: '₹' },
    { key: 'rate', label: 'Return', min: 4, max: 30, step: 0.5, value: 12, unit: '%' },
    { key: 'fee', label: 'Drag (fees/churn)', min: 0, max: 2.5, step: 0.05, value: 1, unit: '%' },
  ],
  series: [
    { key: 'gross', label: 'Before fees (₹ L)', color: '#4fd1c5' },
    { key: 'net', label: 'After fees (₹ L)', color: '#f4a26b' },
  ],
  readouts: [
    { key: 'years', label: 'Years', decimals: 0 },
    { key: 'netL', label: 'Corpus', unit: '₹ L', decimals: 1 },
    { key: 'lostL', label: 'Lost to fees', unit: '₹ L', decimals: 1 },
    { key: 'lostPct', label: 'Of corpus', unit: '%', decimals: 1 },
  ],
  init() {
    const s = baseState()
    s.scratch.gross = 0
    s.scratch.net = 0
    s.scratch.years = 0
    return s
  },
  step(state, params, dt) {
    // 1 real second ≈ 1 year, integrated monthly.
    const years = dt
    const months = years * 12
    const monthly = params.monthly ?? 10000
    const rGross = (params.rate ?? 12) / 100 / 12
    const rNet = ((params.rate ?? 12) - (params.fee ?? 1)) / 100 / 12
    let gross = state.scratch.gross as number
    let net = state.scratch.net as number
    const whole = Math.floor((state.scratch.years as number) * 12 + months) - Math.floor((state.scratch.years as number) * 12)
    for (let i = 0; i < whole; i++) {
      gross = gross * (1 + rGross) + monthly
      net = net * (1 + rNet) + monthly
    }
    state.scratch.gross = gross
    state.scratch.net = net
    state.scratch.years = (state.scratch.years as number) + years

    const L = 100000
    state.scalars.years = state.scratch.years as number
    state.scalars.grossL = gross / L
    state.scalars.netL = net / L
    state.scalars.lostL = (gross - net) / L
    state.scalars.lostPct = gross > 0 ? ((gross - net) / gross) * 100 : 0
    push(state, 'gross', gross / L)
    push(state, 'net', net / L)
    state.t += dt
  },
}

/* -------------------------------------------------------------- retention --
 * The forgetting curve folio itself is built on: memory strength decays,
 * reviewing at the right moment multiplies stability (SM-2's heart).        */
const retention: SimModel = {
  id: 'retention',
  title: 'Forgetting curve',
  params: [
    { key: 'stability', label: 'Initial stability', min: 1, max: 30, step: 1, value: 3, unit: 'days' },
  ],
  series: [
    { key: 'recall', label: 'Recall probability (%)', color: '#c4b5fd' },
  ],
  readouts: [
    { key: 'recall', label: 'Recall now', unit: '%', decimals: 0 },
    { key: 'sinceDays', label: 'Since review', unit: 'd', decimals: 1 },
    { key: 'stabilityNow', label: 'Stability', unit: 'd', decimals: 1 },
    { key: 'reviews', label: 'Reviews', decimals: 0 },
  ],
  actions: [
    {
      id: 'review',
      label: 'Review now',
      apply(state) {
        const recall = state.scalars.recall ?? 100
        // Reviewing near the edge of forgetting grows stability the most.
        const factor = 1.3 + (1 - recall / 100) * 1.7
        state.scratch.stability = (state.scratch.stability as number) * factor
        state.scratch.since = 0
        state.scratch.reviews = (state.scratch.reviews as number) + 1
      },
    },
  ],
  init(params) {
    const s = baseState()
    s.scratch.stability = params.stability ?? 3
    s.scratch.since = 0
    s.scratch.reviews = 0
    return s
  },
  step(state, params, dt) {
    void params
    // 1 real second ≈ 2 days of forgetting.
    const days = dt * 2
    state.scratch.since = (state.scratch.since as number) + days
    const since = state.scratch.since as number
    const stability = state.scratch.stability as number
    const recall = 100 * Math.exp(-since / Math.max(0.1, stability))
    state.scalars.recall = recall
    state.scalars.sinceDays = since
    state.scalars.stabilityNow = stability
    state.scalars.reviews = state.scratch.reviews as number
    push(state, 'recall', recall)
    state.t += dt
  },
}

/* ------------------------------------------------------------- sipVsLump --
 * ₹12 L deployed all at once vs spread as monthly SIP instalments into a
 * noisy market. Rupee-cost averaging made touchable: crash the market during
 * the SIP window and watch the average cost drop below the lump's.          */
const CORPUS = 1200000
const sipVsLump: SimModel = {
  id: 'sipVsLump',
  title: 'SIP vs lumpsum race',
  params: [
    { key: 'spreadM', label: 'SIP spread', min: 3, max: 36, step: 1, value: 12, unit: 'months' },
    { key: 'drift', label: 'Market drift', min: -5, max: 20, step: 1, value: 10, unit: '%/yr' },
    { key: 'vol', label: 'Volatility', min: 0, max: 40, step: 2, value: 16, unit: '%' },
  ],
  series: [
    { key: 'lump', label: 'Lumpsum (₹ L)', color: '#f4a26b' },
    { key: 'sip', label: 'SIP (₹ L)', color: '#4fd1c5' },
  ],
  readouts: [
    { key: 'years', label: 'Years', decimals: 1 },
    { key: 'lumpL', label: 'Lumpsum', unit: '₹ L', decimals: 1 },
    { key: 'sipL', label: 'SIP', unit: '₹ L', decimals: 1 },
    { key: 'sipCost', label: 'SIP avg cost', decimals: 1 },
  ],
  actions: [
    {
      id: 'crash',
      label: 'Crash −20%',
      apply(state) {
        state.scratch.price = (state.scratch.price as number) * 0.8
      },
    },
  ],
  init() {
    const s = baseState()
    s.scratch.price = 100 // lump buys everything here, at t=0
    s.scratch.months = 0
    s.scratch.sipUnits = 0
    s.scratch.sipSpent = 0
    s.scratch.monthFrac = 0
    return s
  },
  step(state, params, dt) {
    // 1 real second ≈ 3 months, integrated monthly — slow enough that the
    // SIP window (12–36 months) is still open after the engine's 3s chart
    // seed, so the crash button demonstrates rupee-cost averaging on arrival.
    const spreadM = Math.round(params.spreadM ?? 12)
    const drift = (params.drift ?? 10) / 100 / 12
    const vol = ((params.vol ?? 16) / 100) / Math.sqrt(12)
    let price = state.scratch.price as number
    let months = state.scratch.months as number
    let units = state.scratch.sipUnits as number
    let spent = state.scratch.sipSpent as number

    const frac = (state.scratch.monthFrac as number) + dt * 3
    const whole = Math.floor(frac)
    state.scratch.monthFrac = frac - whole
    for (let i = 0; i < whole; i++) {
      price = Math.max(5, price * (1 + drift + vol * (Math.random() * 2 - 1)))
      if (months < spreadM) {
        const instalment = (CORPUS - spent) / (spreadM - months) // remaining spread evenly
        units += instalment / price
        spent += instalment
      }
      months += 1
    }
    state.scratch.price = price
    state.scratch.months = months
    state.scratch.sipUnits = units
    state.scratch.sipSpent = spent

    const L = 100000
    const lumpVal = CORPUS * (price / 100) // all units bought at 100
    const sipVal = units * price + (CORPUS - spent) // uninvested cash idles at 0%
    state.scalars.years = months / 12
    state.scalars.lumpL = lumpVal / L
    state.scalars.sipL = sipVal / L
    state.scalars.sipCost = units > 0 ? spent / units : 100
    state.scalars.price = price
    push(state, 'lump', lumpVal / L)
    push(state, 'sip', sipVal / L)
    state.t += dt
  },
}

/* ------------------------------------------------------------- retryStorm --
 * Clients that retry on failure amplify load exactly when the system can
 * least afford it. Below capacity retries are invisible; knock the service
 * over and watch offered load spike — then take ages to drain at high retry
 * budgets. The death-spiral made touchable.                                  */
const retryStorm: SimModel = {
  id: 'retryStorm',
  title: 'Retry storm',
  params: [
    { key: 'rps', label: 'Client traffic', min: 50, max: 1000, step: 10, value: 400, unit: 'req/s' },
    { key: 'capacity', label: 'Capacity', min: 100, max: 1500, step: 25, value: 600, unit: 'req/s' },
    { key: 'retries', label: 'Retry budget', min: 0, max: 4, step: 1, value: 2 },
  ],
  series: [
    { key: 'offered', label: 'Offered load (req/s)', color: '#f4a26b' },
    { key: 'success', label: 'Success (%)', color: '#4fd1c5' },
  ],
  readouts: [
    { key: 'offered', label: 'Offered', unit: 'req/s', decimals: 0 },
    { key: 'success', label: 'Success', unit: '%', decimals: 0 },
    { key: 'amp', label: 'Amplification', unit: '×', decimals: 2 },
    { key: 'backlog', label: 'Retry backlog', decimals: 0 },
  ],
  actions: [
    {
      id: 'outage',
      label: 'Cause an outage',
      apply(state) {
        state.scratch.outage = 6 // seconds of sim time at zero capacity
      },
    },
  ],
  init() {
    const s = baseState()
    s.scratch.pending = 0 // failed attempts waiting to retry
    s.scratch.outage = 0
    return s
  },
  step(state, params, dt) {
    const rps = params.rps ?? 400
    const capacity = params.capacity ?? 600
    const retries = Math.round(params.retries ?? 2)
    let outage = state.scratch.outage as number
    const capEff = outage > 0 ? 0 : capacity
    if (outage > 0) state.scratch.outage = Math.max(0, outage - dt)

    // Attempts this tick: fresh traffic + retry backlog (with light jitter).
    const backlog = state.scratch.pending as number
    const offered = rps * dt * (0.95 + Math.random() * 0.1) + backlog
    const served = Math.min(offered, capEff * dt)
    const failed = offered - served
    // Of failed attempts, the fraction that still has retry budget respawns.
    const respawn = retries > 0 ? retries / (retries + 1) : 0
    state.scratch.pending = failed * respawn

    const offeredRate = offered / dt
    state.scalars.offered = offeredRate
    state.scalars.success = offered > 0 ? (served / offered) * 100 : 100
    state.scalars.amp = rps > 0 ? offeredRate / rps : 1
    state.scalars.backlog = Math.round(state.scratch.pending as number)
    push(state, 'offered', offeredRate)
    push(state, 'success', state.scalars.success)
    state.t += dt
  },
}

/* ----------------------------------------------------------------- fanout --
 * Tail latency at scale: a request that fans out to N backends is as slow as
 * the SLOWEST of the N. Even with fast medians, p99 climbs as fanout grows —
 * the reason tail SLOs get harder the more services you compose.             */
const fanout: SimModel = {
  id: 'fanout',
  title: 'Fan-out tail latency',
  params: [
    { key: 'fanout', label: 'Backends called', min: 1, max: 50, step: 1, value: 10 },
    { key: 'p50', label: 'Backend median', min: 5, max: 100, step: 5, value: 20, unit: 'ms' },
    { key: 'slowPct', label: 'Slow-call chance', min: 1, max: 20, step: 1, value: 5, unit: '%' },
  ],
  series: [
    { key: 'p99', label: 'Overall p99 (ms)', color: '#f4a26b' },
    { key: 'p50', label: 'Overall p50 (ms)', color: '#4fd1c5' },
  ],
  readouts: [
    { key: 'p99', label: 'Overall p99', unit: 'ms', decimals: 0 },
    { key: 'p50', label: 'Overall p50', unit: 'ms', decimals: 0 },
    { key: 'hitSlow', label: '≥1 slow call', unit: '%', decimals: 1 },
  ],
  init() {
    const s = baseState()
    s.scratch.lat = [] as number[]
    return s
  },
  step(state, params, dt) {
    const n = Math.round(params.fanout ?? 10)
    const p50 = params.p50 ?? 20
    const pSlow = (params.slowPct ?? 5) / 100
    const lat = state.scratch.lat as number[]

    // Sample a few whole requests per tick; each = max of n backend calls.
    // Slow calls land anywhere from 3× to 8× the median — a real long tail.
    for (let r = 0; r < 3; r++) {
      let worst = 0
      for (let i = 0; i < n; i++) {
        const call = Math.random() < pSlow
          ? p50 * (3 + Math.random() * 5)
          : p50 * (0.7 + Math.random() * 0.6)
        if (call > worst) worst = call
      }
      lat.push(worst)
    }
    if (lat.length > 240) lat.splice(0, lat.length - 240)

    const sorted = [...lat].sort((a, b) => a - b)
    state.scalars.p50 = percentile(sorted, 50)
    state.scalars.p99 = percentile(sorted, 99)
    state.scalars.hitSlow = (1 - Math.pow(1 - pSlow, n)) * 100
    push(state, 'p50', state.scalars.p50)
    push(state, 'p99', state.scalars.p99)
    state.t += dt
  },
}

/* ------------------------------------------------------------ marketCycle --
 * Price is earnings times a mood. Earnings compound quietly; the P/E mood
 * swings through bull/bear cycles (and panics on demand) — yet over a long
 * runway price CAGR converges to earnings CAGR. Wealth tracks earnings.      */
const marketCycle: SimModel = {
  id: 'marketCycle',
  title: 'Price vs earnings',
  params: [
    { key: 'growth', label: 'Earnings growth', min: 5, max: 30, step: 1, value: 18, unit: '%/yr' },
    { key: 'cycleYears', label: 'Mood cycle', min: 2, max: 10, step: 1, value: 5, unit: 'yrs' },
    { key: 'swing', label: 'Mood swing', min: 10, max: 80, step: 5, value: 40, unit: '%' },
  ],
  series: [
    { key: 'price', label: 'Price (indexed)', color: '#f4a26b' },
    { key: 'earnings', label: 'Earnings (indexed)', color: '#4fd1c5' },
  ],
  readouts: [
    { key: 'years', label: 'Years', decimals: 1 },
    { key: 'priceCagr', label: 'Price CAGR', unit: '%', decimals: 1 },
    { key: 'earnCagr', label: 'Earnings CAGR', unit: '%', decimals: 1 },
    { key: 'mood', label: 'Mood premium', unit: '%', decimals: 0 },
  ],
  actions: [
    {
      id: 'panic',
      label: 'Panic crash',
      apply(state) {
        state.scratch.shock = -0.35 // decays back to 0 in step()
      },
    },
  ],
  init() {
    const s = baseState()
    s.scratch.earnings = 100
    s.scratch.years = 0
    s.scratch.shock = 0
    return s
  },
  step(state, params, dt) {
    // 1 real second ≈ 1 year.
    const growth = (params.growth ?? 18) / 100
    const cycle = Math.max(0.5, params.cycleYears ?? 5)
    const swing = (params.swing ?? 40) / 100
    const years = (state.scratch.years as number) + dt
    const earnings = (state.scratch.earnings as number) * Math.pow(1 + growth, dt)
    // Panic shocks decay with a ~1-year half-life.
    const shock = (state.scratch.shock as number) * Math.pow(0.5, dt)
    state.scratch.years = years
    state.scratch.earnings = earnings
    state.scratch.shock = shock

    const mood = swing * Math.sin((2 * Math.PI * years) / cycle) + shock
      + swing * 0.1 * (Math.random() * 2 - 1)
    // Max swing + a panic can push mood below −1; a price floor keeps it sane.
    const price = earnings * Math.max(0.05, 1 + mood)

    state.scalars.years = years
    state.scalars.mood = mood * 100
    state.scalars.earnCagr = years > 0.5 ? (Math.pow(earnings / 100, 1 / years) - 1) * 100 : growth * 100
    state.scalars.priceCagr = years > 0.5 ? (Math.pow(Math.max(1, price) / 100, 1 / years) - 1) * 100 : growth * 100
    state.scalars.price = price
    push(state, 'price', price)
    push(state, 'earnings', earnings)
    state.t += dt
  },
}

/* --------------------------------------------------------------- llmServe --
 * The token factory: every decode step streams the ENTIRE weight tensor from
 * HBM to the tensor cores, whether it serves one user or sixty-four. Batching
 * amortises that fixed cost across users; quantization shrinks the cost
 * itself. Per-user smoothness (ITL) is the price you watch while you tune.   */
const HBM_GBPS = 1500 // HBM → SRAM bandwidth, ~A100/H100 class (GB/s)
const COMPUTE_MS_PER_REQ = 1.5 // attention+FFN math per request per step
const llmServe: SimModel = {
  id: 'llmServe',
  title: 'Token factory',
  params: [
    { key: 'weightsGB', label: 'Model weights', min: 1, max: 140, step: 1, value: 140, unit: 'GB' },
    { key: 'bits', label: 'Precision', min: 4, max: 16, step: 1, value: 16, unit: 'bit', snap: [4, 8, 16] },
    { key: 'batch', label: 'Batch size', min: 1, max: 64, step: 1, value: 1 },
  ],
  series: [
    { key: 'tps', label: 'Throughput (tok/s)', color: '#4fd1c5' },
    { key: 'itl', label: 'Per-user ITL (ms)', color: '#f4a26b' },
  ],
  readouts: [
    { key: 'tps', label: 'Throughput', unit: 'tok/s', decimals: 0 },
    { key: 'itl', label: 'ITL per user', unit: 'ms', decimals: 0 },
    { key: 'mathPct', label: 'GPU doing math', unit: '%', decimals: 0 },
    { key: 'gbPerTok', label: 'Data per token', unit: 'GB', decimals: 2 },
  ],
  init() {
    return baseState()
  },
  step(state, params, dt) {
    const weightsGB = params.weightsGB ?? 140
    const bits = params.bits ?? 16
    const batch = Math.round(params.batch ?? 1)
    // One decode step: stream (weights × bits/16) GB, then do the batch's math.
    const loadMs = (weightsGB * (bits / 16)) / (HBM_GBPS / 1000)
    const computeMs = batch * COMPUTE_MS_PER_REQ
    const stepMs = (loadMs + computeMs) * (0.97 + Math.random() * 0.06)
    const tps = (batch / stepMs) * 1000
    state.scalars.tps = tps
    state.scalars.itl = stepMs
    state.scalars.mathPct = (computeMs / (loadMs + computeMs)) * 100
    state.scalars.gbPerTok = (weightsGB * (bits / 16)) / batch
    push(state, 'tps', tps)
    push(state, 'itl', stepMs)
    state.t += dt
  },
}

/* ---------------------------------------------------------------- kvcache --
 * KV-cache pressure vessel: 4×80 GB of HBM minus 140 GB of weights leaves
 * 180 GB for the cache. Requests arrive, each growing toward its context
 * length at ~2K tokens/s of sim time; a naive allocator wastes most of the
 * pool (fragmentation + max-length over-reservation), a paged one doesn't.
 * When the usable pool is full, new arrivals are turned away.               */
const KV_BUDGET_GB = 180
const KV_GB_PER_KTOK = 0.32 // Llama-3-70B: ~320 KB per token
const kvcache: SimModel = {
  id: 'kvcache',
  title: 'KV-cache pressure',
  params: [
    { key: 'users', label: 'User demand', min: 1, max: 40, step: 1, value: 10 },
    { key: 'contextK', label: 'Context per user', min: 1, max: 64, step: 1, value: 8, unit: 'K tok' },
    { key: 'usablePct', label: 'Usable pool (naive→paged)', min: 20, max: 100, step: 5, value: 40, unit: '%' },
  ],
  series: [
    { key: 'kvGB', label: 'KV cache in use (GB)', color: '#f4a26b' },
    { key: 'active', label: 'Users served', color: '#4fd1c5' },
  ],
  readouts: [
    { key: 'active', label: 'Users served', decimals: 0 },
    { key: 'kvGB', label: 'KV cache', unit: 'GB', decimals: 1 },
    { key: 'capGB', label: 'Usable pool', unit: 'GB', decimals: 0 },
    { key: 'rejected', label: 'Turned away', decimals: 0 },
  ],
  actions: [
    {
      id: 'whale',
      label: '🐋 128K whale arrives',
      apply(state) {
        const reqs = state.scratch.reqs as { tokK: number; targetK: number }[]
        // A 128K-token prompt prefills the cache in one go (~41 GB), then
        // generates a little more — and starves everyone else while it lives.
        reqs.push({ tokK: 128, targetK: 132 })
      },
    },
  ],
  init() {
    const s = baseState()
    s.scratch.reqs = [] as { tokK: number; targetK: number }[]
    s.scratch.rejected = 0
    return s
  },
  step(state, params, dt) {
    const want = Math.round(params.users ?? 10)
    const contextK = params.contextK ?? 8
    const capGB = KV_BUDGET_GB * ((params.usablePct ?? 40) / 100)
    let reqs = state.scratch.reqs as { tokK: number; targetK: number }[]

    // Finished requests leave; everyone else generates ~2K tokens/s —
    // but a token only lands if the pool has a free block for its KV.
    reqs = reqs.filter((r) => r.tokK < r.targetK)
    let used = reqs.reduce((acc, r) => acc + r.tokK * KV_GB_PER_KTOK, 0)
    for (const r of reqs) {
      const wantK = Math.min(r.targetK - r.tokK, dt * 2)
      const grantK = Math.max(0, Math.min(wantK, (capGB - used) / KV_GB_PER_KTOK))
      r.tokK += grantK
      used += grantK * KV_GB_PER_KTOK
    }

    // Arrivals top the pool back up to demand — if the cache has room.
    while (reqs.length < want) {
      const startK = contextK * 0.2 // prompt arrives, answer grows
      if (used + startK * KV_GB_PER_KTOK > capGB) {
        state.scratch.rejected = (state.scratch.rejected as number) + 1
        break
      }
      reqs.push({ tokK: startK, targetK: contextK * (0.75 + Math.random() * 0.5) })
      used += startK * KV_GB_PER_KTOK
    }
    state.scratch.reqs = reqs

    const kvGB = used
    state.scalars.active = reqs.length
    state.scalars.kvGB = kvGB
    state.scalars.capGB = capGB
    state.scalars.rejected = state.scratch.rejected as number
    state.scalars.utilPct = capGB > 0 ? (kvGB / capGB) * 100 : 0
    push(state, 'kvGB', kvGB)
    push(state, 'active', reqs.length)
    state.t += dt
  },
}

/* -------------------------------------------------------------- glidepath --
 * A life-cycle (target-date) fund: the equity share glides linearly from
 * equityStart to equityEnd as the target year approaches, then holds. Each
 * real second ≈ 1 year, integrated monthly. Returns are illustrative fixed
 * drifts (equity 12%/yr ± noise, debt 6.5%). The "Market crash" action cuts
 * the EQUITY sleeve by 30% — so the same crash hurts less the further the
 * glide has de-risked. That asymmetry is the whole lesson.                  */
const glidepath: SimModel = {
  id: 'glidepath',
  title: 'Glide path',
  params: [
    { key: 'targetYears', label: 'Years to target', min: 5, max: 30, step: 1, value: 20 },
    { key: 'equityStart', label: 'Equity at start', min: 50, max: 100, step: 5, value: 90, unit: '%' },
    { key: 'equityEnd', label: 'Equity at target', min: 0, max: 40, step: 5, value: 20, unit: '%' },
    { key: 'monthly', label: 'Monthly SIP', min: 2000, max: 100000, step: 1000, value: 15000, unit: '₹' },
  ],
  series: [
    { key: 'corpusL', label: 'Corpus (₹ L)', color: '#4fd1c5' },
    { key: 'equityPct', label: 'Equity share (%)', color: '#e5b567' },
  ],
  readouts: [
    { key: 'yearsLeft', label: 'Years to target', decimals: 1 },
    { key: 'equityPct', label: 'Equity now', unit: '%', decimals: 0 },
    { key: 'corpusL', label: 'Corpus', unit: '₹ L', decimals: 1 },
    { key: 'crashHit', label: 'Last crash cost', unit: '%', decimals: 1 },
  ],
  actions: [
    {
      id: 'crash',
      label: 'Market crash (−30% equity)',
      apply(state, params) {
        const t = state.scratch.years as number
        const target = params.targetYears ?? 20
        const start = params.equityStart ?? 90
        const end = params.equityEnd ?? 20
        const frac = Math.min(1, Math.max(0, t / Math.max(1e-9, target)))
        const equityShare = (start + (end - start) * frac) / 100
        const corpus = state.scratch.corpus as number
        const hit = corpus * equityShare * 0.3
        state.scratch.corpus = corpus - hit
        state.scratch.crashHit = corpus > 0 ? (hit / corpus) * 100 : 0
      },
    },
  ],
  init() {
    const s = baseState()
    s.scratch.years = 0
    s.scratch.corpus = 0
    s.scratch.crashHit = 0
    return s
  },
  step(state, params, dt) {
    // 1 real second ≈ 1 year, integrated monthly (same clock as compound).
    const target = params.targetYears ?? 20
    const start = params.equityStart ?? 90
    const end = params.equityEnd ?? 20
    const monthly = params.monthly ?? 15000
    const prevYears = state.scratch.years as number
    const years = prevYears + dt
    let corpus = state.scratch.corpus as number

    const whole = Math.floor(years * 12) - Math.floor(prevYears * 12)
    for (let i = 0; i < whole; i++) {
      const frac = Math.min(1, Math.max(0, (state.scratch.years as number) / Math.max(1e-9, target)))
      const equityShare = (start + (end - start) * frac) / 100
      const equityMonthly = (0.12 + (Math.random() - 0.5) * 0.06) / 12
      const debtMonthly = 0.065 / 12
      const blended = equityShare * equityMonthly + (1 - equityShare) * debtMonthly
      corpus = corpus * (1 + blended) + monthly
    }
    state.scratch.years = years
    state.scratch.corpus = corpus

    const frac = Math.min(1, Math.max(0, years / Math.max(1e-9, target)))
    state.scalars.equityPct = start + (end - start) * frac
    state.scalars.yearsLeft = Math.max(0, target - years)
    state.scalars.corpusL = corpus / 100000
    state.scalars.crashHit = state.scratch.crashHit as number
    push(state, 'corpusL', corpus / 100000)
    push(state, 'equityPct', state.scalars.equityPct)
    state.t += dt
  },
}

/* ----------------------------------------------------------------- quorum --
 * N copies of every record; a write waits for W of them, a read asks R of
 * them. If R + W > N the two groups must share a node, so a read always meets
 * the latest acknowledged write. Smaller groups survive more dead nodes and
 * can miss it. Stale reads are SAMPLED: each read follows a write made to W
 * random LIVE nodes, with no catch-up in between. So a node dying with the
 * only new copy is not shown, and killing nodes can lower the figure. When
 * either side has stopped there is nothing to sample, and the readout is blank.
 * Availability is the exact binomial.                                        */
function choose(n: number, k: number): number {
  if (k < 0 || k > n) return 0
  let c = 1
  for (let i = 1; i <= k; i++) c = (c * (n - k + i)) / i
  return Math.round(c)
}

/** P(at least `need` of `n` independent nodes are up), as a percentage. */
function atLeastUp(n: number, need: number, pUp: number): number {
  let p = 0
  for (let k = need; k <= n; k++) p += choose(n, k) * Math.pow(pUp, k) * Math.pow(1 - pUp, n - k)
  return p * 100
}

const QUORUM_WINDOW = 400 // reads remembered by the observed-stale readout
const quorum: SimModel = {
  id: 'quorum',
  title: 'Quorum of replicas',
  params: [
    { key: 'n', label: 'Copies (N)', min: 1, max: 9, step: 1, value: 3 },
    { key: 'w', label: 'Write waits for (W)', min: 1, max: 9, step: 1, value: 1 },
    { key: 'r', label: 'Read asks (R)', min: 1, max: 9, step: 1, value: 1 },
    { key: 'nodeUp', label: 'Each node is up', min: 90, max: 99.9, step: 0.1, value: 99, unit: '%' },
  ],
  series: [
    { key: 'stale', label: 'Stale reads (%)', color: '#f4a26b' },
    { key: 'up', label: 'Nodes up', color: '#4fd1c5' },
  ],
  readouts: [
    { key: 'stale', label: 'Stale reads', unit: '%', decimals: 0 },
    { key: 'overlap', label: 'Overlap R+W−N', decimals: 0 },
    { key: 'tolerates', label: 'Dead nodes survived', decimals: 0 },
    { key: 'readAvail', label: 'Reads available', unit: '%', decimals: 3 },
    { key: 'writeAvail', label: 'Writes available', unit: '%', decimals: 3 },
    { key: 'serving', label: 'Serving now (0–2)', decimals: 0 },
  ],
  actions: [
    {
      id: 'kill',
      label: 'Kill a node',
      apply(state, params) {
        const n = Math.round(params.n ?? 3)
        state.scratch.dead = Math.min(n, (state.scratch.dead as number) + 1)
      },
    },
    {
      id: 'repair',
      label: 'Repair all',
      apply(state) {
        state.scratch.dead = 0
      },
    },
  ],
  init() {
    const s = baseState()
    s.scratch.dead = 0
    s.scratch.reads = [] as number[]
    s.scratch.setting = ''
    return s
  },
  step(state, params, dt) {
    const n = Math.round(params.n ?? 3)
    // A group can never be larger than the cluster.
    const w = Math.min(n, Math.round(params.w ?? 1))
    const r = Math.min(n, Math.round(params.r ?? 1))
    const dead = Math.min(n, state.scratch.dead as number)
    state.scratch.dead = dead
    const up = n - dead
    const pUp = (params.nodeUp ?? 99) / 100

    // Old samples describe the old cluster: drop them when a knob or a node moves.
    const setting = `${n}/${w}/${r}/${dead}`
    if (setting !== state.scratch.setting) {
      state.scratch.reads = []
      state.scratch.setting = setting
    }
    const reads = state.scratch.reads as number[]
    const canWrite = up >= w
    const canRead = up >= r
    if (canWrite && canRead) {
      for (let i = 0; i < 20; i++) {
        // Nodes 0..w-1 hold the newest write (labels are arbitrary); ask r
        // random live nodes and see whether any of them has it.
        const pool = Array.from({ length: up }, (_, k) => k)
        let fresh = false
        for (let j = 0; j < r; j++) {
          const at = j + Math.floor(Math.random() * (pool.length - j))
          ;[pool[j], pool[at]] = [pool[at], pool[j]]
          if (pool[j] < w) fresh = true
        }
        reads.push(fresh ? 0 : 1)
      }
      if (reads.length > QUORUM_WINDOW) reads.splice(0, reads.length - QUORUM_WINDOW)
    }

    if (reads.length) state.scalars.stale = (reads.reduce((a, b) => a + b, 0) / reads.length) * 100
    else delete state.scalars.stale
    // Exact chance that r of the live nodes miss the w that took the write.
    state.scalars.staleRisk = canWrite && canRead ? (choose(up - w, r) / choose(up, r)) * 100 : 0
    state.scalars.overlap = r + w - n
    state.scalars.consistent = r + w > n ? 1 : 0
    state.scalars.tolerates = Math.min(n - r, n - w)
    state.scalars.readAvail = atLeastUp(n, r, pUp)
    state.scalars.writeAvail = atLeastUp(n, w, pUp)
    state.scalars.serving = (canRead ? 1 : 0) + (canWrite ? 1 : 0)
    state.scalars.up = up
    // While nothing is sampled the chart holds the last figure it had.
    push(state, 'stale', state.scalars.stale ?? state.series.stale?.at(-1) ?? 0)
    push(state, 'up', up)
    state.t += dt
  },
}

/* ------------------------------------------------------------ replication --
 * One leader takes every write and streams it to its followers. Async: the
 * writer never waits, so followers trail by the lag and a leader crash loses
 * whatever had not left yet. Sync: nothing is lost, and every write pays the
 * trip. A follower read is stale when it arrives sooner after the write than
 * the lag; reads are taken as spread evenly over the second after a write.   */
const READ_SPREAD_MS = 1000
const LOCAL_WRITE_MS = 5
export const ELECTION_S = 3 // a follower is promoted this long after a crash
const REJOIN_S = 10 // the old leader comes back as a follower
const REBOOT_S = 12 // nobody to promote: wait for the only copy to restart
const replication: SimModel = {
  id: 'replication',
  title: 'Leader and followers',
  params: [
    { key: 'followers', label: 'Followers', min: 0, max: 5, step: 1, value: 2 },
    { key: 'lagMs', label: 'Trip to followers', min: 50, max: 3000, step: 50, value: 500, unit: 'ms' },
    { key: 'sync', label: 'Write waits for them (0 no, 1 yes)', min: 0, max: 1, step: 1, value: 0 },
    { key: 'followerReads', label: 'Reads sent to followers', min: 0, max: 100, step: 5, value: 50, unit: '%' },
    { key: 'writes', label: 'Writes', min: 10, max: 500, step: 10, value: 100, unit: '/s' },
  ],
  series: [
    { key: 'behind', label: 'Writes not yet copied', color: '#f4a26b' },
    { key: 'stale', label: 'Stale reads (%)', color: '#4fd1c5' },
  ],
  readouts: [
    { key: 'behind', label: 'Not yet copied', decimals: 0 },
    { key: 'stale', label: 'Stale reads', unit: '%', decimals: 0 },
    { key: 'writeMs', label: 'Write takes', unit: 'ms', decimals: 0 },
    { key: 'lost', label: 'Writes lost', decimals: 0 },
    { key: 'failovers', label: 'Failovers', decimals: 0 },
    { key: 'writeUp', label: 'Accepting writes (1 yes)', decimals: 0 },
  ],
  actions: [
    {
      id: 'kill',
      label: 'Kill the leader',
      apply(state, params) {
        if ((state.scratch.electing as number) > 0) return // already down
        const away = state.scratch.away as number[]
        const live = Math.max(0, Math.round(params.followers ?? 2) - away.length)
        if (live > 0) {
          // What had not reached a follower dies with the leader.
          state.scratch.lost = (state.scratch.lost as number) + Math.ceil(state.scratch.behind as number)
          state.scratch.electing = ELECTION_S
          state.scratch.promoting = true
          away.push(ELECTION_S + REJOIN_S)
        } else {
          state.scratch.electing = REBOOT_S
          state.scratch.promoting = false
        }
        state.scratch.behind = 0
      },
    },
  ],
  init() {
    const s = baseState()
    s.scratch.behind = 0
    s.scratch.lost = 0
    s.scratch.failovers = 0
    s.scratch.electing = 0
    s.scratch.promoting = false
    s.scratch.away = [] as number[]
    return s
  },
  step(state, params, dt) {
    const lagMs = params.lagMs ?? 500
    const sync = Math.round(params.sync ?? 0) === 1
    const writes = params.writes ?? 100

    const away = (state.scratch.away as number[]).map((t) => t - dt).filter((t) => t > 0)
    state.scratch.away = away
    const live = Math.max(0, Math.round(params.followers ?? 2) - away.length)

    let electing = state.scratch.electing as number
    if (electing > 0) {
      electing = Math.max(0, electing - dt)
      if (electing < 1e-9) {
        electing = 0
        if (state.scratch.promoting) state.scratch.failovers = (state.scratch.failovers as number) + 1
      }
      state.scratch.electing = electing
    }
    const leaderUp = electing === 0

    // The backlog fills at the write rate until the first copy lands, then
    // holds at one trip's worth of writes.
    const settled = sync || live === 0 ? 0 : (writes * lagMs) / 1000
    if (leaderUp) state.scratch.behind = Math.min(settled, (state.scratch.behind as number) + writes * dt)

    const missShare = sync || live === 0 ? 0 : Math.min(1, lagMs / READ_SPREAD_MS)
    state.scalars.behind = state.scratch.behind as number
    state.scalars.stale = (params.followerReads ?? 50) * missShare
    state.scalars.writeMs = LOCAL_WRITE_MS + (sync && live > 0 ? lagMs : 0)
    state.scalars.lost = state.scratch.lost as number
    state.scalars.failovers = state.scratch.failovers as number
    state.scalars.writeUp = leaderUp ? 1 : 0
    state.scalars.live = live
    push(state, 'behind', state.scalars.behind)
    push(state, 'stale', state.scalars.stale)
    state.t += dt
  },
}

/* ---------------------------------------------------------------- windows --
 * An endless stream cut into windows of `size` seconds, one ending every
 * `hop` seconds; an alarm fires when a window holds more than `limit` events.
 * hop = size is a tumbling window. The burst button drops limit + 1 events
 * astride the next window edge: enough to matter, and split in two by any
 * cut that falls in the middle of it. A burst is "whole" when one window held
 * all of it, whatever else was in that window, and "split" as soon as no later
 * window can. Bursts are kept far enough apart that no window touches two:
 * otherwise the tail of one and the head of the next would trip the alarm
 * together. Moving a knob starts a fresh stream.
 * A sliding window, re-counted at every step, is drawn for comparison.      */
const BURST_HALF_S = 1 // a burst spans one second either side of the edge
interface Burst { events: number[] }
const windows: SimModel = {
  id: 'windows',
  title: 'Windows over a stream',
  params: [
    { key: 'size', label: 'Window length', min: 4, max: 20, step: 1, value: 10, unit: 's' },
    { key: 'hop', label: 'New window every', min: 1, max: 20, step: 1, value: 10, unit: 's' },
    { key: 'limit', label: 'Alarm above', min: 5, max: 30, step: 1, value: 10, unit: 'events' },
    { key: 'rate', label: 'Everyday events', min: 0, max: 2, step: 0.1, value: 0.1, unit: '/s' },
  ],
  series: [
    { key: 'sliding', label: 'Events in the last window length', color: '#4fd1c5' },
    { key: 'result', label: 'Last window result', color: '#f4a26b' },
  ],
  readouts: [
    { key: 'result', label: 'Last window result', decimals: 0 },
    { key: 'alarms', label: 'Alarms', decimals: 0 },
    { key: 'peak', label: 'Highest true count', decimals: 0 },
    { key: 'whole', label: 'Bursts seen whole', decimals: 0 },
    { key: 'split', label: 'Bursts split', decimals: 0 },
    { key: 'copies', label: 'Windows open at once', decimals: 0 },
  ],
  actions: [
    {
      id: 'burst',
      label: 'Burst across an edge',
      apply(state, params) {
        const hop = Math.round(params.hop ?? 10)
        const n = Math.round(params.limit ?? 10) + 1
        if ((state.scratch.coming as number[]).length) return // one on its way at a time
        // The first edge that leaves the whole burst in the future, and clear
        // of any window that could still hold part of the last one.
        const earliest = Math.max(state.t + BURST_HALF_S + 0.2, state.scratch.clearFrom as number)
        const at = Math.ceil(earliest / hop) * hop
        state.scratch.clearFrom = at + (params.size ?? 10) + 2 * BURST_HALF_S
        const bursts = state.scratch.bursts as Burst[]
        const events = Array.from({ length: n }, (_, i) => at - BURST_HALF_S + ((i + 0.5) * 2 * BURST_HALF_S) / n)
        bursts.push({ events })
        ;(state.scratch.coming as number[]).push(...events)
      },
    },
  ],
  init() {
    const s = baseState()
    s.scratch.events = [] as number[]
    s.scratch.coming = [] as number[]
    s.scratch.bursts = [] as Burst[]
    s.scratch.result = 0
    s.scratch.peak = 0
    s.scratch.alarms = 0
    s.scratch.clearFrom = 0
    s.scratch.whole = 0
    s.scratch.split = 0
    s.scratch.setting = ''
    return s
  },
  step(state, params, dt) {
    const size = params.size ?? 10
    const hop = Math.max(1, Math.round(params.hop ?? 10))
    const limit = Math.round(params.limit ?? 10)
    const from = state.t
    // On a 1 ms grid, because 0.1 added fifty times is not 5 and an event at
    // the very end of a window would slip into the next one.
    const now = Math.round((from + dt) * 1000) / 1000

    const setting = `${size}/${hop}/${limit}/${params.rate ?? 0.1}`
    if (setting !== state.scratch.setting) {
      if (state.scratch.setting !== '') {
        state.scratch.events = []
        state.scratch.bursts = []
        state.scratch.coming = []
        state.scratch.clearFrom = 0
        state.scratch.result = 0
        state.scratch.alarms = 0
        state.scratch.whole = 0
        state.scratch.split = 0
        state.scratch.peak = 0
      }
      state.scratch.setting = setting
    }

    let events = state.scratch.events as number[]
    if (Math.random() < (params.rate ?? 0.1) * dt) events.push(from + Math.random() * dt)
    const coming = state.scratch.coming as number[]
    events.push(...coming.filter((t) => t <= now))
    state.scratch.coming = coming.filter((t) => t > now)
    // 20 s is the longest window the knob allows: nothing older is ever needed.
    events = events.filter((t) => t > now - 21)
    state.scratch.events = events

    // Did a window end during this step?
    const edge = Math.floor(now / hop) * hop
    const bursts = state.scratch.bursts as Burst[]
    if (edge > from) {
      const inside = (t: number): boolean => t > edge - size && t <= edge
      const count = events.filter(inside).length
      state.scratch.result = count
      if (count > limit) state.scratch.alarms = (state.scratch.alarms as number) + 1
      state.scratch.bursts = bursts.filter((b) => {
        if (b.events.every(inside)) {
          state.scratch.whole = (state.scratch.whole as number) + 1
          return false
        }
        // The next window starts after this burst began: none can hold all of it.
        if (edge + hop - size >= b.events[0]) {
          state.scratch.split = (state.scratch.split as number) + 1
          return false
        }
        return true
      })
    }
    const sliding = events.filter((t) => t > now - size).length
    state.scratch.peak = Math.max(state.scratch.peak as number, sliding)
    state.scalars.sliding = sliding
    state.scalars.result = state.scratch.result as number
    state.scalars.peak = state.scratch.peak as number
    state.scalars.alarms = state.scratch.alarms as number
    state.scalars.whole = state.scratch.whole as number
    state.scalars.split = state.scratch.split as number
    state.scalars.copies = Math.ceil(size / hop)
    push(state, 'sliding', sliding)
    push(state, 'result', state.scalars.result)
    state.t = now
  },
}

/* -------------------------------------------------------------- retrieval --
 * What reaches the model in a RAG system, and what it costs. The answer is a
 * passage of seven sentences in a row; a quick search returns k candidate
 * sentences, a reranker keeps some, and each kept one brings its neighbours.
 * The odds are ASSUMED, not measured: each candidate is the right one with
 * chance HIT if none before it was, and the reranker ranks the right one first
 * 7 times in 10, second otherwise. The hit is taken as the passage's middle
 * sentence. Everything shown follows exactly from those.                     */
const PASSAGE = 7 // sentences the full answer needs
const HIT = 0.45
const RANKED_FIRST = 0.7
const TOKENS_PER_SENTENCE = 25
const retrieval: SimModel = {
  id: 'retrieval',
  title: 'Retriever bench',
  params: [
    { key: 'k', label: 'Candidates searched', min: 1, max: 12, step: 1, value: 4 },
    { key: 'keep', label: 'Kept after reranking', min: 1, max: 12, step: 1, value: 4 },
    { key: 'window', label: 'Window (sentences each side)', min: 0, max: 8, step: 1, value: 1 },
  ],
  series: [
    { key: 'whole', label: 'Questions given the whole passage (%)', color: '#4fd1c5' },
    { key: 'useful', label: 'Text that belongs to the answer (%)', color: '#f4a26b' },
  ],
  readouts: [
    { key: 'found', label: 'Passage found', unit: '%', decimals: 1 },
    { key: 'complete', label: 'Of it, delivered', unit: '%', decimals: 0 },
    { key: 'tokens', label: 'Tokens a question', decimals: 0 },
    { key: 'useful', label: 'Text that is useful', unit: '%', decimals: 0 },
  ],
  init() {
    const s = baseState()
    s.scratch.asked = [] as number[]
    s.scratch.setting = ''
    return s
  },
  step(state, params, dt) {
    const k = Math.round(params.k ?? 4)
    const keep = Math.min(k, Math.round(params.keep ?? 4)) // cannot keep more than were found
    const window = Math.round(params.window ?? 1)
    const setting = `${k}/${keep}/${window}`
    if (setting !== state.scratch.setting) {
      state.scratch.asked = []
      state.scratch.setting = setting
    }

    const span = 2 * window + 1
    const covered = Math.min(PASSAGE, span)
    // With every candidate kept, the order they come in does not matter.
    const survives = keep >= 2 || k === 1 ? 1 : RANKED_FIRST
    const found = (1 - Math.pow(1 - HIT, k)) * survives

    const asked = state.scratch.asked as number[]
    for (let i = 0; i < 10; i++) asked.push(Math.random() < found && covered === PASSAGE ? 100 : 0)
    if (asked.length > 400) asked.splice(0, asked.length - 400)

    state.scalars.found = found * 100
    state.scalars.complete = (covered / PASSAGE) * 100
    state.scalars.tokens = keep * span * TOKENS_PER_SENTENCE
    // Averaged over questions: only the hit's window holds any of the passage.
    state.scalars.useful = ((found * covered) / (keep * span)) * 100
    state.scalars.whole = asked.reduce((a, b) => a + b, 0) / asked.length
    push(state, 'whole', state.scalars.whole)
    push(state, 'useful', state.scalars.useful)
    state.t += dt
  },
}

/* -------------------------------------------------------------- voiceTurn --
 * When a voice agent takes its turn. It answers after `wait` ms of quiet, so
 * anyone who pauses longer than that in mid-sentence is cut off; then it must
 * transcribe, think and start speaking. A bridge line ("let me check") starts
 * at once and covers the first part of that. ASSUMED, not measured: one pause
 * a turn, exponential with a 200 ms mean; 250 ms to transcribe; 150 ms to
 * begin speaking; a bridge line lasting 1.8 s. The caller hears two possible
 * gaps, before the first sound and after the bridge line; `silence` is the
 * longer. Everything shown follows exactly from those.                       */
const PAUSE_MEAN_MS = 200
const TRANSCRIBE_MS = 250
const START_SPEAKING_MS = 150
const BRIDGE_MS = 1800
const voiceTurn: SimModel = {
  id: 'voiceTurn',
  title: 'Taking the turn',
  params: [
    { key: 'wait', label: 'Quiet before it answers', min: 100, max: 1500, step: 50, value: 400, unit: 'ms' },
    { key: 'llmMs', label: 'Thinking time', min: 200, max: 4000, step: 100, value: 1500, unit: 'ms' },
    { key: 'bridge', label: 'Bridge line (0 off, 1 on)', min: 0, max: 1, step: 1, value: 0 },
  ],
  series: [
    { key: 'cut', label: 'Turns cut off (%)', color: '#f4a26b' },
    { key: 'gap', label: 'Longest silence (tenths of a second)', color: '#4fd1c5' },
  ],
  readouts: [
    { key: 'cutoff', label: 'Turns cut off', unit: '%', decimals: 1 },
    { key: 'silence', label: 'Longest silence', unit: 'ms', decimals: 0 },
    { key: 'answerMs', label: 'Answer ready after', unit: 'ms', decimals: 0 },
  ],
  init() {
    const s = baseState()
    s.scratch.turns = [] as number[]
    s.scratch.setting = ''
    return s
  },
  step(state, params, dt) {
    const wait = params.wait ?? 400
    const llmMs = params.llmMs ?? 1500
    const bridge = Math.round(params.bridge ?? 0) === 1
    if (state.scratch.setting !== wait) {
      state.scratch.turns = []
      state.scratch.setting = wait
    }

    const turns = state.scratch.turns as number[]
    for (let i = 0; i < 10; i++) {
      const pause = -PAUSE_MEAN_MS * Math.log(1 - Math.random())
      turns.push(pause > wait ? 100 : 0)
    }
    if (turns.length > 400) turns.splice(0, turns.length - 400)

    const answerMs = wait + TRANSCRIBE_MS + llmMs + START_SPEAKING_MS
    const firstSound = bridge ? wait + START_SPEAKING_MS : answerMs
    const afterBridge = bridge ? Math.max(0, answerMs - firstSound - BRIDGE_MS) : 0
    state.scalars.cutoff = 100 * Math.exp(-wait / PAUSE_MEAN_MS)
    state.scalars.silence = Math.max(firstSound, afterBridge)
    state.scalars.answerMs = answerMs
    state.scalars.cut = turns.reduce((a, b) => a + b, 0) / turns.length
    push(state, 'cut', state.scalars.cut)
    push(state, 'gap', state.scalars.silence / 100)
    state.t += dt
  },
}

/* ------------------------------------------------------------ reviewQueue --
 * A software team as two steps: coders open changes, reviewers finish them.
 * When the pile of open reviews reaches its limit, coders cannot open another
 * and review instead, at half the rate they would have written (ASSUMED). One
 * second is one working day. Waiting time is the pile divided by the pace at
 * which it is being cleared, averaged over the last ten days.                */
const HELP = 0.5 // reviews a coder manages for each change they would have written
const PACE_DAYS = 10
const reviewQueue: SimModel = {
  id: 'reviewQueue',
  title: 'Open reviews',
  params: [
    { key: 'code', label: 'Coders open', min: 1, max: 20, step: 1, value: 10, unit: '/day' },
    { key: 'review', label: 'Reviewers finish', min: 1, max: 20, step: 1, value: 5, unit: '/day' },
    { key: 'limit', label: 'Limit on open reviews', min: 2, max: 100, step: 1, value: 100 },
  ],
  series: [
    { key: 'pile', label: 'Open reviews', color: '#f4a26b' },
    { key: 'pace', label: 'Finished a day', color: '#4fd1c5' },
  ],
  readouts: [
    { key: 'shipped', label: 'Finished a day', decimals: 1 },
    { key: 'pile', label: 'Open reviews', decimals: 0 },
    { key: 'waitDays', label: 'Days waiting', decimals: 1 },
    { key: 'helping', label: 'Coders’ time on reviews', unit: '%', decimals: 0 },
  ],
  init() {
    const s = baseState()
    s.scratch.pile = 0
    s.scratch.done = [] as number[]
    s.scratch.helped = [] as number[]
    return s
  },
  step(state, params, dt) {
    const code = params.code ?? 10
    const review = params.review ?? 5
    const limit = Math.round(params.limit ?? 100)
    let pile = state.scratch.pile as number

    const full = pile >= limit
    if (!full) pile += code * dt
    const capacity = (review + (full ? code * HELP : 0)) * dt
    const done = Math.min(pile, capacity)
    pile -= done
    state.scratch.pile = pile

    const keep = Math.round(PACE_DAYS / dt)
    const recent = state.scratch.done as number[]
    const helped = state.scratch.helped as number[]
    recent.push(done)
    helped.push(full ? 100 : 0)
    if (recent.length > keep) recent.splice(0, recent.length - keep)
    if (helped.length > keep) helped.splice(0, helped.length - keep)

    const shipped = recent.reduce((a, b) => a + b, 0) / (recent.length * dt)
    state.scalars.shipped = shipped
    state.scalars.pile = pile
    state.scalars.waitDays = pile / Math.max(0.1, shipped)
    state.scalars.helping = helped.reduce((a, b) => a + b, 0) / helped.length
    push(state, 'pile', pile)
    push(state, 'pace', shipped)
    state.t += dt
  },
}

/* -------------------------------------------------------------- threshold --
 * One line drawn between two overlapping crowds. Everything gets a score from
 * 0 to 100; whatever scores at or above the line is taken for the real thing.
 * ASSUMED, not measured: both crowds are bell curves of spread SPREAD, the
 * others centred on OTHERS_AT and the real ones `gap` higher. `share` says how
 * many of those that turn up are real, which moves precision and neither of
 * the two error rates. Everything shown follows exactly from those.          */
const OTHERS_AT = 40
const SPREAD = 8
/** Share of a standard bell curve above z (Abramowitz & Stegun 7.1.26). */
function above(z: number): number {
  const x = Math.abs(z) / Math.SQRT2
  const t = 1 / (1 + 0.3275911 * x)
  const tail = (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x)
  return z >= 0 ? tail / 2 : 1 - tail / 2
}
const threshold: SimModel = {
  id: 'threshold',
  title: 'Where the line goes',
  params: [
    { key: 'line', label: 'The line', min: 20, max: 100, step: 1, value: 48 },
    { key: 'gap', label: 'Gap between the crowds', min: 0, max: 50, step: 1, value: 20 },
    { key: 'share', label: 'Share that is the real thing', min: 1, max: 50, step: 1, value: 10, unit: '%' },
  ],
  series: [
    { key: 'falseAlarm', label: 'Others wrongly taken (%)', color: '#f4a26b' },
    { key: 'missed', label: 'Real ones missed (%)', color: '#4fd1c5' },
  ],
  readouts: [
    { key: 'falseAlarm', label: 'Others wrongly taken', unit: '%', decimals: 1 },
    { key: 'recall', label: 'Real ones found', unit: '%', decimals: 1 },
    { key: 'precision', label: 'Of those taken, real', unit: '%', decimals: 0 },
  ],
  init() {
    return baseState()
  },
  step(state, params, dt) {
    const line = params.line ?? 48
    const share = (params.share ?? 10) / 100
    const wrong = above((line - OTHERS_AT) / SPREAD)
    const found = above((line - OTHERS_AT - (params.gap ?? 20)) / SPREAD)
    const hits = found * share
    const alarms = wrong * (1 - share)
    state.scalars.falseAlarm = wrong * 100
    state.scalars.recall = found * 100
    state.scalars.missed = (1 - found) * 100
    state.scalars.precision = (hits / Math.max(1e-12, hits + alarms)) * 100
    push(state, 'falseAlarm', state.scalars.falseAlarm)
    push(state, 'missed', state.scalars.missed)
    state.t += dt
  },
}

/* --------------------------------------------------------------- timeline --
 * A photo feed's two ways of working: copy each post into every follower's
 * list (ahead), or fetch it when a follower opens the app. Authors with more
 * than 10^limit followers are fetched. ASSUMED, not measured: three kinds of
 * author, and a reader who follows FOLLOWED of each. `wait` is how long the
 * largest author still copied ahead takes to reach the last follower; a
 * fetched post is there at the next opening. Everything follows from those.  */
const FOLLOWERS = [200, 50_000, 50_000_000]
const FOLLOWED = [180, 15, 5]
const timeline: SimModel = {
  id: 'timeline',
  title: 'Ahead or on opening',
  params: [
    { key: 'limit', label: 'Copied ahead up to 10^n followers', min: 1, max: 8, step: 1, value: 8 },
    { key: 'speed', label: 'Entries written (thousand/s)', min: 1, max: 50, step: 1, value: 20 },
  ],
  series: [
    { key: 'wait', label: 'Seconds to the last follower', color: '#f4a26b' },
    { key: 'lookups', label: 'Lookups on opening', color: '#4fd1c5' },
  ],
  readouts: [
    { key: 'wait', label: 'Seconds to the last follower', decimals: 1 },
    { key: 'lookups', label: 'Lookups on opening', decimals: 0 },
  ],
  init() {
    return baseState()
  },
  step(state, params, dt) {
    const limit = Math.pow(10, Math.round(params.limit ?? 8))
    const perSecond = (params.speed ?? 20) * 1000
    let largest = 0
    let lookups = 1 // the prepared list itself
    FOLLOWERS.forEach((n, i) => {
      if (n <= limit) largest = Math.max(largest, n)
      else lookups += FOLLOWED[i]
    })
    state.scalars.wait = largest / perSecond
    state.scalars.lookups = lookups
    push(state, 'wait', state.scalars.wait)
    push(state, 'lookups', lookups)
    state.t += dt
  },
}

export const SIM_MODELS: Record<string, SimModel> = {
  queue,
  failover,
  compound,
  retention,
  sipVsLump,
  retryStorm,
  fanout,
  marketCycle,
  llmServe,
  kvcache,
  glidepath,
  quorum,
  replication,
  windows,
  retrieval,
  voiceTurn,
  reviewQueue,
  threshold,
  timeline,
}
