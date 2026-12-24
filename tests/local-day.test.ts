// A day is the learner's own (specs/045). The clock and the time zone are set
// for each case, because the fault only shows where the two dates disagree.

import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { mock, test } from 'node:test'
import { installDomStub } from './support/dom-stub.ts'
import { installModuleHooks } from './support/module-hooks.mjs'

installModuleHooks()
const { document } = installDomStub()
const PUBLIC = new URL('../public/', import.meta.url).pathname
globalThis.fetch = (async (input: string | URL) => {
  const path = String(input).replace(/^https?:\/\/[^/]+/, '').replace(/^\//, '').split('?')[0]
  const body = readFileSync(join(PUBLIC, path), 'utf8')
  return { ok: true, status: 200, json: async () => JSON.parse(body), text: async () => body } as Response
}) as typeof fetch

const srs = await import('../src/srs.ts')
const progress = await import('../src/progress.ts')
const { renderReport } = await import('../src/pages/report.ts')
const { renderToday } = await import('../src/pages/today.ts')

const KEY = 'folio-progress-v2'
const HALL = 'math-xii-2026'
const C = 'matrices'
const INDIA = 'Asia/Kolkata'
const LA = 'America/Los_Angeles'
const HOME = process.env.TZ

/** Run with the device in `zone` and its clock at this UTC moment. */
async function at(zone: string, utc: string, run: () => void | Promise<void>): Promise<void> {
  process.env.TZ = zone
  mock.timers.enable({ apis: ['Date'], now: new Date(utc) })
  try {
    await run()
  } finally {
    mock.timers.reset()
    if (HOME === undefined) delete process.env.TZ
    else process.env.TZ = HOME
  }
}
const put = (store: object): void => localStorage.setItem(KEY, JSON.stringify({ version: 2, sessions: {}, concepts: {}, attempts: [], daily: {}, ...store }))
const state = (due: string, more: object = {}) => ({
  packId: HALL, conceptId: C, ease: 2.5, intervalDays: 6, reps: 2, lapses: 0, due, lastReviewedAt: '', mastery: 0.5, reviewCount: 2, ...more,
})
const attempt = (utc: string) => ({ id: utc, packId: HALL, conceptIds: [C], source: 'flashcard', ref: C, normalized: 1, grade: 5, at: utc })
const streak = (): number => srs.streakOf(progress.loadProgress())

for (const [clock, utc] of [['00:30', '2026-12-23T19:00:00.000Z'], ['05:29', '2026-12-23T23:59:00.000Z']]) {
  test(`India, ${clock} on the 24th: it is the 24th`, () => at(INDIA, utc, () => {
    assert.equal(srs.today(), '2026-12-24')
    assert.ok(srs.isDue(state('2026-12-24')), 'what is due today is due')
    assert.ok(!srs.isDue(state('2026-12-25')))

    localStorage.clear()
    progress.markConceptLearned(HALL, C)
    assert.equal(progress.getConceptState(HALL, C)!.due, '2026-12-25', 'the first recall is tomorrow')
    progress.saveSessionResult({ packId: HALL, sessionId: 'x', kind: 'quiz', score: 4, maxScore: 4, completedAt: utc }, [C])
    assert.equal(progress.getConceptState(HALL, C)!.due, '2026-12-25', 'and stays there through an exercise')
    const store = progress.loadProgress()
    assert.deepEqual(store.daily, { '2026-12-24': 1 })
    assert.equal(store.attempts[0].at, utc, 'the moment is stored in UTC')
    assert.equal(streak(), 1)
  }))
}

test('Los Angeles, eight in the evening on the 23rd: it is not the 24th yet', () => at(LA, '2026-12-24T04:00:00.000Z', () => {
  assert.equal(srs.today(), '2026-12-23')
  assert.ok(!srs.isDue(state('2026-12-24')))
  localStorage.clear()
  progress.markConceptLearned(HALL, C)
  assert.equal(progress.getConceptState(HALL, C)!.due, '2026-12-24')
  progress.recordConceptReview(HALL, C, 1)
  assert.deepEqual(progress.loadProgress().daily, { '2026-12-23': 1 })
}))

test('a day is a day across the change to summer time', () => at(LA, '2026-03-08T07:30:00.000Z', () => {
  assert.equal(srs.today(), '2026-03-07')
  assert.equal(srs.addDays(srs.today(), 1), '2026-03-08')
  assert.equal(srs.addDays(srs.today(), 2), '2026-03-09')
}))

test('recall within the last days counts by local day', () => at(INDIA, '2026-12-23T19:00:00.000Z', () => {
  // 23 December 20:00 UTC is already the 24th in India, so one day back reaches it.
  assert.equal(srs.retentionRate([{ normalized: 1, at: '2026-12-22T18:31:00.000Z' }], 1), 1)
  assert.equal(srs.retentionRate([{ normalized: 1, at: '2026-12-22T18:29:00.000Z' }], 1), null)
}))

/* ---------------------------------------- a store from before the change --- */

/** What the app wrote for these moments while a day was the UTC day. */
const before = (moments: string[]) => ({
  daily: Object.fromEntries(moments.map((m) => [m.slice(0, 10), 1])),
  attempts: moments.map(attempt),
})
const daysOf = (from: string, n: number, time: string): string[] =>
  Array.from({ length: n }, (_, i) => `${srs.addDays(from, i)}T${time}:00.000Z`)

test('India, studying at two in the morning: the streak of five goes on', async () => {
  // 02:00 on the 20th to the 24th, stored under the 19th to the 23rd.
  put({ ...before(daysOf('2026-12-19', 5, '20:30')), concepts: { [`${HALL}::${C}`]: state('2026-12-25') } })
  const kept = localStorage.getItem(KEY)
  await at(INDIA, '2026-12-23T21:00:00.000Z', () => assert.equal(streak(), 5, 'the same night'))
  await at(INDIA, '2026-12-24T09:00:00.000Z', () => assert.equal(streak(), 5, 'the next noon'))
  await at(INDIA, '2026-12-24T20:00:00.000Z', () => {
    assert.equal(streak(), 5, 'the next night, before studying')
    assert.ok(srs.isDue(progress.getConceptState(HALL, C)), 'due on the date it always had')
    assert.equal(localStorage.getItem(KEY), kept, 'nothing is rewritten')
    progress.recordConceptReview(HALL, C, 1)
    assert.equal(streak(), 6)
  })
  await at(INDIA, '2026-12-27T09:00:00.000Z', () => assert.equal(streak(), 0, 'and a missed day still ends it'))
})

test('Los Angeles, studying in the evening: the streak of five goes on', async () => {
  // 20:00 on the 19th to the 23rd, stored under the 20th to the 24th.
  put({ ...before(daysOf('2026-12-20', 5, '04:00')), concepts: { [`${HALL}::${C}`]: state('2026-12-25') } })
  await at(LA, '2026-12-24T05:00:00.000Z', () => assert.equal(streak(), 5, 'the same evening'))
  await at(LA, '2026-12-24T18:00:00.000Z', () => assert.equal(streak(), 5, 'the next morning'))
  await at(LA, '2026-12-25T04:00:00.000Z', () => {
    progress.recordConceptReview(HALL, C, 1)
    assert.equal(streak(), 5, 'the 24th was counted already')
  })
  await at(LA, '2026-12-26T04:00:00.000Z', () => {
    assert.equal(streak(), 5)
    progress.recordConceptReview(HALL, C, 1)
    assert.equal(streak(), 6)
  })
})

test('learned in a Los Angeles evening before the change: its first recall is not pushed away', () =>
  at(LA, '2026-12-24T05:00:00.000Z', () => {
    // UTC said the 24th, so the recall was set for the 25th.
    const learned = state('2026-12-25', { intervalDays: 1, reps: 1, reviewCount: 1, learnedAt: '2026-12-24T04:00:00.000Z' })
    put({ concepts: { [`${HALL}::${C}`]: learned } })
    progress.saveSessionResult({ packId: HALL, sessionId: 'x', kind: 'quiz', score: 4, maxScore: 4, completedAt: '2026-12-24T05:00:00.000Z' }, [C])
    assert.equal(progress.getConceptState(HALL, C)!.due, '2026-12-25')
  }))

/** Study at these moments with the clock and the zone set, through the app itself. */
const study = async (zone: string, moments: string[]): Promise<void> => {
  for (const m of moments) await at(zone, m, () => { progress.recordConceptReview(HALL, C, 0.5) })
}

test('a streak that was broken stays broken', async () => {
  const everyOther = (from: string, time: string) => [0, 2, 4, 6, 8, 10, 12].map((n) => `${srs.addDays(from, n)}T${time}:00.000Z`)
  // 02:00 in India, every other night up to the 24th.
  put(before(everyOther('2026-12-11', '20:30')))
  await at(INDIA, '2026-12-24T09:00:00.000Z', () => assert.equal(streak(), 1))
  await study(INDIA, ['2026-12-25T20:30:00.000Z'])
  await at(INDIA, '2026-12-26T09:00:00.000Z', () => {
    assert.equal(streak(), 1, 'the 25th was missed')
    const plaques = Object.keys(progress.loadProgress().milestones ?? {})
    assert.deepEqual(plaques.filter((id) => id.startsWith('streak')), [], 'and no plaque was given for it')
  })
  // 20:00 in Los Angeles, every other evening up to the 23rd.
  put(before(everyOther('2026-12-12', '04:00')))
  await at(LA, '2026-12-24T05:00:00.000Z', () => assert.equal(streak(), 1))
  // One evening missed in the middle of a run.
  put(before([...daysOf('2026-12-15', 4, '04:00'), ...daysOf('2026-12-20', 5, '04:00')]))
  await at(LA, '2026-12-24T05:00:00.000Z', () => assert.equal(streak(), 5))
})

test('days counted after the change mean the same wherever they are read', async () => {
  localStorage.clear()
  await study(INDIA, [0, 2, 4, 6].map((n) => `${srs.addDays('2027-01-04', n)}T00:30:00.000Z`)) // six in the morning
  await at(INDIA, '2027-01-10T06:00:00.000Z', () => assert.equal(streak(), 1))
  await at(LA, '2027-01-10T06:00:00.000Z', () => assert.equal(streak(), 1))
  localStorage.clear()
  await study(INDIA, daysOf('2027-01-04', 4, '00:30'))
  await at(LA, '2027-01-07T06:00:00.000Z', () => assert.equal(streak(), 4, 'a flight west does not end it'))
})

test('the last study before the change is the latest, wherever it stands in the log', async () => {
  const s = before(daysOf('2026-12-19', 5, '20:30'))
  put({ ...s, attempts: [s.attempts[4], ...s.attempts.slice(0, 4), attempt('zzz'), null] })
  await at(INDIA, '2026-12-24T20:00:00.000Z', () => assert.equal(streak(), 5))
})

test('a streak across the change shows on the pages, and earns its plaque', async () => {
  put(before(daysOf('2026-12-18', 6, '20:30'))) // six nights, the last on the 24th
  await at(INDIA, '2026-12-24T20:30:00.000Z', async () => {
    const earned = progress.recordConceptReview(HALL, C, 0.5)
    assert.ok(earned.some((m) => m.id === 'streak-7'))
    assert.match((await page(renderToday)).querySelector('.today-week')!.textContent, /7 days running/)
    assert.match((await page(renderReport)).textContent, /7day streak/)
  })
})

test('a streak across the change outlives the attempt log', async () => {
  put(before(daysOf('2026-12-14', 10, '20:30'))) // ten nights, the last on the 24th
  await at(INDIA, '2026-12-24T09:00:00.000Z', () => assert.equal(streak(), 10))
  for (const m of daysOf('2026-12-24', 12, '20:30')) await study(INDIA, Array<string>(50).fill(m))
  await at(INDIA, '2027-01-04T21:00:00.000Z', () => {
    assert.equal(progress.loadProgress().attempts[0].at > '2026-12-24', true, 'fixture: the old attempts are gone')
    assert.equal(streak(), 22)
  })
})

test('the first version\'s history is counted under the local day', () => at(INDIA, '2026-12-24T09:00:00.000Z', () => {
  localStorage.clear()
  const completedAt = '2026-12-23T19:00:00.000Z'
  localStorage.setItem('folio-progress-v1', JSON.stringify({ version: 1, sessions: { a: { packId: HALL, sessionId: 'a', kind: 'quiz', score: 1, maxScore: 1, completedAt } } }))
  assert.deepEqual(progress.loadProgress().daily, { '2026-12-24': 1 })
  assert.equal(streak(), 1)
  localStorage.clear()
}))

/* ------------------------------------------------------------ the pages ---- */

type N = { textContent: string; getAttribute: (a: string) => string | null; querySelector: (s: string) => N | null; querySelectorAll: (s: string) => N[] }
const page = async (render: (root: HTMLElement) => Promise<void>): Promise<N> => {
  const el = document.createElement('div')
  document.body.append(el)
  await render(el as unknown as HTMLElement)
  return el as unknown as N
}

test('Today and the report show the local day', () => at(INDIA, '2026-12-23T19:00:00.000Z', async () => {
  put({
    concepts: {
      [`${HALL}::${C}`]: state('2026-12-30', { lastReviewedAt: '2026-12-23T18:45:00.000Z' }),
      [`${HALL}::determinants`]: { ...state('2026-12-24'), conceptId: 'determinants' },
    },
    daily: { '2026-12-23': 1, '2026-12-24': 7 },
    // Half past ten in the evening, then a quarter past midnight: another day.
    attempts: [attempt('2026-12-23T17:00:00.000Z'), attempt('2026-12-23T18:45:00.000Z')],
    milestones: { 'first-exhibit': '2026-12-23T18:45:00.000Z' },
  })
  const report = await page(renderReport)
  assert.match(report.textContent, /Today: 7 reviews/)
  assert.equal(report.querySelectorAll('.streak-dot').at(-1)!.getAttribute('title'), '2026-12-24: 7')
  assert.equal(report.querySelectorAll('.streak-dot').at(-2)!.getAttribute('title'), '2026-12-23: 1')
  assert.match(report.textContent, /Recorded 2026-12-24/)
  assert.match(report.querySelector('.report-curve')!.textContent, /same dayno data yet1–2 days100% · n=1/)

  const now = await page(renderToday)
  assert.equal(now.querySelector('.is-today')!.getAttribute('title'), '2026-12-24')
  assert.match(now.querySelector('.is-today')!.getAttribute('class')!, /\blit\b/)
  assert.equal(now.querySelector('.today-ring')!.getAttribute('aria-label'), '1 of 2 reviewed today')
  assert.match(now.querySelector('.today-week')!.textContent, /2 days running/, 'both days of study are seen')
  localStorage.clear()
}))

test('only dayOf turns a moment into a day', () => {
  const src = new URL('../src/', import.meta.url).pathname
  const files = readdirSync(src, { recursive: true }) as string[]
  const cuts = files.filter((f) => f.endsWith('.ts')).flatMap((f) =>
    readFileSync(join(src, f), 'utf8').split('\n')
      .map((line, i) => `${f}:${i + 1}: ${line.trim()}`)
      .filter((l) => /(slice|substring|substr)\(0, ?10\)|split\('T'\)|toDateString|toLocaleDateString|getUTC(Date|Month|FullYear)/.test(l)))
  assert.deepEqual(cuts.filter((l) => !/\bdt\.|the UTC day, as the counts had it/.test(l)), [], 'but for addDays, and the one look at how days were counted')
})
