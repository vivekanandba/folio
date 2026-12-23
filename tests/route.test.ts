// A hall is a route (specs/016 behaviour 6): concepts are stations, sessions
// are stops, and the next unplayed stop is marked.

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

const { buildRoute } = await import('../src/route.ts')
const { renderPack } = await import('../src/pages/pack.ts')

type Node = {
  textContent: string
  hasAttribute(k: string): boolean
  getAttribute(k: string): string | null
  querySelector(s: string): Node | null
  querySelectorAll(s: string): Node[]
}
const root = () => document.createElement('div') as unknown as HTMLElement & Node
const storage = () => (globalThis as unknown as { localStorage: Storage }).localStorage

const s = (id: string, conceptIds: string[]) => ({ id, kind: 'quiz', title: id.toUpperCase(), conceptIds })
const none = () => false

/* ------------------------------------------------------------- the rule --- */

test('one concept: a stop at that concept\'s station, in the hall\'s session order', () => {
  const r = buildRoute(['a', 'b'], [s('b1', ['b']), s('a1', ['a']), s('a2', ['a'])], none)
  assert.deepEqual(r.stations.map((st) => [st.conceptId, st.stops.map((x) => x.id)]), [['a', ['a1', 'a2']], ['b', ['b1']]])
  assert.deepEqual(r.finale, [])
})

test('two concepts: waits at the later concept\'s station, and names the other', () => {
  const r = buildRoute(['a', 'b', 'c'], [s('ac', ['c', 'a']), s('ab', ['a', 'b'])], none)
  assert.deepEqual(r.stations[2].stops.map((x) => [x.id, x.also]), [['ac', ['a']]], 'c is met after a, whatever order the session lists them in')
  assert.deepEqual(r.stations[1].stops.map((x) => [x.id, x.also]), [['ab', ['a']]])
  assert.deepEqual(r.stations[0].stops, [])
})

test('three or more concepts: a finale stop', () => {
  const r = buildRoute(['a', 'b', 'c'], [s('abc', ['a', 'b', 'c']), s('a1', ['a'])], none)
  assert.deepEqual(r.finale.map((x) => x.id), ['abc'])
  assert.ok(r.stations.every((st) => st.stops.every((x) => x.id !== 'abc')))
})

test('a concept named twice counts once', () => {
  const r = buildRoute(['a', 'b'], [s('aa', ['a', 'a']), s('aab', ['a', 'a', 'b'])], none)
  assert.deepEqual(r.stations[0].stops.map((x) => [x.id, x.also]), [['aa', []]], 'not "With A" inside station A')
  assert.deepEqual(r.stations[1].stops.map((x) => [x.id, x.also]), [['aab', ['a']]], 'two concepts, not a finale')
  assert.deepEqual(r.finale, [])
})

test('a session naming no concept this hall has is a finale stop, not lost', () => {
  const r = buildRoute(['a'], [s('stray', ['zzz']), s('bare', [])], none)
  assert.deepEqual(r.finale.map((x) => x.id), ['stray', 'bare'])
})

test('the next stop is the first unplayed in ROUTE order, not file order', () => {
  // File order puts b1 first; the route meets a first.
  const played = new Set(['a1'])
  const r = buildRoute(['a', 'b'], [s('b1', ['b']), s('a1', ['a']), s('a2', ['a'])], (id) => played.has(id))
  assert.equal(r.next, 'a2')
  assert.deepEqual(r.stations[0].stops.map((x) => x.played), [true, false])
})

test('the finale comes after every station', () => {
  const r = buildRoute(['a'], [s('ab', ['a', 'x', 'y']), s('a1', ['a'])], (id) => id === 'a1')
  assert.equal(r.next, 'ab')
})

test('all played: no next stop', () => {
  const r = buildRoute(['a'], [s('a1', ['a'])], () => true)
  assert.equal(r.next, null)
})

test('every session of every hall appears on its route exactly once', () => {
  const catalog = JSON.parse(readFileSync(join(PUBLIC, 'content/catalog.json'), 'utf8'))
  for (const ref of catalog.packs) {
    const dir = join(PUBLIC, 'content', ref.path)
    const meta = JSON.parse(readFileSync(join(dir, 'folio.json'), 'utf8'))
    const sessions = meta.sessions.map((f: string) => JSON.parse(readFileSync(join(dir, 'sessions', f), 'utf8')))
    const r = buildRoute(meta.concepts, sessions, none)
    const placed = [...r.stations.flatMap((st) => st.stops), ...r.finale].map((x) => x.id).sort()
    const ids = sessions.map((x: { id: string }) => x.id)
    // Unique first: a sorted comparison alone passes when two sessions share an id.
    assert.equal(new Set(ids).size, ids.length, `${meta.id}: session ids are unique`)
    assert.deepEqual(placed, [...ids].sort(), `${meta.id}`)
    assert.equal(r.stations.length, meta.concepts.length, `${meta.id}: one station per concept`)
  }
})

/* --------------------------------------------------------- the hall page --- */

test('the hall page draws the route: one station per concept, the first stop next and its station open', async () => {
  storage().clear()
  const el = root()
  await renderPack(el, 'math-xii-2026')
  const all = el.querySelectorAll('.station')
  const stations = all.filter((st) => !/\broute-finale\b/.test(st.getAttribute('class') ?? ''))
  assert.equal(stations.length, 5, 'one station per concept')
  assert.equal(all.length, 6, 'plus the finale')
  const open = all.filter((st) => st.hasAttribute('open'))
  assert.equal(open.length, 1, 'only the station holding the next stop is open')
  assert.equal(open[0], stations[0])
  const next = el.querySelectorAll('.route-stop').filter((a) => a.getAttribute('aria-current') === 'step')
  assert.equal(next.length, 1, 'exactly one next stop')
  assert.match(next[0].getAttribute('href') ?? '', /^#\/pack\/math-xii-2026\/session\//)
  assert.match(stations[0].textContent, /0 of 4/)
  const conceptLink = stations[0].querySelector('.station-concept')
  assert.equal(conceptLink?.getAttribute('href'), '#/pack/math-xii-2026/concept/relations-functions')
  assert.ok(el.querySelector('.route-finale'), 'this hall has a capstone, so it has a finale')
})

test('after playing the first stop, the next one is marked, and the header says so', async () => {
  storage().clear()
  const first = await (async () => {
    const el = root()
    await renderPack(el, 'math-xii-2026')
    return el.querySelectorAll('.route-stop').find((a) => a.getAttribute('aria-current') === 'step')!.getAttribute('href')!
  })()
  const firstId = first.split('/').pop()!
  storage().setItem('folio-progress-v2', JSON.stringify({
    version: 2, attempts: [], daily: {},
    concepts: { 'math-xii-2026::relations-functions': { packId: 'math-xii-2026', conceptId: 'relations-functions', mastery: 0.3, reviewCount: 1, due: '2099-01-01' } },
    sessions: { [`math-xii-2026::${firstId}`]: { packId: 'math-xii-2026', sessionId: firstId, score: 1, maxScore: 1, completedAt: new Date().toISOString() } },
  }))
  const el = root()
  await renderPack(el, 'math-xii-2026')
  const next = el.querySelectorAll('.route-stop').find((a) => a.getAttribute('aria-current') === 'step')!
  assert.notEqual(next.getAttribute('href'), first)
  assert.match(el.querySelector('.station')!.textContent, /1 of 4/)
  assert.match(el.querySelector('.route-next')?.textContent ?? '', /^Next:/)
  storage().clear()
})

test('a hall played to the end has no next stop and every station closed', async () => {
  const dir = join(PUBLIC, 'content/packs/equity-wi-2026-07')
  const meta = JSON.parse(readFileSync(join(dir, 'folio.json'), 'utf8'))
  const concepts = Object.fromEntries((meta.concepts as string[]).map((c) => [`equity-wi-2026-07::${c}`, { packId: 'equity-wi-2026-07', conceptId: c, mastery: 0.3, reviewCount: 1, due: '2099-01-01' }]))
  const sessions: Record<string, unknown> = {}
  for (const f of meta.sessions as string[]) {
    const id = f.replace(/\.json$/, '').replace(/^\d+-/, '')
    sessions[`equity-wi-2026-07::${id}`] = { packId: 'equity-wi-2026-07', sessionId: id, score: 1, maxScore: 1, completedAt: new Date().toISOString() }
  }
  storage().setItem('folio-progress-v2', JSON.stringify({ version: 2, concepts, attempts: [], daily: {}, sessions }))
  const el = root()
  await renderPack(el, 'equity-wi-2026-07')
  assert.equal(el.querySelectorAll('.route-stop').filter((a) => a.getAttribute('aria-current') === 'step').length, 0)
  assert.equal(el.querySelectorAll('.station').filter((st) => st.hasAttribute('open')).length, 0)
  assert.equal(el.querySelector('.route-next'), null)
  storage().clear()
})

test('the hall\'s sources stay on the page, one tap away after the route', async () => {
  storage().clear()
  const el = root()
  await renderPack(el, 'math-xii-2026')
  const src = el.querySelector('.hall-source')
  assert.ok(src, 'the sources are still there')
  assert.match(src.textContent, /Sources/)
  assert.match(src.textContent, /Class XII/, 'and they say where the material comes from')
})

test('a concept with no stops of its own is shown as a place to read, not an empty fold', async () => {
  // finance-mfi-2026-07: both sessions of its first concept also tie the
  // second, so they wait at station 2 and station 1 has no stops.
  storage().clear()
  const el = root()
  await renderPack(el, 'finance-mfi-2026-07')
  const first = el.querySelector('.station')!
  assert.match(first.getAttribute('class') ?? '', /\bstation-read\b/)
  assert.doesNotMatch(first.textContent, /0 of 0/)
  const link = first.querySelector('.station-concept')
  assert.equal(link?.getAttribute('href'), '#/pack/finance-mfi-2026-07/concept/flexi-cap-vs-multi-cap')
  assert.notEqual((first as unknown as { tagName: string }).tagName.toLowerCase(), 'details', 'nothing to unfold, so not a fold')
})

test('a stop that ties two concepts says which other one, on the page', async () => {
  storage().clear()
  const el = root()
  await renderPack(el, 'math-xii-2026')
  const also = el.querySelectorAll('.stop-also')
  assert.ok(also.length >= 1, 'this hall has a two-concept session')
  assert.match(also[0].textContent, /^With \S/)
})

test('a hall played to the end, finale included, has nothing open and no next stop', async () => {
  const dir = join(PUBLIC, 'content/packs/math-xii-2026')
  const meta = JSON.parse(readFileSync(join(dir, 'folio.json'), 'utf8'))
  const concepts = Object.fromEntries((meta.concepts as string[]).map((c) => [`math-xii-2026::${c}`, { packId: 'math-xii-2026', conceptId: c, mastery: 0.3, reviewCount: 1, due: '2099-01-01' }]))
  const sessions: Record<string, unknown> = {}
  for (const f of meta.sessions as string[]) {
    const id = f.replace(/\.json$/, '').replace(/^\d+-/, '')
    sessions[`math-xii-2026::${id}`] = { packId: 'math-xii-2026', sessionId: id, score: 1, maxScore: 1, completedAt: new Date().toISOString() }
  }
  storage().setItem('folio-progress-v2', JSON.stringify({ version: 2, concepts, attempts: [], daily: {}, sessions }))
  const el = root()
  await renderPack(el, 'math-xii-2026')
  assert.ok(el.querySelector('.route-finale'), 'precondition: this hall has a finale')
  assert.equal(el.querySelectorAll('.station').filter((st) => st.hasAttribute('open')).length, 0)
  assert.equal(el.querySelectorAll('.route-stop').filter((a) => a.getAttribute('aria-current') === 'step').length, 0)
  storage().clear()
})

test('the route has a heading, so heading navigation reaches it', async () => {
  storage().clear()
  const el = root()
  await renderPack(el, 'math-xii-2026')
  const h = el.querySelector('.hall-route')!.querySelector('h2')
  assert.equal(h?.textContent, 'The route')
})
