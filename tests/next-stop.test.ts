// The end of a session points onward along the hall's route. It used to offer
// only the way back, so every stop cost a detour through the hall page.
//
// The session pages are real and played through; the next stop is compared
// with what the hall page itself offers, since they must never disagree.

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

const { renderSession } = await import('../src/pages/session.ts')
const { renderPack } = await import('../src/pages/pack.ts')
const { loadHallRoute } = await import('../src/hall-route.ts')
const content = await import('../src/content.ts')
const { freshState } = await import('../src/srs.ts')

type Node = {
  textContent: string
  click: () => void
  getAttribute: (a: string) => string | null
  querySelector: (s: string) => Node | null
  querySelectorAll: (s: string) => Node[]
}
const root = (): HTMLElement & Node => document.createElement('div') as unknown as HTMLElement & Node
const storage = globalThis.localStorage as unknown as Storage
const HALL = 'math-xii-2026'
const PATH = `packs/${HALL}`
const meta = await content.loadPackMeta(PATH)

/** The stops of the hall in route order, asked of the route itself with nothing played. */
storage.clear()
const { sessions, route } = await loadHallRoute(PATH, meta)
const ORDER = [...route.stations.flatMap((s) => s.stops), ...route.finale].map((s) => s.id)
const WALKTHROUGHS = ORDER.filter((id) => sessions.find((s) => s.id === id)!.kind === 'explainer')

function played(ids: string[]): void {
  storage.setItem('folio-progress-v2', JSON.stringify({
    version: 2, attempts: [], daily: {},
    // All of it learned: this file is about the order of the stops. learn.test.ts has the unread ones.
    concepts: Object.fromEntries(meta.concepts.map((c) => [`${HALL}::${c}`, { ...freshState(HALL, c), due: '2099-01-01' }])),
    sessions: Object.fromEntries(ids.map((id) => [`${HALL}::${id}`, {
      packId: HALL, sessionId: id, kind: 'quiz', score: 3, maxScore: 4, completedAt: '2026-12-01T00:00:00.000Z',
    }])),
  }))
}

/** Click a walkthrough to its end and return the note about where to go. */
async function finish(id: string): Promise<Node> {
  const el = root()
  await renderSession(el, HALL, id)
  for (let i = 0; i < 40 && !el.querySelector('.saved-note'); i++) el.querySelectorAll('.primary').at(-1)!.click()
  await loadHallRoute(PATH, meta).catch(() => {}) // the same memoised requests the page waits on
  await new Promise((r) => setTimeout(r, 20))
  return el.querySelector('.saved-note')!
}

/** What the hall page offers now, or null. */
async function hallOffers(): Promise<string | null> {
  const el = root()
  await renderPack(el, HALL)
  return el.querySelector('.route-next')?.getAttribute('href') ?? null
}

test('after a middle stop: the next one on the route first, the hall second', async () => {
  const id = WALKTHROUGHS.find((x) => ORDER.indexOf(x) > 0 && ORDER.indexOf(x) < ORDER.length - 1)!
  const at = ORDER.indexOf(id)
  played(ORDER.slice(0, at))
  const note = await finish(id)
  const [next, back] = note.querySelectorAll('a')
  const want = sessions.find((s) => s.id === ORDER[at + 1])!
  assert.equal(next.textContent, `Next: ${want.title}`)
  assert.equal(next.getAttribute('href'), `#/pack/${HALL}/session/${want.id}`)
  assert.match(next.getAttribute('class')!, /\bprimary\b/)
  assert.equal(back.textContent, 'Back to the hall →')
  assert.doesNotMatch(back.getAttribute('class') ?? '', /\bprimary\b/)
  assert.equal(await hallOffers(), next.getAttribute('href'), 'the hall page says the same')
})

test('after the last stop there is only the hall', async () => {
  const id = WALKTHROUGHS[0]
  played(ORDER.filter((x) => x !== id))
  const note = await finish(id)
  assert.deepEqual(note.querySelectorAll('a').map((a) => a.textContent), ['Back to the hall →'])
  assert.equal(await hallOffers(), null)
})

test('opened directly by URL, further along: the next stop is the first one not played', async () => {
  storage.clear()
  const id = WALKTHROUGHS[WALKTHROUGHS.length - 1]
  assert.ok(ORDER.indexOf(id) > 1)
  const note = await finish(id)
  assert.equal(note.querySelector('.saved-next')!.getAttribute('href'), `#/pack/${HALL}/session/${ORDER[0]}`)
  assert.equal(await hallOffers(), `#/pack/${HALL}/session/${ORDER[0]}`)
})

test('a session is never its own next stop, even where nothing can be stored', async () => {
  storage.clear()
  const first = ORDER[0]
  assert.ok(WALKTHROUGHS.includes(first), 'fixture: the hall begins with a walkthrough')
  const setItem = storage.setItem
  storage.setItem = () => { throw new Error('QuotaExceededError') }
  try {
    const note = await finish(first)
    assert.equal(note.querySelector('.saved-next')!.getAttribute('href'), `#/pack/${HALL}/session/${ORDER[1]}`)
  } finally {
    storage.setItem = setItem
  }
})

test('where the rest of the hall cannot be read, the way back is still there', async () => {
  storage.clear()
  const other = 'equity-wi-2026-07'
  const m = await content.loadPackMeta(`packs/${other}`)
  const id = 'anatomy-explainer'
  refuse = new RegExp(`${other}/sessions/(?!.*anatomy)`)
  const el = root()
  await renderSession(el, other, id)
  for (let i = 0; i < 40 && !el.querySelector('.saved-note'); i++) el.querySelectorAll('.primary').at(-1)!.click()
  await loadHallRoute(`packs/${other}`, m).then(() => assert.fail('the fixture must refuse'), () => {})
  await new Promise((r) => setTimeout(r, 20))
  refuse = null
  assert.deepEqual(el.querySelector('.saved-note')!.querySelectorAll('a').map((a) => a.textContent), ['Back to the hall →'])
})
