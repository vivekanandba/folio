// Every page names the floor (specs/048 section 6), and with a catalog that a
// service worker kept from before there were floors, every page still opens.
// The catalog is loaded once a process, so `old` runs these pages in another.

import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { installDomStub } from './support/dom-stub.ts'
import { installModuleHooks } from './support/module-hooks.mjs'

installModuleHooks()
const { document } = installDomStub()
const OLD = process.env.FOLIO_OLD_CATALOG === '1'
const STRAY = !!process.env.FOLIO_STRAY_HALL
type Catalog = { packs: unknown[]; floors: { halls: string[] }[] }
const withoutRag = (c: Catalog): Catalog => ({ ...c, floors: c.floors.map((f) => ({ ...f, halls: f.halls.filter((h) => h !== 'ai-rag-2026') })) })
const PUBLIC = new URL('../public/', import.meta.url).pathname
globalThis.fetch = (async (input: string | URL) => {
  const path = String(input).replace(/^\//, '')
  const body = readFileSync(join(PUBLIC, path), 'utf8')
  const json = JSON.parse.bind(null, body)
  return {
    ok: true, status: 200, text: async () => body,
    json: async () => (path !== 'content/catalog.json' ? json() : OLD ? { packs: json().packs } : STRAY ? withoutRag(json()) : json()),
  } as Response
}) as typeof fetch

const { byFloor, floorCrumb, floorsOf } = await import('../src/floors.ts')
const { loadCatalog, loadFloors } = await import('../src/content.ts')
const { addDays, today } = await import('../src/srs.ts')
const { buildIndex } = await import('../src/search.ts')
const page = {
  today: (await import('../src/pages/today.ts')).renderToday,
  floors: (await import('../src/pages/floors.ts')).renderFloors,
  report: (await import('../src/pages/report.ts')).renderReport,
  pack: (await import('../src/pages/pack.ts')).renderPack,
  concept: (await import('../src/pages/concept.ts')).renderConcept,
  session: (await import('../src/pages/session.ts')).renderSession,
}

type Node = {
  textContent: string
  getAttribute(k: string): string | null
  querySelector(s: string): Node | null
  querySelectorAll(s: string): Node[]
}
const drawn = async (render: (root: HTMLElement) => Promise<void>): Promise<Node> => {
  const root = document.createElement('div') as unknown as HTMLElement & Node
  await render(root)
  return root
}
const RAG = 'ai-rag-2026'
const crumbs = async (): Promise<[string, string][]> => {
  const pages = [
    await drawn((r) => page.pack(r, RAG)),
    await drawn((r) => page.concept(r, RAG, 'rag-triad')),
    await drawn((r) => page.session(r, 'math-xii-2026', 'relations-explainer')),
  ]
  return pages.map((p) => {
    assert.equal(p.querySelector('.crumb')!.getAttribute('aria-label'), 'Breadcrumb', 'told from the other navigations')
    const first = p.querySelector('.crumb')!.querySelector('a')!
    return [first.textContent, first.getAttribute('href')!]
  })
}
/** Due, last seen two days ago: one hall in each of three floors, and two in one of them. */
const due = addDays(today(), -2)
localStorage.setItem('folio-progress-v2', JSON.stringify({
  version: 2, sessions: {}, attempts: [], daily: {}, lastPackId: RAG,
  concepts: Object.fromEntries([[RAG, 'rag-triad'], [RAG, 'graph-rag'], ['ai-device-memory-2026', 'near-is-not-same'], ['math-xii-2026', 'matrices'], ['ai-code-review-2026', 'the-review-flow']]
    .map(([packId, conceptId]) => [`${packId}::${conceptId}`, { packId, conceptId, ease: 2.3, intervalDays: 3, reps: 2, lapses: 0, due, lastReviewedAt: due, mastery: 0.5, reviewCount: 2 }])),
}))
const dueRows = (p: Node): string[] => p.querySelector('.today-split')!.querySelectorAll('li').map((li) => li.textContent)

if (STRAY) {
  test('a hall on no floor still counts on Today, last, and the sum is the heading', async () => {
    const front = await drawn(page.today)
    assert.equal(front.querySelector('h1')!.textContent, '5 concepts are due')
    assert.deepEqual(dueRows(front), ['Floor 8 Making software 1 due', 'Floor 5 What the model knows 1 due', 'Floor 2 Numbers and chance 1 due', 'Other halls 2 due'])
  })
} else if (OLD) {
  test('a catalog without floors: every page opens, and none names a floor', async () => {
    assert.deepEqual(await loadFloors(), [])
    const front = await drawn(page.today)
    assert.equal(front.querySelector('h1')!.textContent, '5 concepts are due')
    assert.deepEqual(dueRows(front), ['The halls 5 due'])
    assert.equal(front.querySelector('.today-other')!.getAttribute('href'), '#/halls')
    assert.deepEqual(await crumbs(), Array(3).fill(['Folio', '#/halls']))
    const report = await drawn(page.report)
    assert.equal(report.querySelectorAll('.report-hall').length, (await loadCatalog()).packs.length)
    assert.equal(report.querySelectorAll('.report-floor').length, 0)
    // The defined fallback of the Floors page: every hall, in both views, and no lift.
    const halls = (await loadCatalog()).packs.length
    const tiles = await drawn((r) => page.floors(r, { name: 'halls', floorId: 'agents' }))
    const map = await drawn((r) => page.floors(r, { name: 'map' }))
    assert.equal(tiles.querySelectorAll('.pack-card').length, halls)
    assert.equal(map.querySelectorAll('.floor-chip').length, halls + 1)
    for (const p of [tiles, map]) {
      assert.equal(p.querySelector('h1')!.textContent, 'The halls')
      assert.equal(p.querySelectorAll('.building').length + p.querySelectorAll('.floorbar').length, 0)
      assert.deepEqual(p.querySelector('.views')!.querySelectorAll('a').map((a) => a.getAttribute('href')), ['#/halls', '#/floor'])
      assert.doesNotMatch(p.textContent, /Floor \d|undefined/)
    }
    assert.equal((await buildIndex()).find((d) => d.href === `#/pack/${RAG}`)!.subtitle, 'ai-engineering')
    assert.doesNotMatch(front.textContent + report.textContent, /Floor \d|undefined/)
  })
} else {
  test('the crumb of a hall, a concept and a session is the floor', async () => {
    assert.deepEqual(await crumbs(), [
      ['Floor 5 · What the model knows', '#/halls/knowledge'],
      ['Floor 5 · What the model knows', '#/halls/knowledge'],
      ['Floor 2 · Numbers and chance', '#/halls/numbers'],
    ])
  })

  test('Today: the floors with something due, the top one first; they add up to the heading', async () => {
    const front = await drawn(page.today)
    assert.equal(front.querySelector('h1')!.textContent, '5 concepts are due')
    assert.deepEqual(dueRows(front), ['Floor 8 Making software 1 due', 'Floor 5 What the model knows 3 due', 'Floor 2 Numbers and chance 1 due'])
    assert.match(front.querySelector('.today-resume')!.textContent, /Floor 5 · What the model knows/)
    // Each row, and the way to another hall, leads to its own floor.
    assert.deepEqual(front.querySelector('.today-split')!.querySelectorAll('a').map((a) => a.getAttribute('href')), ['#/halls/craft', '#/halls/knowledge', '#/halls/numbers'])
    assert.equal(front.querySelector('.today-other')!.getAttribute('href'), '#/halls/knowledge')
  })

  test('the report lists every hall once, under its floor, in the floor\'s order', async () => {
    const catalog = await loadCatalog()
    const report = await drawn(page.report)
    const titles = new Map<string, string>()
    for (const p of catalog.packs) titles.set(p.id, JSON.parse(readFileSync(join(PUBLIC, 'content', p.path, 'folio.json'), 'utf8')).title)
    const want = floorsOf(catalog).reverse().flatMap((f) => [`Floor ${f.no} · ${f.name}`, ...f.halls.map((h) => titles.get(h)!)])
    const section = report.querySelectorAll('section').find((s) => s.querySelector('h2')?.textContent === 'Hall progress')!
    const got = (section as unknown as { children: Node[] }).children.slice(1)
      .map((n) => (/report-floor/.test(n.getAttribute('class') ?? '') ? n.textContent : n.querySelector('.muted')!.textContent))
    assert.deepEqual(got, want)
  })

  test('search says which floor a hall is on, and still finds it by its subject', async () => {
    const hall = (await buildIndex()).find((d) => d.href === `#/pack/${RAG}`)!
    assert.equal(hall.subtitle, 'Floor 5 · What the model knows')
    assert.match(hall.haystack, /ai-engineering/)
  })

  test('a hall on no floor is not lost: it comes last, and its crumb is the museum', () => {
    const floors = floorsOf({ packs: [], floors: [{ id: 'a', name: 'A', about: '', halls: ['x', 'y'] }, { id: 'b', name: 'B', about: '', halls: ['z'] }] })
    const groups = byFloor(floors, ['stray', 'y', 'z', 'x'], (id) => id)
    assert.deepEqual(groups.map((g) => [g.name, g.items]), [['B', ['z']], ['A', ['x', 'y']], ['Other halls', ['stray']]])
    assert.equal(floorCrumb(floors, 'stray').label, 'Folio')
  })

  test('the same pages with a catalog kept from before floors, and with a hall on no floor', () => {
    const { NODE_TEST_CONTEXT: _, ...env } = process.env
    for (const mode of ['FOLIO_OLD_CATALOG', 'FOLIO_STRAY_HALL']) {
      execFileSync(process.execPath, ['--experimental-strip-types', '--test', fileURLToPath(import.meta.url)], { env: { ...env, [mode]: '1' }, stdio: 'pipe' })
    }
  })
}
