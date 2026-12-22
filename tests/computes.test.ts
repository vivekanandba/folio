import assert from 'node:assert/strict'
import { test } from 'node:test'
import { COMPUTES } from '../src/computes.ts'

/** Golden values for every whitelisted compute, checked against closed forms
 *  computed independently here — not against the implementation itself. */

const close = (actual: number, expected: number, rel = 1e-9): void => {
  assert.ok(
    Math.abs(actual - expected) <= Math.abs(expected) * rel + 1e-9,
    `expected ${expected}, got ${actual}`,
  )
}

test('compound: lump sum growth', () => {
  close(COMPUTES.compound({ principal: 1000, rate: 10, years: 2 }), 1210)
  close(COMPUTES.compound({ principal: 46, rate: 25, years: 20 }), 46 * Math.pow(1.25, 20))
})

test('sipFuture: end-of-month SIP future value', () => {
  // rate 0 → simple sum of contributions
  close(COMPUTES.sipFuture({ monthly: 1000, rate: 0, years: 1 }), 12000)
  // closed form: P * ((1+i)^n - 1)/i * (1+i)
  const i = 12 / 1200
  const n = 120
  close(COMPUTES.sipFuture({ monthly: 10000, rate: 12, years: 10 }), 10000 * ((Math.pow(1 + i, n) - 1) / i) * (1 + i))
})

test('realReturn: inflation-adjusted', () => {
  close(COMPUTES.realReturn({ nominal: 12, inflation: 6 }), (1.12 / 1.06 - 1) * 100)
})

test('weightedYield: strips return of capital', () => {
  close(COMPUTES.weightedYield({ yield: 10, returnOfCapital: 40 }), 6)
})

test('downtime ↔ availabilityPct are inverses', () => {
  close(COMPUTES.downtime({ availability: 99.9 }), 525.6)
  close(COMPUTES.availabilityPct({ downtime: 525.6 }), 99.9)
  for (const a of [99, 99.5, 99.95, 99.99]) {
    close(COMPUTES.availabilityPct({ downtime: COMPUTES.downtime({ availability: a }) }), a)
  }
})

test('feeImpact: gross minus net future value', () => {
  const gross = 1000000 * Math.pow(1.12, 20)
  const net = 1000000 * Math.pow(1.105, 20)
  close(COMPUTES.feeImpact({ principal: 1000000, grossReturn: 12, expenseRatio: 1.5, years: 20 }), gross - net)
})

test('impliedCagr: multiple over years', () => {
  close(COMPUTES.impliedCagr({ start: 100, end: 800, years: 15 }), (Math.pow(8, 1 / 15) - 1) * 100)
})

test('simpleIncome', () => {
  close(COMPUTES.simpleIncome({ principal: 1000000, yield: 7.5 }), 75000)
})

test('answerTime: first token plus the flow', () => {
  close(COMPUTES.answerTime({ ttft: 0.5, tokens: 600, tps: 80 }), 8)
  close(COMPUTES.answerTime({ ttft: 0.5, tokens: 600, tps: 1200 }), 1)
})

test('passWithin, freshness, f1, flaggedReal: closed forms', () => {
  close(COMPUTES.passWithin({ p: 50, tries: 3 }), 87.5)
  close(COMPUTES.passWithin({ p: 40, tries: 1 }), 40)
  close(COMPUTES.freshness({ days: 0, half: 7 }), 100)
  close(COMPUTES.freshness({ days: 28, half: 7 }), 6.25)
  close(COMPUTES.f1({ precision: 40, recall: 60 }), 48)
  close(COMPUTES.f1({ precision: 0, recall: 0 }), 0)
  close(COMPUTES.flaggedReal({ people: 1000, cases: 20, recall: 90, falseAlarm: 5 }), (18 / 67) * 100)
  close(COMPUTES.flaggedReal({ people: 1000, cases: 0, recall: 0, falseAlarm: 0 }), 0)
})

test('chainPass and bloomMaybe: closed forms', () => {
  close(COMPUTES.chainPass({ p: 90, steps: 10 }), 0.9 ** 10 * 100)
  close(COMPUTES.chainPass({ p: 100, steps: 50 }), 100)
  // One mark, one bit an entry: 1 − 1/e of the bits are set.
  close(COMPUTES.bloomMaybe({ bits: 1, hashes: 1 }), (1 - 1 / Math.E) * 100)
  const at = (bits: number, hashes: number) => COMPUTES.bloomMaybe({ bits, hashes })
  assert.ok(at(16, 4) < at(8, 4) && at(8, 4) < at(4, 4), 'more bits always help')
  assert.ok(at(8, 6) < at(8, 1) && at(8, 6) < at(8, 12), 'more marks help up to a point')
})

test('loraShare and fedTraffic: closed forms', () => {
  // 4096² = 16,777,216 numbers; two 4096 × 32 strips = 262,144 → 1.5625%.
  close(COMPUTES.loraShare({ width: 4096, rank: 32 }), (262144 / 16777216) * 100)
  // The course's worked example: 53 MB, two clients, one round = 212 MB.
  close(COMPUTES.fedTraffic({ modelMB: 53, clients: 2, rounds: 1 }), 0.212)
  close(COMPUTES.fedTraffic({ modelMB: 40, clients: 50, rounds: 25 }), 100)
})

test('tripTime: trips times one-way time', () => {
  close(COMPUTES.tripTime({ trips: 16, ms: 200 }), 3200)
  close(COMPUTES.tripTime({ trips: 16, ms: 50 }), 800)
})

test('LLM sizing computes', () => {
  close(COMPUTES.kvCacheGB({ tokensK: 32 }), 10.24)
  close(COMPUTES.modelMemory({ paramsB: 70, bits: 8 }), 70)
  close(COMPUTES.modelMemory({ paramsB: 7, bits: 16 }), 14)
  assert.equal(COMPUTES.gpusNeeded({ gb: 70, gpuGB: 80 }), 1)
  assert.equal(COMPUTES.gpusNeeded({ gb: 90, gpuGB: 80 }), 2)
  assert.equal(COMPUTES.usersFit({ poolGB: 180, gb: 5.12 }), Math.floor(180 / 5.12))
})
