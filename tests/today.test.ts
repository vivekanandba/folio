// The front door knows tonight (specs/016 behaviour 4). Every number on it is
// read from the progress store; nothing is estimated (CON-DATA-001).

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { installDomStub } from './support/dom-stub.ts'
import { installModuleHooks } from './support/module-hooks.mjs'

installModuleHooks()
const { document } = installDomStub()

const PUBLIC = new URL('../public/', import.meta.url).pathname
globalThis.fetch = (async (input: string | URL) => {
  const path = String(input).replace(/^https?:\/\/[^/]+/, '').replace(/^\//, '').split('?')[0]
  try {
    const body = readFileSync(join(PUBLIC, path), 'utf8')
    return { ok: true, status: 200, json: async () => JSON.parse(body), text: async () => body } as Response
  } catch {
    return { ok: false, status: 404, json: async () => ({}), text: async () => '' } as Response
  }
}) as typeof fetch

const todayPage = await import('../src/pages/today.ts')
const srs = await import('../src/srs.ts')

type Node = {
  textContent: string
  getAttribute(k: string): string | null
  querySelector(s: string): Node | null
  querySelectorAll(s: string): Node[]
}
const root = () => document.createElement('div') as unknown as HTMLElement & Node
const storage = () => (globalThis as unknown as { localStorage: Storage }).localStorage

function seed(store: Record<string, unknown>): void {
  storage().clear()
  storage().setItem('folio-progress-v2', JSON.stringify({
    version: 2, sessions: {}, concepts: {}, attempts: [], daily: {}, ...store,
  }))
}

function dueConcept(packId: string, conceptId: string, daysAgo = 2): [string, unknown] {
  const due = srs.addDays(srs.today(), -daysAgo)
  return [`${packId}::${conceptId}`, {
    packId, conceptId, ease: 2.3, intervalDays: 3, reps: 2, lapses: 0,
    due, lastReviewedAt: due, mastery: 0.5, reviewCount: 2,
  }]
}

/* ------------------------------------------------------------ week strip --- */

test('the week runs Monday to Sunday and lights exactly the days with reviews', () => {
  // 2026-12-02 is a Wednesday.
  const week = todayPage.weekStrip({ '2026-11-30': 3, '2026-12-02': 1, '2026-11-29': 9 }, '2026-12-02')
  assert.deepEqual(week.map((d) => d.date), [
    '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06',
  ])
  assert.deepEqual(week.map((d) => d.label), ['M', 'T', 'W', 'T', 'F', 'S', 'S'])
  assert.deepEqual(week.map((d) => d.lit), [true, false, true, false, false, false, false],
    'the Sunday before (11-29) belongs to last week and lights nothing here')
  assert.deepEqual(week.map((d) => d.isToday), [false, false, true, false, false, false, false])
})

test('on a Sunday the week still starts on the Monday before', () => {
  const week = todayPage.weekStrip({}, '2026-12-06')
  assert.equal(week[0].date, '2026-11-30')
  assert.equal(week[6].isToday, true)
})

test('a zero count is not a review', () => {
  const week = todayPage.weekStrip({ '2026-12-01': 0 }, '2026-12-02')
  assert.equal(week[1].lit, false)
})

/* ---------------------------------------------------------- the page --- */

test('a first visit: nothing due, the new concepts on offer, one way in', async () => {
  seed({})
  const el = root()
  await todayPage.renderToday(el)
  const h1 = el.querySelector('h1')
  assert.ok(h1, 'the page has a heading')
  assert.match(h1.textContent, /Nothing is due/)
  const start = el.querySelector('.today-start')
  assert.ok(start, 'there is a way to start')
  assert.equal(start.getAttribute('href'), '#/review')
  assert.match(el.textContent, /new concepts? ready/)
  assert.equal(el.querySelector('.today-resume'), null, 'no history, so nowhere to resume')
  // "0/0" counts nothing; a ring is drawn only when there is something to count.
  assert.equal(el.querySelector('.today-ring'), null, 'no ring when nothing is due and nothing was reviewed')
})

test('a ring at zero draws no arc, not a dot', async () => {
  seed({ concepts: Object.fromEntries([dueConcept('math-xii-2026', 'matrices')]) })
  const el = root()
  await todayPage.renderToday(el)
  const ring = el.querySelector('.today-ring') as unknown as { innerHTML: string } | null
  assert.ok(ring, 'something is due, so the ring is drawn')
  assert.doesNotMatch(ring.innerHTML, /ring-value/, 'a zero-length round-capped stroke renders as a dot')
})

test('the due count and its split by subject are what the review queue holds', async () => {
  seed({
    concepts: Object.fromEntries([
      dueConcept('math-xii-2026', 'matrices'),
      dueConcept('math-xii-2026', 'determinants'),
      dueConcept('finance-mfi-2026-07', (await firstConcept('finance-mfi-2026-07'))),
    ]),
  })
  const el = root()
  await todayPage.renderToday(el)
  assert.match(el.querySelector('h1')!.textContent, /^3 concepts are due/)
  // The stub matches compound selectors only, so find the list, then its items.
  const split = el.querySelector('.today-split')!.querySelectorAll('li').map((li) => ({
    text: li.textContent, cls: li.getAttribute('class') ?? '',
  }))
  assert.deepEqual(split.map((s) => s.text), ['1 from Finance', '2 from Mathematics'])
  assert.match(split[0].cls, /\bhall-finance\b/, 'each line wears its hall colour')
  assert.match(split[1].cls, /\bhall-math\b/)
  const ring = el.querySelector('.today-ring')
  assert.equal(ring?.getAttribute('aria-label'), '0 of 3 reviewed tonight')
})

test('reviews already done tonight count toward the ring', async () => {
  seed({
    concepts: Object.fromEntries([dueConcept('math-xii-2026', 'matrices')]),
    daily: { [srs.today()]: 2 },
  })
  const el = root()
  await todayPage.renderToday(el)
  assert.equal(el.querySelector('.today-ring')?.getAttribute('aria-label'), '2 of 3 reviewed tonight')
})

test('the week strip on the page lights the nights in the ledger, and a streak of three is lit', async () => {
  const t = srs.today()
  seed({ daily: { [t]: 1, [srs.addDays(t, -1)]: 2, [srs.addDays(t, -2)]: 1 } })
  const el = root()
  await todayPage.renderToday(el)
  const days = el.querySelectorAll('.week-day')
  assert.equal(days.length, 7)
  const expected = todayPage.weekStrip({ [t]: 1, [srs.addDays(t, -1)]: 2, [srs.addDays(t, -2)]: 1 }, t)
  assert.deepEqual(
    days.map((d) => /\blit\b/.test(d.getAttribute('class') ?? '')),
    expected.map((d) => d.lit),
  )
  const week = el.querySelector('.today-week')!
  assert.match(week.textContent, /3 nights running/)
  assert.match(week.getAttribute('class') ?? '', /\bweek-alight\b/, 'three nights is the first rung worth lighting')
})

test('two nights is a streak but not yet lit', async () => {
  const t = srs.today()
  seed({ daily: { [t]: 1, [srs.addDays(t, -1)]: 1 } })
  const el = root()
  await todayPage.renderToday(el)
  const week = el.querySelector('.today-week')!
  assert.match(week.textContent, /2 nights running/)
  assert.doesNotMatch(week.getAttribute('class') ?? '', /\bweek-alight\b/)
})

test('where you stopped: the hall last opened, and its next unplayed session', async () => {
  seed({
    lastPackId: 'math-xii-2026',
    sessions: {
      'math-xii-2026::relations-explainer': {
        packId: 'math-xii-2026', sessionId: 'relations-explainer', score: 1, maxScore: 1,
        completedAt: new Date().toISOString(),
      },
    },
  })
  const el = root()
  await todayPage.renderToday(el)
  const resume = el.querySelector('.today-resume')
  assert.ok(resume, 'a hall was opened, so there is somewhere to resume')
  assert.match(resume.getAttribute('class') ?? '', /\bhall-math\b/)
  assert.match(resume.textContent, /Class XII Maths/)
  const link = resume.querySelector('a')!
  const next = link.getAttribute('href')!
  assert.match(next, /^#\/pack\/math-xii-2026\/session\//)
  assert.notEqual(next, '#/pack/math-xii-2026/session/relations-explainer', 'not the one already played')
  assert.match(resume.textContent, /1 of 20 done/)
})

test('a last hall that no longer exists is not offered', async () => {
  seed({ lastPackId: 'a-hall-since-removed' })
  const el = root()
  await todayPage.renderToday(el)
  assert.equal(el.querySelector('.today-resume'), null)
})

test('a hall played to the end resumes at the hall page, not a session', async () => {
  const meta = JSON.parse(readFileSync(join(PUBLIC, 'content/packs/equity-wi-2026-07/folio.json'), 'utf8'))
  const sessions: Record<string, unknown> = {}
  for (const f of meta.sessions as string[]) {
    const id = f.replace(/\.json$/, '').replace(/^\d+-/, '')
    sessions[`equity-wi-2026-07::${id}`] = { packId: 'equity-wi-2026-07', sessionId: id, score: 1, maxScore: 1, completedAt: new Date().toISOString() }
  }
  seed({ lastPackId: 'equity-wi-2026-07', sessions })
  const el = root()
  await todayPage.renderToday(el)
  const resume = el.querySelector('.today-resume')!
  assert.equal(resume.querySelector('a')!.getAttribute('href'), '#/pack/equity-wi-2026-07')
  assert.match(resume.textContent, new RegExp(`${meta.sessions.length} of ${meta.sessions.length} done`))
})

test('nothing due and nothing new: the page says so and points at the halls', async () => {
  // Every concept in every hall seen and scheduled for the future.
  const catalog = JSON.parse(readFileSync(join(PUBLIC, 'content/catalog.json'), 'utf8'))
  const concepts: Record<string, unknown> = {}
  const future = srs.addDays(srs.today(), 5)
  for (const ref of catalog.packs) {
    const meta = JSON.parse(readFileSync(join(PUBLIC, 'content', ref.path, 'folio.json'), 'utf8'))
    for (const c of meta.concepts) {
      concepts[`${meta.id}::${c}`] = { packId: meta.id, conceptId: c, ease: 2.5, intervalDays: 5, reps: 3, lapses: 0, due: future, lastReviewedAt: srs.today(), mastery: 0.9, reviewCount: 3 }
    }
  }
  seed({ concepts })
  const el = root()
  await todayPage.renderToday(el)
  assert.match(el.querySelector('h1')!.textContent, /all caught up/i)
  assert.equal(el.querySelector('.today-start')?.getAttribute('href'), '#/halls')
})

async function firstConcept(packId: string): Promise<string> {
  const catalog = JSON.parse(readFileSync(join(PUBLIC, 'content/catalog.json'), 'utf8'))
  const ref = catalog.packs.find((p: { id: string }) => p.id === packId)
  const meta = JSON.parse(readFileSync(join(PUBLIC, 'content', ref.path, 'folio.json'), 'utf8'))
  return meta.concepts[0]
}
