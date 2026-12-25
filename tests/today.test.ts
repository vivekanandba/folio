// The front door knows today (specs/016 behaviour 4). Every number on it is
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

test('a first visit: nothing due, the first hall on offer, and a page to read first', async () => {
  seed({})
  const el = root()
  await todayPage.renderToday(el)
  const h1 = el.querySelector('h1')
  assert.ok(h1, 'the page has a heading')
  assert.match(h1.textContent, /Nothing is due/)
  const start = el.querySelector('.today-start')
  assert.ok(start, 'there is a way to start')
  // The first hall begins with a detective case, on a concept not read yet.
  assert.equal(start.getAttribute('href'), '#/pack/finance-mfi-2026-07/concept/flexi-cap-vs-multi-cap')
  assert.equal(start.textContent, 'Learn something new in Mutual Fund Insight — Jul 2026')
  assert.match(el.textContent, /Up next: Flexi-cap/)
  assert.equal(el.querySelector('.today-other')!.getAttribute('href'), '#/halls/money')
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

test('the due count and its split by floor are what the review queue holds, the top floor first', async () => {
  seed({
    concepts: Object.fromEntries([
      dueConcept('math-xii-2026', 'matrices'),
      dueConcept('math-xii-2026', 'determinants'),
      dueConcept('finance-mfi-2026-07', (await firstConcept('finance-mfi-2026-07'))),
    ]),
  })
  const el = root()
  await todayPage.renderToday(el)
  assert.match(el.querySelector('h1')!.textContent, /^3 concepts are due$/)
  // The stub matches compound selectors only, so find the list, then its items.
  const rows = el.querySelector('.today-split')!.querySelectorAll('a')
  assert.deepEqual(rows.map((a) => a.textContent), ['Floor 2 Numbers and chance 2 due', 'Floor 1 Money 1 due'])
  assert.deepEqual(rows.map((a) => a.getAttribute('href')), ['#/halls/numbers', '#/halls/money'])
  const ring = el.querySelector('.today-ring')
  assert.equal(ring?.getAttribute('aria-label'), '0 of 3 reviewed today')
  // Eight floors are longer than a phone's first screen (npm run e2e measures it).
  const text = el.querySelector('.today-due')!.textContent
  assert.ok(text.indexOf('Start the review') < text.indexOf('Numbers and chance'), 'the review comes before the floors')
})

test('the ring counts concepts reviewed today, in the same unit as the concepts still due', async () => {
  // daily[] counts sessions and cards (new ones included), not due concepts,
  // so it must not feed the ring: three sessions played, nothing reviewed.
  const t = srs.today()
  const [k, reviewed] = dueConcept('math-xii-2026', 'determinants') as [string, Record<string, unknown>]
  seed({
    concepts: Object.fromEntries([
      dueConcept('math-xii-2026', 'matrices'),
      [k, { ...reviewed, lastReviewedAt: new Date().toISOString(), due: srs.addDays(t, 3) }],
    ]),
    daily: { [t]: 3 },
  })
  const el = root()
  await todayPage.renderToday(el)
  assert.equal(el.querySelector('.today-ring')?.getAttribute('aria-label'), '1 of 2 reviewed today')
  const ring = el.querySelector('.today-ring') as unknown as { innerHTML: string }
  assert.match(ring.innerHTML, /ring-value/, 'one reviewed: the arc is drawn')
})

test('every due concept is counted, even past what one review holds', async () => {
  // buildToday caps the queue; the heading is an observation about the
  // ledger, so it counts what is due, and says how much today's review takes.
  const catalog = JSON.parse(readFileSync(join(PUBLIC, 'content/catalog.json'), 'utf8'))
  const entries: [string, unknown][] = []
  for (const ref of catalog.packs) {
    const meta = JSON.parse(readFileSync(join(PUBLIC, 'content', ref.path, 'folio.json'), 'utf8'))
    for (const c of meta.concepts) if (entries.length < 30) entries.push(dueConcept(meta.id, c))
  }
  seed({ concepts: Object.fromEntries(entries) })
  const el = root()
  await todayPage.renderToday(el)
  assert.match(el.querySelector('h1')!.textContent, /^30 concepts are due$/)
  const split = el.querySelector('.today-split')!.querySelectorAll('li')
  const sum = split.reduce((n, li) => n + Number(/(\d+) due$/.exec(li.textContent)![1]), 0)
  assert.equal(sum, 30, 'the split adds up to the heading, not to the queue')
  const cap = el.querySelector('.today-cap')
  assert.ok(cap, 'more is due than one review takes, so the page says so')
  assert.match(cap.textContent, /^\d+ of them in today’s review$/)
})

test('the week strip on the page lights the days in the ledger, and a streak of three is lit', async () => {
  const t = srs.today()
  seed({ daily: { [t]: 1, [srs.addDays(t, -1)]: 2, [srs.addDays(t, -2)]: 1 } })
  const el = root()
  await todayPage.renderToday(el)
  const days = el.querySelectorAll('.week-day')
  assert.equal(days.length, 7)
  // Read in words, not from an aria-label on a list item (often ignored).
  assert.ok(days.every((d) => /(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)/.test(d.textContent)), 'each day is named in its text')
  const expected = todayPage.weekStrip({ [t]: 1, [srs.addDays(t, -1)]: 2, [srs.addDays(t, -2)]: 1 }, t)
  assert.deepEqual(
    days.map((d) => /\blit\b/.test(d.getAttribute('class') ?? '')),
    expected.map((d) => d.lit),
  )
  const week = el.querySelector('.today-week')!
  assert.match(week.textContent, /3 days running/)
  assert.match(week.getAttribute('class') ?? '', /\bweek-alight\b/, 'three days is the first rung worth lighting')
})

test('two days is a streak but not yet lit', async () => {
  const t = srs.today()
  seed({ daily: { [t]: 1, [srs.addDays(t, -1)]: 1 } })
  const el = root()
  await todayPage.renderToday(el)
  const week = el.querySelector('.today-week')!
  assert.match(week.textContent, /2 days running/)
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
  const link = resume.querySelector('.today-next')!
  const next = link.getAttribute('href')!
  // Seeded without a recall date, so the concept is unread and its exercise waits for it.
  assert.equal(next, '#/pack/math-xii-2026/concept/relations-functions')
  assert.match(resume.textContent, /1 of 20 done/)
  assert.match(resume.textContent, /Floor 2 · Numbers and chance/, 'and the floor it stands on')
  assert.match(link.textContent, /^Next: \S/, 'the next session is named, not just linked')
})

test('where you stopped follows the last SESSION played, not the last review card', async () => {
  // A mixed review sets lastPackId to whichever hall its last card came from.
  seed({
    lastPackId: 'finance-mfi-2026-07',
    sessions: {
      'math-xii-2026::relations-explainer': {
        packId: 'math-xii-2026', sessionId: 'relations-explainer', score: 1, maxScore: 1,
        completedAt: new Date(Date.now() - 3600000).toISOString(),
      },
    },
  })
  const el = root()
  await todayPage.renderToday(el)
  assert.match(el.querySelector('.today-resume')!.textContent, /Class XII Maths/)
})

test('with no session played, the last hall opened is still a place to resume', async () => {
  seed({ lastPackId: 'math-xii-2026' })
  const el = root()
  await todayPage.renderToday(el)
  assert.match(el.querySelector('.today-resume')?.textContent ?? '', /0 of 20 done/)
})

test('a newest session from a hall since removed does not hide a live one', async () => {
  const at = (h: number) => new Date(Date.now() - h * 3600000).toISOString()
  seed({
    sessions: {
      'gone-hall::x': { packId: 'gone-hall', sessionId: 'x', score: 1, maxScore: 1, completedAt: at(1) },
      'math-xii-2026::relations-explainer': { packId: 'math-xii-2026', sessionId: 'relations-explainer', score: 1, maxScore: 1, completedAt: at(5) },
      // Corrupt import: no completedAt. It must not win the "latest" race.
      'equity-wi-2026-07::y': { packId: 'equity-wi-2026-07', sessionId: 'y', score: 1, maxScore: 1 },
    },
  })
  const el = root()
  await todayPage.renderToday(el)
  assert.match(el.querySelector('.today-resume')?.textContent ?? '', /Class XII Maths/)
})

test('a concept state whose own packId disagrees with its key does not break the page', async () => {
  // importProgress does not validate states; the key is what the app wrote.
  const [k, st] = dueConcept('math-xii-2026', 'matrices') as [string, Record<string, unknown>]
  seed({ concepts: { [k]: { ...st, packId: undefined } } })
  const el = root()
  await todayPage.renderToday(el)
  assert.match(el.querySelector('h1')!.textContent, /^1 concept is due$/)
  assert.deepEqual(el.querySelector('.today-split')!.querySelectorAll('li').map((li) => li.textContent), ['Floor 2 Numbers and chance 1 due'])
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
  const concepts = Object.fromEntries((meta.concepts as string[]).map((c) => [`equity-wi-2026-07::${c}`, { ...srs.freshState('equity-wi-2026-07', c), due: '2099-01-01' }]))
  seed({ lastPackId: 'equity-wi-2026-07', sessions, concepts })
  const el = root()
  await todayPage.renderToday(el)
  const resume = el.querySelector('.today-resume')!
  assert.equal(resume.querySelector('.today-next')!.getAttribute('href'), '#/pack/equity-wi-2026-07')
  assert.match(resume.textContent, new RegExp(`${meta.sessions.length} of ${meta.sessions.length} done`))
})

test('every concept learned: the page says so, and the unplayed stops are still offered', async () => {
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
  assert.match(el.querySelector('.today-start')!.getAttribute('href')!, /^#\/pack\/finance-mfi-2026-07\/session\//)
})

async function firstConcept(packId: string): Promise<string> {
  const catalog = JSON.parse(readFileSync(join(PUBLIC, 'content/catalog.json'), 'utf8'))
  const ref = catalog.packs.find((p: { id: string }) => p.id === packId)
  const meta = JSON.parse(readFileSync(join(PUBLIC, 'content', ref.path, 'folio.json'), 'utf8'))
  return meta.concepts[0]
}
