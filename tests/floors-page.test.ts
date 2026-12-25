// The Floors page (specs/048 sections 4 and 7): one floor in two views, the
// building, the stairs and the lift. What needs layout or real focus is in the
// browser suite.

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, test } from 'node:test'
import { installDomStub } from './support/dom-stub.ts'
import { installModuleHooks } from './support/module-hooks.mjs'
import type { Route } from '../src/router.ts'

installModuleHooks()
const { document } = installDomStub()
const PUBLIC = new URL('../public/', import.meta.url).pathname
globalThis.fetch = (async (input: string | URL) => {
  const body = readFileSync(join(PUBLIC, String(input).replace(/^\//, '')), 'utf8')
  return { ok: true, status: 200, json: async () => JSON.parse(body), text: async () => body } as Response
}) as typeof fetch

const { floorBeside, floorRoute, floorsOf, lastLookedAt, openFloor } = await import('../src/floors.ts')
const { loadCatalog, loadPackMeta } = await import('../src/content.ts')
const { renderFloors } = await import('../src/pages/floors.ts')
const { renderToday } = await import('../src/pages/today.ts')
const { buildIndex, query } = await import('../src/search.ts')
const { href } = await import('../src/router.ts')
const { addDays, today } = await import('../src/srs.ts')

type Node = {
  textContent: string
  open?: boolean
  click(): void
  children: Node[]
  getAttribute(k: string): string | null
  querySelector(s: string): Node | null
  querySelectorAll(s: string): Node[]
}
const catalog = await loadCatalog()
const floors = floorsOf(catalog)
const draw = async (route: { name: 'halls' | 'map'; floorId?: string }): Promise<Node> => {
  const root = document.createElement('div') as unknown as HTMLElement & Node
  await renderFloors(root, route as Extract<Route, { name: 'halls' | 'map' }>)
  return root
}
const heading = (p: Node): string => p.querySelector('h1')!.textContent
const links = (p: Node, cls: string): (string | null)[] => p.querySelectorAll(cls).map((a) => a.getAttribute('href'))
const rows = (p: Node): string[] => p.querySelector('.lift')!.querySelectorAll('a').map((a) => a.textContent)

const seed = (store: object): void =>
  localStorage.setItem('folio-progress-v2', JSON.stringify({ version: 2, sessions: {}, concepts: {}, attempts: [], daily: {}, ...store }))
const due = (key: string): [string, unknown] => {
  const [packId, conceptId] = key.split('::')
  const at = addDays(today(), -2)
  return [key, { packId, conceptId, ease: 2.3, intervalDays: 3, reps: 2, lapses: 0, due: at, lastReviewedAt: at, mastery: 0.5, reviewCount: 2 }]
}
beforeEach(() => localStorage.clear())

test('which floor an address opens: the one it names, else where the learner stopped, else the first', () => {
  assert.equal(openFloor(floors, 'agents', 'ai-rag-2026')!.id, 'agents')
  assert.equal(openFloor(floors, undefined, 'ai-rag-2026')!.id, 'knowledge')
  assert.equal(openFloor(floors, 'attic', 'ai-rag-2026')!.id, 'knowledge', 'a floor nobody knows is no floor named')
  assert.equal(openFloor(floors)!.id, 'money')
  assert.equal(openFloor(floors, undefined, 'a-hall-since-removed')!.id, 'money')
  assert.equal(openFloor([], 'agents', 'ai-rag-2026'), undefined, 'no floors, no floor')
})

test('stairs: one up, one down, and none past the ends', () => {
  const at = (id: string) => floors.find((f) => f.id === id)!
  assert.equal(floorBeside(floors, at('agents'), 1)!.id, 'world')
  assert.equal(floorBeside(floors, at('agents'), -1)!.id, 'knowledge')
  assert.equal(floorBeside(floors, floors[0], -1), undefined)
  assert.equal(floorBeside(floors, floors.at(-1)!, 1), undefined)
  assert.equal(href(floorRoute(at('agents'))), '#/halls/agents')
  assert.equal(href(floorRoute(at('agents'), 'map')), '#/floor/agents')
})

test('every floor shows its own halls, in reading order, in both views', async () => {
  for (const f of floors) {
    const tiles = await draw({ name: 'halls', floorId: f.id })
    assert.equal(heading(tiles), f.name)
    assert.deepEqual(links(tiles, '.pack-card'), f.halls.map((h) => `#/pack/${h}`))
    assert.equal(lastLookedAt()!.id, f.id)
    const map = await draw({ name: 'map', floorId: f.id })
    assert.equal(heading(map), f.name)
    const drawn = map.querySelector('.floor-mirror')!.querySelectorAll('a').map((a) => a.getAttribute('href')!.split('/')[2])
    assert.deepEqual([...new Set(drawn)], f.halls)
    assert.equal(map.querySelectorAll('.pack-card').length, 0)
  }
})

test('hall numbers are the catalog\'s, on whatever floor the hall stands', async () => {
  const page = await draw({ name: 'halls', floorId: 'agents' })
  assert.deepEqual(page.querySelectorAll('.hall-no').map((n) => n.textContent), ['Hall 23', 'Hall 08', 'Hall 07', 'Hall 21', 'Hall 28', 'Hall 29'])
})

test('the building: every floor, the top one first, with what is due and where the learner stopped', async () => {
  seed({ lastPackId: 'ai-tool-use-2026', concepts: Object.fromEntries([due('ai-tool-use-2026::calling-functions'), due('ai-mcp-2026::mcp-servers'), due('ai-rag-2026::rag-triad'), due('ai-rag-2026::a-concept-since-removed'), due('gone::x')]) })
  const page = await draw({ name: 'map', floorId: 'knowledge' })
  assert.deepEqual(rows(page), [
    'Floor 8 Making software 6 halls', 'Floor 7 Out in the world 5 halls', 'Floor 6 Building agents 6 halls · you stopped here 2 due',
    'Floor 5 What the model knows 3 halls 1 due', 'Floor 4 Inside the model 6 halls', 'Floor 3 Systems 4 halls',
    'Floor 2 Numbers and chance 3 halls', 'Floor 1 Money 5 halls',
  ])
  const current = page.querySelector('.lift')!.querySelectorAll('a').filter((a) => a.getAttribute('aria-current') === 'page')
  assert.deepEqual(current.map((a) => a.getAttribute('href')), ['#/floor/knowledge'], 'one floor is current, and the view is kept')
  assert.equal(page.querySelector('.lift-btn')!.textContent, 'Floor 5 What the model knows 2 due on other floors')
  const lit = page.querySelector('.lift')!.querySelectorAll('.lit').length
  assert.equal(lit, 1 + 3, 'a window per hall begun, and one in the key')
})

test('what is due on the floors adds up to Today\'s heading, past what one review holds', async () => {
  const keys: string[] = []
  for (const p of catalog.packs) for (const c of (await loadPackMeta(p.path)).concepts) keys.push(`${p.id}::${c}`)
  seed({ concepts: Object.fromEntries(keys.filter((_, i) => i % 4 === 0).map(due)) })
  const front = document.createElement('div') as unknown as HTMLElement & Node
  await renderToday(front)
  const total = Number(/^\d+/.exec(heading(front))![0])
  assert.ok(total > 20, String(total))
  const page = await draw({ name: 'halls', floorId: 'agents' })
  const sum = rows(page).reduce((n, r) => n + Number(/(\d+) due$/.exec(r)?.[1] ?? 0), 0)
  assert.equal(sum, total)
  const here = page.querySelector('.hall-grid')!.querySelectorAll('.due-pill').reduce((n, p) => n + Number.parseInt(p.textContent, 10), 0)
  assert.equal(`${here} due`, /\d+ due$/.exec(page.querySelector('.view-row')!.textContent)![0], 'and the tiles to their floor')
})

test('the phone\'s bar: stairs to the floors beside, in the same view; the lift opens the building', async () => {
  const page = await draw({ name: 'map', floorId: 'agents' })
  const stairs = page.querySelector('.floorbar')!.querySelectorAll('a')
  assert.deepEqual(stairs.map((a) => [a.getAttribute('aria-label'), a.getAttribute('href')]), [
    ['Down to floor 5, What the model knows', '#/floor/knowledge'], ['Up to floor 7, Out in the world', '#/floor/world'],
  ])
  const panel = page.querySelector('dialog')!
  page.querySelector('.lift-btn')!.click()
  assert.equal(panel.open, true)
  assert.equal(panel.querySelectorAll('.storey').length, floors.length)
  assert.equal((document.activeElement as unknown as Node).getAttribute('href'), '#/floor/agents', 'on the floor shown')
  panel.querySelectorAll('.storey')[0].click()
  assert.equal(panel.open, false, 'choosing closes it')
  page.querySelector('.lift-btn')!.click()
  assert.equal(panel.querySelectorAll('.storey').length, floors.length, 'the building is built once')
  assert.deepEqual((await draw({ name: 'halls', floorId: 'money' })).querySelector('.floorbar')!.querySelectorAll('a').map((a) => a.getAttribute('data-keep')), [null, 'up'], 'no way down, and no link')
  assert.deepEqual((await draw({ name: 'halls', floorId: 'craft' })).querySelector('.floorbar')!.querySelectorAll('a').map((a) => a.getAttribute('data-keep')), ['down', null])
})

test('an address without a floor opens the learner\'s own; the links on the page name it', async () => {
  seed({ lastPackId: 'sysarch-cases-2026' })
  const page = await draw({ name: 'halls' })
  assert.equal(heading(page), 'Systems')
  assert.deepEqual(links(page.querySelector('.views')!, 'a'), ['#/halls/systems', '#/floor/systems'])
  assert.equal(heading(await draw({ name: 'halls', floorId: 'attic' })), 'Systems')
})

test('a floor is found by its name and by its number', async () => {
  const index = await buildIndex()
  assert.equal(index.filter((d) => d.type === 'floor').length, floors.length)
  for (const f of floors) {
    assert.equal(query(index, f.name)[0].href, `#/halls/${f.id}`)
    assert.equal(query(index, `floor ${f.no}`)[0].href, `#/halls/${f.id}`)
  }
})

test('from floor to floor the bar stays where it is, and only what it says changes', async () => {
  const root = document.createElement('div') as unknown as HTMLElement & Node
  location.hash = '#/halls/agents'
  await renderFloors(root, { name: 'halls', floorId: 'agents' })
  const [bar, page] = [root.querySelector('.floorbar'), root.querySelector('.storey-page')]
  const [, up] = root.querySelector('.floorbar')!.querySelectorAll('a')
  root.querySelector('.lift-btn')!.click()
  location.hash = '#/floor/world'
  await renderFloors(root, { name: 'map', floorId: 'world' })
  assert.equal(root.querySelector('.floorbar'), bar, 'a finger on it still rests on the same element')
  assert.equal(root.querySelectorAll('.floorbar').length + root.querySelectorAll('.storey-page').length + root.querySelectorAll('dialog').length, 3)
  assert.notEqual(root.querySelector('.storey-page'), page)
  assert.equal(up.getAttribute('href'), '#/floor/craft')
  assert.equal(root.querySelector('dialog')!.open, false, 'the lift that was left open is closed')
  root.querySelector('.lift-btn')!.click()
  const current = root.querySelector('dialog')!.querySelectorAll('.storey').filter((a) => a.getAttribute('aria-current'))
  assert.deepEqual(current.map((a) => a.getAttribute('href')), ['#/floor/world'], 'and shows the floor of now')
})

test('the lift called on the way to a floor stays open, and shows that floor when it is ready', async () => {
  const root = document.createElement('div') as unknown as HTMLElement & Node
  location.hash = '#/halls/agents'
  await renderFloors(root, { name: 'halls', floorId: 'agents' })
  location.hash = '#/halls/world' // up was tapped
  root.querySelector('.lift-btn')!.click()
  await renderFloors(root, { name: 'halls', floorId: 'world' })
  const panel = root.querySelector('dialog')!
  assert.equal(panel.open, true)
  const current = panel.querySelectorAll('.storey').find((a) => a.getAttribute('aria-current'))!
  assert.equal(current.getAttribute('href'), '#/halls/world')
  assert.equal(document.activeElement, current)
})

test('a tap on the stairs before the next floor is ready counts from there', async () => {
  const page = await draw({ name: 'halls', floorId: 'agents' })
  const [down, up] = page.querySelector('.floorbar')!.querySelectorAll('a') as unknown as { dispatchEvent(e: object): void }[]
  const tap = (stair: typeof up, over: object = {}): boolean => {
    let stopped = false
    stair.dispatchEvent({ type: 'click', preventDefault: () => { stopped = true }, ...over })
    return stopped
  }
  location.hash = '#/halls/agents'
  assert.equal(tap(up), false, 'on the floor shown it is a plain link')
  location.hash = '#/halls/world'
  assert.equal(tap(up), true)
  assert.equal(location.hash, '#/halls/craft', 'two floors up, though Building agents is still shown')
  assert.equal(tap(up), true)
  assert.equal(location.hash, '#/halls/craft', 'there is no floor above')
  assert.equal(tap(down), true)
  assert.equal(location.hash, '#/halls/world')
  assert.equal(tap(up, { ctrlKey: true }), false, 'a new tab is the browser\'s to open')
  location.hash = '#/report'
  assert.equal(tap(up), false)
})

test('a view and a floor asked for one after the other both count, before anything is drawn', async () => {
  const page = await draw({ name: 'halls', floorId: 'agents' })
  type Link = { dispatchEvent(e: object): void }
  const tap = (link: unknown): void => {
    let stopped = false
    ;(link as Link).dispatchEvent({ type: 'click', preventDefault: () => { stopped = true } })
    // As the browser does with a link nobody stopped.
    if (!stopped) location.hash = (link as Node).getAttribute('href')!
  }
  const up = page.querySelector('.floorbar')!.querySelectorAll('a')[1]
  const [, map] = page.querySelector('.views')!.querySelectorAll('a')
  const money = page.querySelector('.lift')!.querySelectorAll('a').at(-1)
  for (const [taps, to] of [[[map, up], '#/floor/world'], [[up, map], '#/floor/world'], [[map, money], '#/floor/money'], [[up, up, map], '#/floor/craft']] as [unknown[], string][]) {
    location.hash = '#/halls/agents'
    for (const link of taps) tap(link)
    assert.equal(location.hash, to)
  }
})
