// The floor at a glance (specs/016 behaviour 8): names come with zoom, and
// colour ties a hall's number on the canvas to its name in the chips.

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

const floor = await import('../src/pages/map.ts')
const { renderFloors } = await import('../src/pages/floors.ts')
const { floorsOf } = await import('../src/floors.ts')
const halls = await import('../src/halls.ts')
const content = await import('../src/content.ts')
const titles = await import('../src/titles.ts')

type Node = { textContent: string; getAttribute(k: string): string | null; querySelectorAll(s: string): Node[] }

test('zoomed out: halls by number only, and no concept names', () => {
  // Below the threshold is "zoomed out": a packed museum's fit-all (~0.17 on
  // a phone, ~0.3 on a desktop), and 0.43, which the old 0.4 threshold named.
  for (const scale of [0.3, 0.43, 0.74]) {
    assert.deepEqual(floor.labelPolicy(scale), { hallTitle: false, conceptNames: false }, `at ${scale}`)
  }
})

test('a lamp is named by the first half of its note\'s title', () => {
  assert.equal(floor.lampName('Quantization — fewer bits, same answers'), 'Quantization')
  assert.equal(floor.lampName('Function calling: the model asks, your code acts'), 'Function calling')
  assert.equal(floor.lampName('Who reviews what, and when?'), 'Who reviews what, and when?')
  assert.equal(floor.lampName('Fine-tuning'), 'Fine-tuning')
})

test('zoomed in: hall titles and concept names', () => {
  for (const scale of [0.75, 1, 2.2, 3.5]) {
    assert.deepEqual(floor.labelPolicy(scale), { hallTitle: true, conceptNames: true }, `at ${scale}`)
  }
})

test('each hall chip wears its hall\'s colour and says its number and name', async () => {
  const el = document.createElement('div') as unknown as HTMLElement & Node
  await renderFloors(el, { name: 'map' })
  const chips = el.querySelectorAll('.floor-chip')
  const catalog = await content.loadCatalog()
  // "Whole floor" (no hall, so no colour), then a chip for each hall of floor 1.
  const { halls: here } = floorsOf(catalog)[0]
  assert.equal(chips.length, here.length + 1)
  assert.equal(chips[0].textContent, 'Whole floor')
  assert.doesNotMatch(chips[0].getAttribute('class') ?? '', /\bhall-/)
  for (const [k, id] of here.entries()) {
    const i = catalog.packs.findIndex((p) => p.id === id)
    const meta = await content.loadPackMeta(catalog.packs[i].path)
    const tone = halls.hallTone(halls.hallCategory(meta))
    assert.match(chips[k + 1].getAttribute('class') ?? '', new RegExp(`\\bhall-${tone}\\b`), meta.id)
    assert.ok(chips[k + 1].textContent.includes(String(i + 1).padStart(2, '0')), `${meta.id}: number`)
    assert.ok(chips[k + 1].textContent.includes(meta.title), `${meta.id}: name`)
  }
})

test('every hall colour token is a #rrggbb the floor can read, or the canvas falls back to brass', () => {
  // hallRgba() parses the token; a token moved to #abc, rgb() or color-mix()
  // would silently draw every hall brass, and the stub could never notice.
  const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8')
  const tokens = [...css.matchAll(/--hall-(finance|ai|software|math|other):\s*([^;]+);/g)]
  assert.ok(tokens.length >= 5, `found ${tokens.length} hall tokens`)
  for (const [, tone, value] of tokens) assert.match(value.trim(), /^#[0-9a-f]{6}$/i, `--hall-${tone}: ${value}`)
})

test('a floor still waiting for its fonts does not paint over the page the learner went to (review of PR #87)', async () => {
  const doc = document as unknown as { fonts?: unknown }
  // load() is called once per font (and again after ready): release them all.
  const resolvers: (() => void)[] = []
  const release = (): void => { for (const r of resolvers) r() }
  // Resolves when the render is parked on the fonts — no fixed sleep, so the
  // test does not depend on how fast the catalog loads (CON-VER-008).
  let parked: () => void = () => {}
  const isParked = new Promise<void>((resolve) => { parked = resolve })
  doc.fonts = {
    load: () => {
      parked()
      return new Promise<unknown[]>((resolve) => { resolvers.push(() => resolve([{}])) })
    },
    ready: Promise.resolve(),
  }
  try {
    const page = new AbortController()
    const el = document.createElement('div') as unknown as HTMLElement & Node
    const done = renderFloors(el, { name: 'map' }, page.signal)
    await isParked
    page.abort()
    const t0 = Date.now()
    release()
    await done
    assert.ok(Date.now() - t0 < 1000, 'the render waited out the timer instead of the fonts it was released by')
    assert.equal(el.querySelectorAll('.floor-canvas').length, 0, 'the floor painted after the learner left it')
  } finally {
    delete doc.fonts
  }
})

test('a floor whose catalog loads after the learner left does not paint either', async () => {
  const page = new AbortController()
  const el = document.createElement('div') as unknown as HTMLElement & Node
  const done = renderFloors(el, { name: 'map' }, page.signal)
  // Leave before the first await has returned.
  page.abort()
  await done
  assert.equal(el.querySelectorAll('.floor-canvas').length, 0, 'the floor painted after the learner left during the catalog load')
})

/* -------------------------------------------------- what the map shows --- */

const pressed = (el: Node): string[] =>
  el.querySelectorAll('.floor-chip').filter((c) => c.getAttribute('aria-pressed') === 'true').map((c) => c.textContent)
/** A map as wide as this. The stub has no layout, and 0 means a wide screen. */
async function mapAt(width: number, floorId: string): Promise<Node> {
  const proto = (globalThis as unknown as { HTMLElement: { prototype: object } }).HTMLElement.prototype
  Object.defineProperty(proto, 'clientWidth', { value: width, configurable: true })
  try {
    const el = document.createElement('div') as unknown as HTMLElement & Node
    // A map is laid out when it is on the page.
    document.body.append(el as never)
    await renderFloors(el, { name: 'map', floorId })
    return el
  } finally {
    delete (proto as { clientWidth?: number }).clientWidth
  }
}
const store = (over: object): void =>
  localStorage.setItem('folio-progress-v2', JSON.stringify({ version: 2, sessions: {}, concepts: {}, attempts: [], daily: {}, ...over }))

test('a phone\'s map opens the hall the learner stopped in, else the first with something due, else the first', async () => {
  localStorage.clear()
  assert.deepEqual(pressed(await mapAt(358, 'agents')), ['23 Tool Use — From Words to Calls'])
  const due = { 'ai-mcp-2026::mcp-servers': { packId: 'ai-mcp-2026', conceptId: 'mcp-servers', ease: 2.3, intervalDays: 3, reps: 2, lapses: 0, due: '2026-01-02', lastReviewedAt: '2026-01-01T10:00:00.000Z', mastery: 0.5, reviewCount: 2 } }
  store({ concepts: due })
  assert.deepEqual(pressed(await mapAt(358, 'agents')), ['07 MCP — Build Rich-Context AI Apps'])
  store({ concepts: due, lastPackId: 'ai-agents-improve-2026' })
  assert.deepEqual(pressed(await mapAt(358, 'agents')), ['29 Agents That Improve — Harness, Loops, Learning'])
  assert.deepEqual(pressed(await mapAt(640, 'agents')), ['Whole floor'], 'a wide screen shows the floor')
  localStorage.clear()
})

test('one chip is pressed: what the map shows; none once it was moved by hand', async () => {
  const el = await mapAt(640, 'agents')
  const chips = el.querySelectorAll('.floor-chip') as (Node & { click(): void })[]
  chips[2].click()
  assert.deepEqual(pressed(el), [chips[2].textContent])
  chips[0].click()
  assert.deepEqual(pressed(el), ['Whole floor'])
  const zoomIn = el.querySelectorAll('.floor-zoom').find((b) => b.getAttribute('aria-label') === 'Zoom in') as Node & { click(): void }
  zoomIn.click()
  assert.deepEqual(pressed(el), [])
  assert.ok(chips.every((c) => c.getAttribute('aria-pressed') === 'false'), 'and each says so')
})

test('the stairs of a floor are the links that leave it, no more and no fewer, and each is a real link', async () => {
  const index = await content.loadContentIndex()
  const floors = floorsOf(await content.loadCatalog())
  const on = (key: string) => floors.find((f) => f.halls.includes(key.split('::')[0]))!
  let all = 0
  for (const f of floors) {
    const want = index.edges.flatMap(([a, b]) => [[a, b], [b, a]])
      .filter(([a, b]) => on(a) === f && on(b) !== f)
      .map(([a, b]) => `${titles.conceptTitle(...(a.split('::') as [string, string]))} → #/pack/${b.replace('::', '/concept/')}`)
    const el = document.createElement('div') as unknown as HTMLElement & Node
    await renderFloors(el, { name: 'map', floorId: f.id })
    const section = el.querySelector('.floor-stairs')
    const groups = section?.querySelectorAll('details') ?? []
    const got: string[] = []
    const order: number[] = []
    for (const g of groups) {
      const [go, ...links] = g.querySelectorAll('li')
      const summary = g.querySelector('summary')!.textContent
      const to = floors.find((x) => summary.includes(`Floor ${x.no} · ${x.name}`))!
      order.push(to.no)
      assert.ok(summary.startsWith(to.no > f.no ? '↑' : '↓'), summary)
      assert.match(summary, new RegExp(` ${links.length} links?$`))
      assert.equal(go.querySelector('a')!.getAttribute('href'), `#/floor/${to.id}`)
      for (const li of links) {
        const a = li.querySelector('a')!
        const [, , pack, , concept] = a.getAttribute('href')!.split('/')
        assert.ok(to.halls.includes(pack))
        assert.equal(a.textContent, titles.conceptTitle(pack, concept), 'by the title of the note')
        got.push(`${li.textContent.split(' → ')[0]} → ${a.getAttribute('href')}`)
      }
    }
    assert.deepEqual(got.sort(), want.sort(), f.name)
    assert.deepEqual(order, [...order].sort((a, b) => b - a), 'the top floor first')
    all += got.length
  }
  assert.ok(all > 40, `${all} stairs in the whole museum`)
})

test('the list of every exhibit gives the notes\' own titles', async () => {
  const el = document.createElement('div') as unknown as HTMLElement & Node
  await renderFloors(el, { name: 'map', floorId: 'models' })
  const names = el.querySelector('.floor-mirror')!.querySelectorAll('a').map((a) => a.textContent)
  assert.ok(names.includes('Quantization — fewer bits, same answers'))
})
