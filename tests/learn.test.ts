// Learning something new (specs/041): it follows the hall's route, and never
// tests what the learner has not met. Walked over every hall that ships.

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { installDomStub } from './support/dom-stub.ts'
import { installModuleHooks } from './support/module-hooks.mjs'

installModuleHooks()
const { document } = installDomStub()
const PUBLIC = new URL('../public/', import.meta.url).pathname
let refuse: RegExp | null = null
globalThis.fetch = (async (input: string | URL) => {
  const path = String(input).replace(/^https?:\/\/[^/]+/, '').replace(/^\//, '').split('?')[0]
  try {
    if (refuse?.test(path)) throw new Error('offline')
    const body = readFileSync(join(PUBLIC, path), 'utf8')
    return { ok: true, status: 200, json: async () => JSON.parse(body), text: async () => body } as Response
  } catch {
    return { ok: false, status: 404, json: async () => ({}), text: async () => '' } as Response
  }
}) as typeof fetch

const content = await import('../src/content.ts')
const { learnOffer, lastHall, settleOldWalkthroughs } = await import('../src/learn.ts')
const { loadHallRoute } = await import('../src/hall-route.ts')
const progress = await import('../src/progress.ts')
const { href } = await import('../src/router.ts')
const { addDays, buildToday, isLearned, today } = await import('../src/srs.ts')
const { renderToday } = await import('../src/pages/today.ts')
const { renderPack } = await import('../src/pages/pack.ts')
const { renderConcept } = await import('../src/pages/concept.ts')
const { renderSession } = await import('../src/pages/session.ts')
const { renderReview } = await import('../src/pages/review.ts')
const { renderReport } = await import('../src/pages/report.ts')
const { renderFloors } = await import('../src/pages/floors.ts')

type Node = {
  textContent: string
  click: () => void
  getAttribute: (a: string) => string | null
  querySelector: (s: string) => Node | null
  querySelectorAll: (s: string) => Node[]
}
const root = (): HTMLElement & Node => document.createElement('div') as unknown as HTMLElement & Node
const storage = globalThis.localStorage as unknown as Storage
const seed = (store: Record<string, unknown>): void =>
  storage.setItem('folio-progress-v2', JSON.stringify({ version: 2, sessions: {}, concepts: {}, attempts: [], daily: {}, ...store }))

const catalog = await content.loadCatalog()
const halls = await Promise.all(catalog.packs.map(async (p) => ({ path: p.path, meta: await content.loadPackMeta(p.path) })))
const metas = halls.map((h) => h.meta)
const MATH = 'math-xii-2026'
const EQUITY = 'equity-wi-2026-07'

const learned = (packId: string, id: string): boolean => isLearned(progress.getConceptState(packId, id))

// First in this file: sessions are remembered once read, so later nothing could refuse them.
test('old walkthroughs that cannot be read now are settled on a later page', async () => {
  storage.clear()
  seed({ sessions: { broken: null, [`${EQUITY}::anatomy-explainer`]: { packId: EQUITY, sessionId: 'anatomy-explainer', kind: 'explainer', score: 1, maxScore: 1, completedAt: '2026-06-01T10:00:00.000Z' }, [`${MATH}::relations-explainer`]: { packId: MATH, sessionId: 'relations-explainer', kind: 'explainer', score: 1, maxScore: 1, completedAt: '2026-07-01T10:00:00.000Z' } } })
  refuse = /math-xii-2026\/sessions\//
  await settleOldWalkthroughs()
  assert.equal(progress.loadProgress().walkthroughsSettled, undefined)
  assert.equal(Object.keys(progress.loadProgress().concepts).filter((k) => k.startsWith(EQUITY)).length > 0, true, 'what could be read is settled')
  // And with the hall unreadable, learning still leads somewhere: its page.
  const offer = await learnOffer(halls)
  assert.equal(href(offer.step!.route), `#/pack/${MATH}`)
  refuse = null
  await settleOldWalkthroughs()
  assert.ok(learned(MATH, 'relations-functions'))
})

test('following the offer finishes every shipped hall, and never tests an unread concept', async () => {
  for (const { path, meta } of halls) {
    storage.clear()
    // The hall was chosen, so it is the only one looked at.
    let before = ''
    const sessions = await Promise.all(meta.sessions.map((f) => content.loadSession(path, f)))
    const limit = meta.concepts.length + sessions.length
    let steps = 0
    for (; ; steps++) {
      const { step } = await learnOffer([{ path, meta }])
      if (!step) break
      assert.ok(steps < limit, `${meta.id}: more steps than pages`)
      const to = href(step.route)
      assert.notEqual(to, before, `${meta.id}: ${to} twice in a row`)
      before = to
      if (step.route.name === 'concept') {
        assert.ok(!learned(meta.id, step.route.conceptId), `${to} is learned already`)
        progress.markConceptLearned(meta.id, step.route.conceptId)
        continue
      }
      assert.ok(step.route.name === 'session')
      const { sessionId } = step.route
      const s = sessions.find((x) => x.id === sessionId)!
      if (s.kind !== 'explainer') {
        for (const c of s.conceptIds) if (meta.concepts.includes(c)) assert.ok(learned(meta.id, c), `${to} asks about ${c}, unread`)
      }
      progress.saveSessionResult({ packId: meta.id, sessionId: s.id, kind: s.kind, score: s.kind === 'explainer' ? 0 : 5, maxScore: s.kind === 'explainer' ? 0 : 5, completedAt: new Date().toISOString() }, s.conceptIds)
    }
    // All in one sitting, and still every first recall is tomorrow, as the page promises.
    for (const c of meta.concepts) assert.equal(progress.getConceptState(meta.id, c)?.due, addDays(today(), 1), `${meta.id}/${c}`)
    for (const s of sessions) assert.ok(progress.getSessionResult(meta.id, s.id), `${meta.id}/${s.id} left unplayed`)
  }
  storage.clear()
})

test('the hall is the last one a session was played or a concept learned in, not the last card', () => {
  const at = (h: number) => new Date(Date.now() - h * 3600000).toISOString()
  const session = (packId: string, h: number) => ({ [`${packId}::x`]: { packId, sessionId: 'x', kind: 'quiz', score: 1, maxScore: 1, completedAt: at(h) } })
  storage.clear()
  assert.equal(lastHall(metas), undefined)
  seed({ lastPackId: 'finance-mfi-2026-08', sessions: session(MATH, 5) })
  assert.equal(lastHall(metas)!.id, MATH)
  seed({ sessions: session(MATH, 5), concepts: { [`${EQUITY}::moats`]: { learnedAt: at(1), due: '2099-01-01' } } })
  assert.equal(lastHall(metas)!.id, EQUITY, 'marking as learned is working in a hall')
  seed({ sessions: { ...session(MATH, 5), ...session('gone', 1) } })
  assert.equal(lastHall(metas)!.id, MATH, 'a hall since removed is passed over')
  seed({ sessions: { ...session(MATH, 5), [`${EQUITY}::y`]: { packId: EQUITY, completedAt: 'unknown' }, bad: null } })
  assert.equal(lastHall(metas)!.id, MATH, 'neither is a record without a real time')
  seed({ lastPackId: EQUITY, sessions: { bad: null } })
  assert.equal(lastHall(metas)!.id, EQUITY, 'with nothing else, the last card is better than nothing')
})

test('Today: with something due, the review stays first and learning is the quieter link', async () => {
  const due = addDays(today(), -1)
  seed({ concepts: { [`${MATH}::matrices`]: { packId: MATH, conceptId: 'matrices', ease: 2.5, intervalDays: 1, reps: 1, lapses: 0, due, lastReviewedAt: due, mastery: 0.5, reviewCount: 1, learnedAt: `${due}T08:00:00.000Z` } } })
  const el = root()
  await renderToday(el)
  assert.equal(el.querySelectorAll('.primary').length, 1)
  assert.equal(el.querySelector('.today-start')!.textContent, 'Start the review')
  assert.match(el.querySelector('.today-learn')!.textContent, /^Learn something new in Class XII Maths/)
  assert.equal(el.querySelector('.today-other')!.getAttribute('href'), '#/halls/numbers')
})

test('Today: a finished hall offers the choice of another, and itself to revisit', async () => {
  const { path, meta } = halls.find((h) => h.meta.id === EQUITY)!
  storage.clear()
  const sessions = await Promise.all(meta.sessions.map((f) => content.loadSession(path, f)))
  for (const s of sessions) progress.saveSessionResult({ packId: EQUITY, sessionId: s.id, kind: s.kind, score: 1, maxScore: 1, completedAt: new Date().toISOString() }, s.conceptIds)
  for (const c of meta.concepts) progress.markConceptLearned(EQUITY, c)
  const el = root()
  await renderToday(el)
  assert.equal(el.querySelector('.today-start')!.textContent, 'Choose another hall')
  assert.equal(el.querySelector('.today-start')!.getAttribute('href'), '#/halls/money')
  assert.equal(el.querySelector('.today-other')!.getAttribute('href'), `#/pack/${EQUITY}`)
})

test('every Next says the same, in every hall, and none opens an exercise on something unread', async () => {
  let differs = 0
  let reads = 0
  for (const { path, meta } of halls) {
    storage.clear()
    const { route, sessions } = await loadHallRoute(path, meta)
    const order = [...route.stations.flatMap((s) => s.stops), ...route.finale]
    // Up to the first exercise, each walkthrough finished as the app would.
    const taught = order.slice(0, Math.max(1, order.findIndex((o) => o.kind !== 'explainer')))
    for (const o of taught) {
      const s = sessions.find((x) => x.id === o.id)!
      progress.saveSessionResult({ packId: meta.id, sessionId: s.id, kind: s.kind, score: 0, maxScore: 0, completedAt: new Date().toISOString() }, s.conceptIds)
    }
    const front = root()
    const hall = root()
    await renderToday(front)
    await renderPack(hall, meta.id)
    const offered = hall.querySelector('.route-next')!.getAttribute('href')!
    assert.equal(front.querySelector('.today-next')!.getAttribute('href'), offered, meta.id)
    assert.equal(front.querySelector('.today-start')!.getAttribute('href'), offered, meta.id)
    const marked = hall.querySelectorAll('a').filter((a) => a.getAttribute('aria-current') === 'step')
    assert.deepEqual(marked.map((a) => a.getAttribute('href')), [offered], `${meta.id}: the mark is on what Next opens`)
    const here = hall.querySelectorAll('.station').filter((s) => /\bhere\b/.test(s.getAttribute('class')!))
    assert.equal(here.length, 1, meta.id)
    assert.ok(here[0].querySelectorAll('a').some((a) => a.getAttribute('href') === offered), `${meta.id}: in the station marked as here`)
    assert.ok(/station-read/.test(here[0].getAttribute('class')!) || here[0].getAttribute('open') !== null, `${meta.id}: which is open`)
    const stop = sessions.find((s) => offered === `#/pack/${meta.id}/session/${s.id}`)
    if (!stop) reads++
    else if (stop.kind !== 'explainer') for (const c of stop.conceptIds) assert.ok(learned(meta.id, c), `${offered} asks about ${c}`)
    const byFile = meta.sessions.map(content.sessionIdOf).find((id) => !taught.some((o) => o.id === id))
    if (stop && stop.id !== byFile) differs++
  }
  assert.ok(differs > 0, 'fixture: some hall tells route order and file order apart')
  assert.ok(reads > 0, 'fixture: some hall has something to read first')
})

test('the end of a session leads to the page to read, not to the exercise that asks about it', async () => {
  for (const { path, meta } of halls) {
    storage.clear()
    const { route, sessions } = await loadHallRoute(path, meta)
    const order = [...route.stations.flatMap((s) => s.stops), ...route.finale]
    const at = order.findIndex((o, i) => order[i - 1]?.kind === 'explainer' && o.kind !== 'explainer' &&
      sessions.find((s) => s.id === o.id)!.conceptIds.some((c) => !sessions.find((s) => s.id === order[i - 1].id)!.conceptIds.includes(c)))
    if (at < 0) continue
    for (const o of order.slice(0, at - 1)) progress.saveSessionResult({ packId: meta.id, sessionId: o.id, kind: 'quiz', score: 1, maxScore: 1, completedAt: new Date().toISOString() }, [])
    const el = root()
    await renderSession(el, meta.id, order[at - 1].id)
    for (let i = 0; i < 40 && !el.querySelector('.saved-note'); i++) el.querySelectorAll('.primary').at(-1)!.click()
    await new Promise((r) => setTimeout(r, 30))
    assert.match(el.querySelector('.saved-next')!.getAttribute('href')!, /\/concept\//)
    return
  }
  assert.fail('fixture: no such pair of stops')
})

test('every stop played but a concept unread: each way on is its page', async () => {
  const { path, meta } = halls.find((h) => h.meta.id === EQUITY)!
  storage.clear()
  const sessions = await Promise.all(meta.sessions.map((f) => content.loadSession(path, f)))
  for (const s of sessions) progress.saveSessionResult({ packId: EQUITY, sessionId: s.id, kind: 'quiz', score: 1, maxScore: 1, completedAt: new Date().toISOString() }, s.conceptIds)
  for (const c of meta.concepts.slice(0, -1)) progress.markConceptLearned(EQUITY, c)
  const want = `#/pack/${EQUITY}/concept/${meta.concepts.at(-1)}`
  const front = root()
  const hall = root()
  await renderToday(front)
  await renderPack(hall, EQUITY)
  assert.deepEqual([front.querySelector('.today-start'), front.querySelector('.today-next'), hall.querySelector('.route-next')].map((a) => a!.getAttribute('href')), [want, want, want])
})

test('a new learner sees the page to read first marked, though its station has no stops', async () => {
  storage.clear()
  const el = root()
  await renderPack(el, 'finance-mfi-2026-07')
  assert.match(el.querySelector('.station-read')!.getAttribute('class')!, /\bhere\b/)
  assert.match(el.querySelector('.station-read')!.textContent, /· next$/)
})

test('nothing due: no page sends the learner to an empty review', async () => {
  storage.clear()
  const report = root()
  await renderReport(report)
  assert.equal(report.querySelector('.primary')!.getAttribute('href'), '#/')
  progress.saveSessionResult({ packId: MATH, sessionId: 'relations-explainer', kind: 'explainer', score: 0, maxScore: 0, completedAt: new Date().toISOString() }, ['relations-functions'])
  const page = root()
  await renderConcept(page, MATH, 'relations-functions')
  const floor = root()
  await renderFloors(floor, { name: 'map', floorId: 'numbers' })
  for (const el of [page, floor]) assert.ok(!el.querySelectorAll('a').some((a) => a.getAttribute('href') === '#/review'))
})

test('the report counts reading, and leaves out what is no longer on show', async () => {
  storage.clear()
  progress.markConceptLearned(MATH, 'matrices')
  let el = root()
  await renderReport(el)
  assert.doesNotMatch(el.textContent, /Nothing to tally/)
  const gone = { packId: 'gone', conceptId: 'x', ease: 2.5, intervalDays: 1, reps: 1, lapses: 0, due: '2026-01-01', lastReviewedAt: '', mastery: 0, reviewCount: 1 }
  seed({ concepts: { 'gone::x': gone } })
  el = root()
  await renderReport(el)
  assert.equal(el.querySelector('.report-lamp'), null)
})

test('a page read because a stop needed it leads on: to the next unread one, then to the stop', async () => {
  // A hall and a point in it where the next stop is an exercise on several unread concepts.
  for (const { path, meta } of halls) {
    storage.clear()
    const { route, sessions } = await loadHallRoute(path, meta)
    const order = [...route.stations.flatMap((s) => s.stops), ...route.finale]
    const exam = sessions.find((s) => s.id === order.find((o) => o.kind !== 'explainer' && sessions.find((x) => x.id === o.id)!.conceptIds.length > 1)?.id)
    if (!exam) continue
    for (const o of order.slice(0, order.findIndex((x) => x.id === exam.id))) {
      progress.saveSessionResult({ packId: meta.id, sessionId: o.id, kind: 'quiz', score: 1, maxScore: 1, completedAt: new Date().toISOString() }, [])
    }
    const unread = meta.concepts.filter((c) => exam.conceptIds.includes(c))
    for (const [i, c] of unread.entries()) {
      const el = root()
      await renderConcept(el, meta.id, c)
      assert.equal(el.querySelector('.ls-next'), null, 'no way on before it is learned')
      el.querySelector('.learn-step')!.querySelector('button')!.click()
      const want = i + 1 < unread.length ? `#/pack/${meta.id}/concept/${unread[i + 1]}` : `#/pack/${meta.id}/session/${exam.id}`
      assert.equal(el.querySelector('.ls-next')!.getAttribute('href'), want)
    }
    return
  }
  assert.fail('fixture: no such stop in any hall')
})

test('the concept page says learned after a walkthrough', async () => {
  storage.clear()
  progress.saveSessionResult({ packId: MATH, sessionId: 'relations-explainer', kind: 'explainer', score: 0, maxScore: 0, completedAt: new Date().toISOString() }, ['relations-functions'])
  const el = root()
  await renderConcept(el, MATH, 'relations-functions')
  assert.match(el.querySelector('.learn-step')!.textContent, /Learned ✓/)
  assert.doesNotMatch(el.textContent, /Mark as learned/)
})

test('with nothing due the review has no cards, and leads on to learning', async () => {
  storage.clear()
  // One concept only exercised: the kind of thing the old queue would have asked.
  progress.saveSessionResult({ packId: MATH, sessionId: 'triad-classify', kind: 'classify', score: 1, maxScore: 9, completedAt: new Date().toISOString() }, ['relations-functions'])
  const el = root()
  await renderReview(el)
  assert.equal(el.querySelector('h1')!.textContent, 'All caught up')
  assert.equal(el.querySelector('.review-progress'), null)
  const { step } = await learnOffer(halls)
  const go = el.querySelector('.page-header')!.querySelector('.primary')!
  assert.equal(go.getAttribute('href'), href(step!.route))
  assert.match(go.textContent, /^Learn something new in Class XII Maths/)
})

test('five pages, one answer to "is it due"', async () => {
  const base = { packId: MATH, ease: 2.5, intervalDays: 1, reps: 1, lapses: 0, lastReviewedAt: '2026-12-01T00:00:00.000Z', mastery: 0.4, reviewCount: 1 }
  const state = {
    'relations-functions': addDays(today(), -2),
    matrices: today(),
    determinants: addDays(today(), 3),
    'inverse-trigonometry': undefined, // an exercise only
  }
  const ids = Object.keys(state)
  const meta = metas.find((m) => m.id === MATH)!
  for (const id of ids) assert.ok(meta.concepts.includes(id), `fixture: ${id}`)
  seed({
    attempts: [{ id: 'a', packId: MATH, conceptIds: ['matrices'], source: 'session', ref: 'x', normalized: 1, grade: 5, at: '2026-12-01T00:00:00.000Z' }],
    concepts: Object.fromEntries(Object.entries(state).map(([id, due]) => [`${MATH}::${id}`, { ...base, conceptId: id, due }])),
  })
  const want = buildToday(progress.loadProgress().concepts, meta.concepts.map((conceptId) => ({ packId: MATH, conceptId }))).map((q) => q.ref.conceptId).sort()
  assert.deepEqual(want, ['matrices', 'relations-functions'])
  const saysDue = (texts: [string, string][]): string[] => texts.filter(([, t]) => /\bdue (now|for review)\b/i.test(t)).map(([id]) => id).sort()

  const front = root()
  await renderToday(front)
  assert.equal(front.querySelector('h1')!.textContent, '2 concepts are due')

  const hall = root()
  await renderPack(hall, MATH)
  const link = (el: Node, id: string, cls: string) => el.querySelectorAll(cls).find((a) => a.getAttribute('href') === `#/pack/${MATH}/concept/${id}`)!.textContent
  assert.deepEqual(saysDue(ids.map((id) => [id, link(hall, id, '.station-concept')])), want, 'hall')

  const report = root()
  await renderReport(report)
  assert.deepEqual(saysDue(ids.map((id) => [id, link(report, id, '.report-lamp')])), want, 'report')

  const pages: [string, string][] = []
  for (const id of ids) {
    const el = root()
    await renderConcept(el, MATH, id)
    pages.push([id, el.querySelector('.learn-path')!.querySelectorAll('span').map((s) => s.textContent).join(' ')])
  }
  assert.deepEqual(saysDue(pages), want, 'concept page')

  const floor = root()
  await renderFloors(floor, { name: 'map', floorId: 'numbers' })
  const lamps = floor.querySelectorAll('li').filter((li) => li.querySelector('a')?.getAttribute('href')?.startsWith(`#/pack/${MATH}/concept/`))
  assert.deepEqual(saysDue(lamps.map((li) => [li.querySelector('a')!.getAttribute('href')!.split('/').pop()!, li.textContent])), want, 'floor')
  for (const el of [front, hall, report, floor]) assert.doesNotMatch(el.textContent, /undefined/)
  for (const [id, t] of pages) assert.doesNotMatch(t, /undefined/, id)
})

test('walkthroughs kept by the first version of the app count as learned, due the day after', async () => {
  storage.clear()
  const at = '2026-07-01T10:00:00.000Z'
  storage.setItem('folio-progress-v1', JSON.stringify({ sessions: {
    [`${MATH}::continuity-explainer`]: { packId: MATH, sessionId: 'continuity-explainer', kind: 'explainer', score: 1, maxScore: 1, completedAt: at },
    [`${MATH}::triad-classify`]: { packId: MATH, sessionId: 'triad-classify', kind: 'classify', score: 9, maxScore: 9, completedAt: at },
    'gone::x': { packId: 'gone', sessionId: 'x', kind: 'explainer', score: 1, maxScore: 1, completedAt: at },
  } }))
  await settleOldWalkthroughs()
  const s = progress.loadProgress()
  assert.deepEqual(Object.keys(s.concepts), [`${MATH}::continuity-differentiability`], 'only what a walkthrough taught')
  const st = s.concepts[`${MATH}::continuity-differentiability`]
  assert.deepEqual([st.due, st.learnedAt], [addDays(today(), 1), at])
  assert.equal(s.walkthroughsSettled, true)
  // Its exercises, played the same day, leave that date where it is.
  for (let i = 0; i < 2; i++) progress.saveSessionResult({ packId: MATH, sessionId: 'q', kind: 'quiz', score: 5, maxScore: 5, completedAt: new Date().toISOString() }, ['continuity-differentiability'])
  assert.equal(progress.getConceptState(MATH, 'continuity-differentiability')!.due, addDays(today(), 1))

  // Once: a second run changes nothing, and neither does it move a date.
  storage.setItem('folio-progress-v2', JSON.stringify({ ...s, walkthroughsSettled: undefined, concepts: { [`${MATH}::continuity-differentiability`]: { ...st, due: '2026-08-01' } } }))
  await settleOldWalkthroughs()
  assert.equal(progress.getConceptState(MATH, 'continuity-differentiability')!.due, '2026-08-01')
})
