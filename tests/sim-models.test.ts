import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { SIM_MODELS, type SimState } from '../src/sim/models.ts'

/** Run a model for `seconds` of sim time at the engine's fixed step. */
function run(id: string, params: Record<string, number>, seconds: number) {
  const m = SIM_MODELS[id]
  assert.ok(m, `model ${id} exists`)
  const p: Record<string, number> = {}
  for (const d of m.params) p[d.key] = params[d.key] ?? d.value
  const s = m.init(p)
  for (let t = 0; t < seconds; t += 0.1) m.step(s, p, 0.1)
  return s
}

test('every model survives a long run with finite readouts', () => {
  for (const [id, m] of Object.entries(SIM_MODELS)) {
    const s = run(id, {}, 60)
    for (const r of m.readouts) {
      const v = s.scalars[r.key]
      assert.ok(v == null || Number.isFinite(v), `${id}.${r.key} finite (got ${v})`)
    }
    for (const series of m.series) {
      assert.ok((s.series[series.key]?.length ?? 0) > 0, `${id} series ${series.key} populated`)
    }
  }
})

test('queue: stable below capacity, divergent past the knee', () => {
  const stable = run('queue', { rps: 400, servers: 5, serviceMs: 10 }, 30)
  assert.ok(stable.scalars.p99 < 60, `stable p99 ≈ service time (got ${stable.scalars.p99})`)
  assert.ok(Math.abs(stable.scalars.util - 80) < 3, `util ≈ 80% (got ${stable.scalars.util})`)

  const overload = run('queue', { rps: 900, servers: 5, serviceMs: 10 }, 30)
  assert.ok(overload.scalars.p99 > 1000, `overloaded p99 runs away (got ${overload.scalars.p99})`)
  assert.ok(overload.scalars.queueLen > 1000, 'queue grows without bound past capacity')
})

test('failover: observed availability ≈ MTBF/(MTBF+MTTR); design nines exact', () => {
  // stochastic, generous tolerance: analytic 60/(60.5) = 99.17%
  const one = run('failover', { replicas: 1, mtbfH: 60, mttrM: 30 }, 600)
  assert.ok(Math.abs(one.scalars.avail - 99.17) < 1.2, `observed ≈ analytic (got ${one.scalars.avail})`)

  // design (analytic) values are deterministic: u = 1.5/21.5, nines = -log10(u^n)
  const u = 1.5 / 21.5
  for (const n of [1, 2, 3]) {
    const s = run('failover', { replicas: n, mtbfH: 20, mttrM: 90 }, 1)
    const predicted = (1 - Math.pow(u, n)) * 100
    assert.ok(Math.abs(s.scalars.predAvail - predicted) < 1e-6, `design avail r=${n}`)
  }
})

test('compound: matches closed-form SIP future value within integration error', () => {
  const s = run('compound', { monthly: 10000, rate: 12, fee: 1 }, 20)
  const i = 12 / 1200
  const n = 240
  const closed = 10000 * ((Math.pow(1 + i, n) - 1) / i) * (1 + i)
  const rel = Math.abs(s.scalars.grossL * 100000 - closed) / closed
  assert.ok(rel < 0.03, `gross within 3% of closed form (rel ${rel})`)
  assert.ok(s.scalars.netL < s.scalars.grossL, 'fee drag strictly reduces the corpus')
})

test('glidepath: equity share interpolates exactly; crash damage scales with equity', () => {
  const m = SIM_MODELS.glidepath
  const p = { targetYears: 20, equityStart: 90, equityEnd: 20, monthly: 15000 }

  // equity% is deterministic linear interpolation regardless of return noise
  const s = m.init(p)
  for (let t = 0; t < 10; t += 0.1) m.step(s, p, 0.1) // 10 years = halfway
  assert.ok(Math.abs(s.scalars.equityPct - 55) < 1, `halfway equity ≈ 55% (got ${s.scalars.equityPct})`)
  assert.ok(s.scalars.corpusL > 0, 'corpus accumulates')

  const late = m.init(p)
  for (let t = 0; t < 20; t += 0.1) m.step(late, p, 0.1)
  assert.ok(Math.abs(late.scalars.equityPct - 20) < 1, 'at target the glide holds equityEnd')
  for (let t = 0; t < 5; t += 0.1) m.step(late, p, 0.1)
  assert.ok(Math.abs(late.scalars.equityPct - 20) < 1, 'past target it stays de-risked')

  // crash cost = 30% × current equity share, exactly
  const crash = m.actions?.find((a) => a.id === 'crash')
  assert.ok(crash, 'crash action exists')
  const early = m.init(p)
  for (let t = 0; t < 2; t += 0.1) m.step(early, p, 0.1) // equity ≈ 83%
  crash!.apply(early, p)
  m.step(early, p, 0.1)
  const lateHit = m.init(p)
  for (let t = 0; t < 19; t += 0.1) m.step(lateHit, p, 0.1) // equity ≈ 23.5%
  crash!.apply(lateHit, p)
  m.step(lateHit, p, 0.1)
  assert.ok(early.scalars.crashHit > 20 && early.scalars.crashHit < 28, `early crash costs ~25% (got ${early.scalars.crashHit})`)
  assert.ok(lateHit.scalars.crashHit < 9, `late crash costs <9% (got ${lateHit.scalars.crashHit})`)
  assert.ok(early.scalars.crashHit > 2 * lateHit.scalars.crashHit, 'the glide is the protection')
})

test('retention: exponential decay, review multiplies stability', () => {
  const m = SIM_MODELS.retention
  const p = { stability: 3 }
  const s = m.init(p)
  for (let t = 0; t < 3; t += 0.1) m.step(s, p, 0.1) // 6 simulated days
  assert.ok(Math.abs(s.scalars.recall - 100 * Math.exp(-6 / 3)) < 1.5, 'decay ≈ exp(-t/S)')
  const before = s.scalars.stabilityNow
  m.actions?.find((a) => a.id === 'review')?.apply(s, p)
  m.step(s, p, 0.1)
  assert.ok(s.scalars.stabilityNow > before, 'reviewing grows stability')
})

/** Exact binomial, computed a different way from the model (Pascal's triangle). */
function tail(n: number, need: number, p: number): number {
  let row = [1]
  for (let i = 0; i < n; i++) {
    const next = Array<number>(row.length + 1).fill(0)
    row.forEach((v, k) => { next[k] += v * (1 - p); next[k + 1] += v * p })
    row = next
  }
  return row.slice(need).reduce((a, b) => a + b, 0) * 100
}

test('quorum: overlap, tolerance and availability are exact for every N ≤ 9', () => {
  for (let n = 1; n <= 9; n++) {
    for (let w = 1; w <= n; w++) {
      for (let r = 1; r <= n; r++) {
        const s = run('quorum', { n, w, r, nodeUp: 95 }, 0.1)
        const at = `N=${n} W=${w} R=${r}`
        assert.equal(s.scalars.consistent, r + w > n ? 1 : 0, at)
        assert.equal(s.scalars.staleRisk === 0, r + w > n, `${at}: risk is zero exactly when the groups overlap`)
        assert.equal(s.scalars.tolerates, Math.min(n - r, n - w), at)
        assert.ok(Math.abs(s.scalars.readAvail - tail(n, r, 0.95)) < 1e-9, `${at} readAvail`)
        assert.ok(Math.abs(s.scalars.writeAvail - tail(n, w, 0.95)) < 1e-9, `${at} writeAvail`)
      }
    }
  }
})

test('quorum: sampled stale reads match the exact risk, and are never seen when groups overlap', () => {
  // N=3 W=1 R=1: two of the three copies are old, so 2/3 of reads are stale.
  const loose = run('quorum', { n: 3, w: 1, r: 1 }, 30)
  assert.ok(Math.abs(loose.scalars.staleRisk - 200 / 3) < 1e-9)
  // 400 samples: sigma is 2.4 points; 12 points is five sigma.
  assert.ok(Math.abs(loose.scalars.stale - 200 / 3) < 12, `observed ${loose.scalars.stale}`)
  assert.equal(run('quorum', { n: 5, w: 3, r: 3 }, 30).scalars.stale, 0)
  // Writes stopped: no reads are sampled, and 0% would read as "all is well".
  const m = SIM_MODELS.quorum
  const p = { n: 5, w: 3, r: 1, nodeUp: 99 }
  const s = m.init(p)
  for (let i = 0; i < 3; i++) m.actions!.find((a) => a.id === 'kill')!.apply(s, p)
  m.step(s, p, 0.1)
  assert.equal(s.scalars.serving, 1)
  assert.equal(s.scalars.stale, undefined)
  // Same on the chart: the line stays where it was instead of dropping to 0.
  const q = { n: 3, w: 2, r: 1, nodeUp: 99 }
  const c = m.init(q)
  for (let i = 0; i < 50; i++) m.step(c, q, 0.1)
  const last = c.series.stale.at(-1)!
  assert.ok(last > 0)
  for (let i = 0; i < 2; i++) m.actions!.find((a) => a.id === 'kill')!.apply(c, q)
  m.step(c, q, 0.1)
  assert.equal(c.series.stale.at(-1), last)
})

test('quorum: killing nodes stops exactly the side that needs more of them', () => {
  const m = SIM_MODELS.quorum
  const p = { n: 3, w: 3, r: 1, nodeUp: 99 }
  const s = m.init(p)
  const kill = m.actions!.find((a) => a.id === 'kill')!
  m.step(s, p, 0.1)
  assert.equal(s.scalars.serving, 2)
  kill.apply(s, p)
  m.step(s, p, 0.1)
  assert.equal(s.scalars.serving, 1, 'W=3 cannot be met by two nodes; R=1 still can')
  for (let i = 0; i < 5; i++) kill.apply(s, p)
  m.step(s, p, 0.1)
  assert.equal(s.scalars.up, 0, 'never fewer than zero nodes')
  assert.equal(s.scalars.serving, 0)
  m.actions!.find((a) => a.id === 'repair')!.apply(s, p)
  m.step(s, p, 0.1)
  assert.equal(s.scalars.up, 3)
  // Asking for more copies than exist means asking for all of them.
  assert.equal(run('quorum', { n: 3, w: 9, r: 1 }, 0.1).scalars.overlap, 1)
})

test('replication: the backlog and stale share rise with the lag; sync trades both for a slower write', () => {
  let before = { behind: -1, stale: -1 }
  for (const lagMs of [50, 200, 500, 900]) {
    const s = run('replication', { lagMs, writes: 100, followerReads: 50, sync: 0 }, 10)
    assert.ok(Math.abs(s.scalars.behind - lagMs / 10) < 1e-6, `behind = writes × lag (got ${s.scalars.behind})`)
    assert.ok(s.scalars.behind > before.behind && s.scalars.stale > before.stale, 'monotone in the lag')
    before = { behind: s.scalars.behind, stale: s.scalars.stale }
  }
  const sync = run('replication', { lagMs: 500, sync: 1, followerReads: 100 }, 10)
  assert.equal(sync.scalars.behind, 0)
  assert.equal(sync.scalars.stale, 0)
  assert.equal(sync.scalars.writeMs, 505)
})

test('replication: a leader kill loses the backlog, promotes in 3 s, and loses nothing when sync', () => {
  const m = SIM_MODELS.replication
  const kill = m.actions!.find((a) => a.id === 'kill')!
  const base = { followers: 2, lagMs: 500, sync: 0, followerReads: 50, writes: 100 }
  const crash = (p: Record<string, number>) => {
    const s = m.init(p)
    for (let i = 0; i < 100; i++) m.step(s, p, 0.1)
    kill.apply(s, p)
    kill.apply(s, p) // a second press while it is already down changes nothing
    m.step(s, p, 0.1)
    return s
  }
  const s = crash(base)
  assert.equal(s.scalars.lost, 50)
  assert.equal(s.scalars.writeUp, 0)
  assert.equal(s.scalars.live, 1, 'one follower is busy becoming the leader')
  for (let i = 0; i < 32; i++) m.step(s, base, 0.1)
  assert.equal(s.scalars.writeUp, 1, 'promoted within the window')
  assert.equal(s.scalars.failovers, 1)
  for (let i = 0; i < 110; i++) m.step(s, base, 0.1)
  assert.equal(s.scalars.live, 2, 'the old leader rejoined as a follower')

  assert.equal(crash({ ...base, sync: 1 }).scalars.lost, 0)

  // Nobody to promote: writes stay down until the only copy restarts.
  const alone = { ...base, followers: 0 }
  const a = crash(alone)
  for (let i = 0; i < 50; i++) m.step(a, alone, 0.1)
  assert.equal(a.scalars.writeUp, 0, 'still down well after a promotion would have finished')
  for (let i = 0; i < 80; i++) m.step(a, alone, 0.1)
  assert.equal(a.scalars.writeUp, 1)
  assert.equal(a.scalars.failovers, 0)
})

interface Lab { model: string; params: Record<string, number>; goals: { metric: string; op: string; value: number }[] }

const loadLab = (rel: string): Lab =>
  JSON.parse(readFileSync(new URL(`../public/content/packs/${rel}`, import.meta.url), 'utf8'))

/** Goals met right now, read the way the lab reads them: scalars, then knobs. */
function met(lab: Lab, s: SimState, p: Record<string, number>): number {
  const ops: Record<string, (a: number, b: number) => boolean> = {
    '<': (a, b) => a < b, '<=': (a, b) => a <= b, '>': (a, b) => a > b, '>=': (a, b) => a >= b,
  }
  return lab.goals.filter((g) => ops[g.op](s.scalars[g.metric] ?? p[g.metric], g.value)).length
}

test('quorum lab: starts unsolved and has exactly the one answer its debrief gives', () => {
  const lab = loadLab('sysarch-data-2026/sessions/12-quorum-lab.json')
  const start = run(lab.model, lab.params, 1)
  assert.ok(met(lab, start, lab.params) < lab.goals.length)
  const winners: string[] = []
  for (let n = 1; n <= 9; n++) {
    for (let w = 1; w <= n; w++) {
      for (let r = 1; r <= n; r++) {
        const p = { ...lab.params, n, w, r }
        if (met(lab, run(lab.model, p, 0.1), p) === lab.goals.length) winners.push(`${n}/${w}/${r}`)
      }
    }
  }
  assert.deepEqual(winners, ['5/3/3'])
})

test('failover lab: only waiting for near followers wins, whatever is changed or killed later', () => {
  const lab = loadLab('sysarch-data-2026/sessions/13-failover-lab.json')
  // Won at ANY moment counts: the lab watches continuously, so a test that
  // looked only at the end missed two back doors (PR #89 review).
  const attempt = (change: Record<string, number>, kills = 1, after: Record<string, number> = {}) => {
    const m = SIM_MODELS[lab.model]
    const p: Record<string, number> = { ...lab.params, ...change }
    const s = m.init(p)
    for (let i = 0; i < 100; i++) m.step(s, p, 0.1)
    assert.ok(met(lab, s, p) < lab.goals.length, 'a failover has to happen first')
    let won = false
    const watch = (steps: number) => {
      for (let i = 0; i < steps; i++) {
        m.step(s, p, 0.1)
        if (met(lab, s, p) === lab.goals.length) won = true
      }
    }
    for (let k = 0; k < kills; k++) {
      m.actions!.find((a) => a.id === 'kill')!.apply(s, p)
      watch(35)
    }
    Object.assign(p, after)
    watch(200)
    return won
  }
  assert.equal(attempt({}), false)
  assert.equal(attempt({ sync: 1 }), false, 'waiting for a far follower is too slow')
  assert.equal(attempt({ lagMs: 50 }), false, 'a near follower still loses the last writes')
  assert.equal(attempt({ sync: 1 }, 2), false, 'killing the last follower does not make a far write quick')
  assert.equal(attempt({ sync: 1, followers: 1 }), false, 'nor does having only one')
  assert.equal(attempt({ sync: 1 }, 1, { sync: 0, followerReads: 0 }), false, 'nor does switching back afterwards')
  assert.equal(attempt({ lagMs: 50 }, 1, { sync: 1 }), false, 'nor does starting to wait once the writes are gone')
  assert.equal(attempt({ sync: 1, lagMs: 50 }), true)
})

/** One burst astride an edge with no other traffic, run until it is settled. */
function burst(size: number, hop: number) {
  const m = SIM_MODELS.windows
  const p = { size, hop, limit: 10, rate: 0 }
  const s = m.init(p)
  for (let i = 0; i < 30; i++) m.step(s, p, 0.1) // the engine seeds 3 s
  const press = () => m.actions!.find((a) => a.id === 'burst')!.apply(s, p)
  press()
  press() // a second press before the same edge adds nothing
  for (let i = 0; i < 1000; i++) m.step(s, p, 0.1)
  return s.scalars
}

test('windows: a tumbling window splits the burst; any overlap of a second or more sees it whole', () => {
  for (const size of [4, 10, 20]) {
    const tumbling = burst(size, size)
    assert.equal(tumbling.peak, 11, 'the burst really was over the limit')
    assert.deepEqual([tumbling.whole, tumbling.split], [0, 1], `size ${size}: split in two`)
    for (let hop = 1; hop < size; hop++) {
      const b = burst(size, hop)
      assert.deepEqual([b.whole, b.split], [1, 0], `size ${size} hop ${hop}`)
      assert.equal(b.copies, Math.ceil(size / hop))
    }
  }
})

test('windows: however often the button is pressed, a tumbling window never sees more than a part', () => {
  const m = SIM_MODELS.windows
  const press = m.actions!.find((a) => a.id === 'burst')!
  for (const size of [4, 10, 20]) {
    const p = { size, hop: size, limit: 10, rate: 0 }
    const s = m.init(p)
    for (let i = 0; i < 2000; i++) {
      press.apply(s, p)
      m.step(s, p, 0.1)
      assert.ok(s.scalars.result <= 10, `size ${size}: a window held ${s.scalars.result}`)
    }
    assert.equal(s.scalars.alarms, 0)
    assert.ok(s.scalars.split >= 3, 'several bursts went through')
    assert.equal(s.scalars.peak, 11)
  }
  const p = { size: 10, hop: 6, limit: 10, rate: 0 }
  const s = m.init(p)
  press.apply(s, p)
  for (let i = 0; i < 600; i++) m.step(s, p, 0.1)
  assert.ok(s.scalars.alarms >= 1, 'with an overlap the alarm does fire')
})

test('windows: a split burst is reported at the edge that split it', () => {
  const m = SIM_MODELS.windows
  const p = { size: 10, hop: 10, limit: 10, rate: 0 }
  const s = m.init(p)
  m.actions!.find((a) => a.id === 'burst')!.apply(s, p)
  for (let i = 0; i < 99; i++) m.step(s, p, 0.1)
  assert.equal(s.scalars.split, 0)
  m.step(s, p, 0.1)
  assert.equal(s.scalars.split, 1)
})

test('windows: every event lands in exactly one tumbling window', () => {
  const m = SIM_MODELS.windows
  const p = { size: 5, hop: 5, limit: 30, rate: 0 }
  const s = m.init(p)
  s.scratch.coming = [0.05, 4.95, 5, 5.05, 9.99, 12] // 5 closes the first window
  const seen: number[] = []
  for (let i = 1; i <= 150; i++) {
    m.step(s, p, 0.1)
    if (i % 50 === 0) seen.push(s.scalars.result)
  }
  assert.deepEqual(seen, [3, 2, 1])
})

test('windows lab: exactly the overlapping, two-at-most settings win', () => {
  const lab = loadLab('sysarch-streams-2026/sessions/03-boundary-lab.json')
  const m = SIM_MODELS[lab.model]
  const press = m.actions!.find((a) => a.id === 'burst')!
  for (const size of [4, 10, 20]) {
    for (let hop = 1; hop <= 20; hop++) {
      const p: Record<string, number> = { ...lab.params, size, hop, rate: 0 }
      const s = m.init(p)
      for (let round = 0; round < 2; round++) {
        press.apply(s, p)
        for (let i = 0; i < 700; i++) m.step(s, p, 0.1)
      }
      const wins = met(lab, s, p) === lab.goals.length
      assert.equal(wins, size > hop && Math.ceil(size / hop) <= 2, `size ${size} hop ${hop}`)
    }
  }
})

test('windows: a knob moved mid-run starts the count again, so old catches never vouch for new settings', () => {
  const m = SIM_MODELS.windows
  const press = m.actions!.find((a) => a.id === 'burst')!
  const p = { size: 10, hop: 5, limit: 10, rate: 0 }
  const s = m.init(p)
  m.step(s, p, 0.1)
  press.apply(s, p)
  for (let i = 0; i < 400; i++) m.step(s, p, 0.1)
  assert.equal(s.scalars.whole, 1)
  press.apply(s, p) // in flight, aimed at an edge that is about to move
  p.hop = 10
  m.step(s, p, 0.1)
  assert.deepEqual([s.scalars.sliding, s.scalars.whole], [0, 0], 'the old stream is gone at once')
  p.rate = 2
  for (let i = 0; i < 300; i++) m.step(s, p, 0.1)
  assert.ok(s.scalars.peak > 0)
  p.rate = 0
  m.step(s, p, 0.1)
  assert.equal(s.scalars.peak, 0, 'the traffic knob starts afresh too')
  for (let i = 0; i < 600; i++) m.step(s, p, 0.1)
  assert.deepEqual([s.scalars.whole, s.scalars.split, s.scalars.peak, s.scalars.alarms], [0, 0, 0, 0])
})

test('retrieval: scalars follow from the stated odds; the sampled line agrees', () => {
  const at = (k: number, keep: number, window: number, s = 0.1) => run('retrieval', { k, keep, window }, s).scalars
  const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} vs ${b}`)
  close(at(1, 1, 3).found, 45)
  close(at(2, 2, 3).found, (0.45 + 0.55 * 0.45) * 100)
  close(at(2, 1, 3).found, (0.45 + 0.55 * 0.45) * 70)
  assert.equal(at(3, 9, 1).tokens, 3 * 3 * 25, 'cannot keep more than were found')
  assert.equal(at(6, 2, 0).found, at(6, 2, 8).found, 'the window finds nothing')
  close(at(6, 2, 1).complete, (3 / 7) * 100)
  assert.equal(at(6, 2, 5).complete, 100, 'a wider window than needed delivers no more than all of it')
  // 400 samples at 97%: sigma is under a point; six points is generous.
  assert.ok(Math.abs(at(6, 2, 3, 30).whole - at(6, 2, 3).found) < 6)
  assert.equal(at(6, 2, 2, 5).whole, 0, 'a cut passage is never whole')
})

test('retrieval lab: exactly the settings its debrief gives', () => {
  const lab = loadLab('ai-rag-2026/sessions/08-retrieval-lab.json')
  assert.ok(met(lab, run(lab.model, lab.params, 1), lab.params) < lab.goals.length)
  const winners = new Set<string>()
  for (let k = 1; k <= 12; k++) {
    for (let keep = 1; keep <= 12; keep++) {
      for (let window = 0; window <= 8; window++) {
        const p = { k, keep, window }
        if (met(lab, run(lab.model, p, 0.1), p) === lab.goals.length) winners.add(`${k}/${keep}/${window}`)
      }
    }
  }
  assert.deepEqual([...winners], [6, 7, 8, 9, 10, 11, 12].map((k) => `${k}/2/3`))
})

test('voiceTurn: interruptions fall with the wait; the bridge line hides silence and speeds up nothing', () => {
  const at = (p: Record<string, number>, s = 0.1) => run('voiceTurn', p, s).scalars
  for (const wait of [100, 400, 1500]) {
    assert.ok(Math.abs(at({ wait }).cutoff - 100 * Math.exp(-wait / 200)) < 1e-9)
  }
  const plain = at({ wait: 600, llmMs: 1400, bridge: 0 })
  assert.equal(plain.silence, 2400)
  const bridged = at({ wait: 600, llmMs: 1400, bridge: 1 })
  assert.equal(bridged.silence, 750)
  assert.equal(bridged.answerMs, plain.answerMs, 'the answer comes no sooner')
  // 250 + 4000 of work, less the 1.8 s the line covers: a second silence.
  assert.equal(at({ wait: 600, llmMs: 4000, bridge: 1 }).silence, 2450)
  // 400 samples near 13.5%: sigma is 1.7 points.
  assert.ok(Math.abs(at({ wait: 400 }, 30).cut - at({ wait: 400 }).cutoff) < 9)
})

test('turn-taking lab: exactly the waits its debrief gives, and never without the bridge line', () => {
  const lab = loadLab('ai-voice-2026/sessions/03-turn-lab.json')
  assert.ok(met(lab, run(lab.model, lab.params, 1), lab.params) < lab.goals.length)
  const waits = new Set<number>()
  let longest = 0
  for (let wait = 100; wait <= 1500; wait += 50) {
    for (let llmMs = 200; llmMs <= 4000; llmMs += 100) {
      for (const bridge of [0, 1]) {
        const p = { wait, llmMs, bridge }
        if (met(lab, run(lab.model, p, 0.1), p) < lab.goals.length) continue
        assert.equal(bridge, 1)
        waits.add(wait)
        longest = Math.max(longest, llmMs)
      }
    }
  }
  assert.deepEqual([...waits], [600, 650])
  assert.equal(longest, 2300, 'the thinking time its debrief allows')
})

test('reviewQueue: a limit moves effort to the slow step; the pace is the same for every limit, the wait is not', () => {
  const at = (p: Record<string, number>, days = 300) => run('reviewQueue', p, days).scalars
  // Blocked a share f of the time: 10(1 − f) = 5 + 5f, so f = 1/3 and 20/3 a day.
  const low = at({ code: 10, review: 5, limit: 10 })
  const high = at({ code: 10, review: 5, limit: 60 })
  for (const s of [low, high]) {
    assert.ok(Math.abs(s.shipped - 20 / 3) < 0.15, `settles at 6.67 (got ${s.shipped})`)
    assert.ok(Math.abs(s.helping - 100 / 3) < 3, `a third of the time (got ${s.helping})`)
  }
  assert.ok(low.waitDays < 2 && high.waitDays > 8)
  // Before a pile meets its limit the team only manages what reviewers do.
  assert.ok(Math.abs(at({ code: 10, review: 5, limit: 100 }, 12).shipped - 5) < 0.01)
  const easy = at({ code: 5, review: 8, limit: 10 })
  assert.ok(easy.pile < 1e-9 && Math.abs(easy.shipped - 5) < 1e-6, 'reviewers faster than coders: no pile')
})

test('review-queue lab: won by the limit alone, at 13 or less', () => {
  const lab = loadLab('ai-teamwork-2026/sessions/02-queue-lab.json')
  const hold = (lab as Lab & { holdSeconds: number }).holdSeconds
  const winners: number[] = []
  for (let limit = 2; limit <= 100; limit++) {
    const p: Record<string, number> = { ...lab.params, limit }
    const m = SIM_MODELS[lab.model]
    const s = m.init(p)
    let held = 0
    let best = 0
    for (let i = 0; i < 4000; i++) {
      m.step(s, p, 0.1)
      held = met(lab, s, p) === lab.goals.length ? held + 0.1 : 0
      best = Math.max(best, held)
    }
    if (best >= hold) winners.push(limit)
  }
  const faster: Record<string, number> = { ...lab.params, code: 20, limit: 15 }
  assert.ok(met(lab, run(lab.model, faster, 200), faster) < lab.goals.length, 'coding faster is not a way out')
  assert.equal(Math.min(...winners), 2)
  assert.equal(Math.max(...winners), 13)
  assert.equal(winners.length, 12, 'every limit in between wins too')
  // Moving the dial drains the pile for a while; that must not last long enough
  // to win (a 4 s hold did, at limits up to 17). Counted from the move: time
  // already spent at a winning limit was earned.
  for (const [first, days, then] of [[100, 20, 14], [100, 20, 17], [2, 10, 100], [2, 40, 60], [5, 30, 20]]) {
    const p: Record<string, number> = { ...lab.params, limit: first }
    const m = SIM_MODELS[lab.model]
    const s = m.init(p)
    for (let i = 0; i < days * 10; i++) m.step(s, p, 0.1)
    p.limit = then
    let held = 0
    for (let i = 0; i < 2000; i++) {
      m.step(s, p, 0.1)
      held = met(lab, s, p) === lab.goals.length ? held + 0.1 : 0
      assert.ok(held < hold, `${first} for ${days} days, then ${then}: held ${held.toFixed(1)} s`)
    }
  }
})

test('threshold: the line trades one mistake for the other; the share moves precision alone', () => {
  const at = (p: Record<string, number>) => run('threshold', p, 0.1).scalars
  const close = (a: number, b: number, e = 1e-4) => assert.ok(Math.abs(a - b) < e, `${a} vs ${b}`)
  close(at({ line: 40 }).falseAlarm, 50)
  close(at({ line: 60, gap: 20 }).recall, 50)
  close(at({ line: 48 }).falseAlarm, 15.8655) // one spread above: a textbook value
  close(at({ line: 32 }).falseAlarm, 84.1345)
  for (let line = 21; line <= 100; line++) {
    const [low, high] = [at({ line: line - 1 }), at({ line })]
    assert.ok(high.falseAlarm < low.falseAlarm && high.recall < low.recall, `line ${line}`)
  }
  const [rare, common] = [at({ share: 1 }), at({ share: 50 })]
  assert.equal(rare.falseAlarm, common.falseAlarm)
  assert.equal(rare.recall, common.recall)
  assert.ok(rare.precision < common.precision / 5)
  // Precision by counting, not by the model's own formula.
  const s = at({ line: 59, gap: 33, share: 10 })
  close(s.precision, (100 * 10 * s.recall) / (10 * s.recall + 90 * s.falseAlarm))
})

test('threshold lab: the line alone cannot win, and its debrief names what can', () => {
  const lab = loadLab('ai-device-memory-2026/sessions/04-threshold-lab.json')
  assert.ok(met(lab, run(lab.model, lab.params, 1), lab.params) < lab.goals.length)
  const winners: { line: number; gap: number }[] = []
  for (let line = 20; line <= 100; line++) {
    for (let gap = 0; gap <= 50; gap++) {
      for (const share of [1, 9, 10, 11, 50]) {
        const p = { line, gap, share }
        if (met(lab, run(lab.model, p, 0.1), p) !== lab.goals.length) continue
        assert.equal(share, 10)
        winners.push({ line, gap })
      }
    }
  }
  assert.equal(Math.min(...winners.map((w) => w.gap)), 33)
  assert.equal(Math.min(...winners.map((w) => w.line)), 59)
  assert.deepEqual(winners.filter((w) => w.gap === 33).map((w) => w.line), [59])
})

test('threshold: every page that embeds it says the curves are assumed', () => {
  const packs = new URL('../public/content/packs', import.meta.url).pathname
  let seen = 0
  const check = (spec: { type?: string; model?: string; caption?: string }, text: string, where: string) => {
    if (spec?.type !== 'sim' || spec.model !== 'threshold') return
    seen++
    assert.match(`${spec.caption} ${text}`, /assumed (curves|centres)/, where)
  }
  for (const pack of readdirSync(packs)) {
    for (const f of readdirSync(join(packs, pack, 'concepts'))) {
      const md = readFileSync(join(packs, pack, 'concepts', f), 'utf8')
      for (const m of md.matchAll(/```viz\s*\n([\s\S]*?)```/g)) check(JSON.parse(m[1]), md, `${pack}/${f}`)
    }
    for (const f of readdirSync(join(packs, pack, 'sessions'))) {
      const s = JSON.parse(readFileSync(join(packs, pack, 'sessions', f), 'utf8'))
      if (s.kind === 'lab' && s.model === 'threshold') {
        seen++
        assert.match(s.debrief, /curves are assumptions/, `${pack}/${f}`)
      }
      for (const step of s.steps ?? []) check(step.viz, step.body ?? '', `${pack}/${f}`)
    }
  }
  assert.ok(seen >= 5, `${seen} embeds found`)
})

test('timeline: the limit trades waiting for lookups; speed changes the wait alone', () => {
  const at = (limit: number, speed = 20) => run('timeline', { limit, speed }, 0.1).scalars
  assert.equal(at(8).wait, 2500)
  assert.equal(at(8).lookups, 1)
  assert.equal(at(1).wait, 0)
  assert.equal(at(1).lookups, 201)
  for (let limit = 2; limit <= 8; limit++) {
    assert.ok(at(limit).wait >= at(limit - 1).wait && at(limit).lookups <= at(limit - 1).lookups, `limit ${limit}`)
    assert.equal(at(limit, 5).lookups, at(limit, 50).lookups)
    assert.equal(at(limit, 5).wait, at(limit, 50).wait * 10)
  }
})

test('timeline lab: exactly the settings its debrief gives', () => {
  const lab = loadLab('sysarch-cases-2026/sessions/02-timeline-lab.json')
  assert.ok(met(lab, run(lab.model, lab.params, 1), lab.params) < lab.goals.length)
  const winners: string[] = []
  for (let limit = 1; limit <= 8; limit++) {
    for (let speed = 1; speed <= 50; speed++) {
      const p = { limit, speed }
      if (met(lab, run(lab.model, p, 0.1), p) === lab.goals.length) winners.push(`${limit}/${speed}`)
    }
  }
  const want: string[] = []
  for (const limit of [5, 6, 7]) for (let speed = 5; speed <= 20; speed++) want.push(`${limit}/${speed}`)
  assert.deepEqual(winners, want)
})
