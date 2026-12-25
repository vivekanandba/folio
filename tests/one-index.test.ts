// One index in place of a file for each hall (specs/048 section 9), also with a
// copy of it that a service worker kept from before. The loader remembers what
// it read, so each case runs in a process of its own.

import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { installDomStub } from './support/dom-stub.ts'
import { installModuleHooks } from './support/module-hooks.mjs'
import type { Catalog, ContentIndex } from '../src/types.ts'

const CASE = process.env.FOLIO_INDEX_CASE ?? 'shipped'
installModuleHooks()
const { document } = installDomStub()
const PUBLIC = new URL('../public/', import.meta.url).pathname
const read = (path: string): unknown => JSON.parse(readFileSync(join(PUBLIC, path), 'utf8'))
const catalog = read('content/catalog.json') as Catalog
const index = read('content/index.json') as ContentIndex
const NEWEST = catalog.packs.at(-1)!.id

/** A museum of 100 halls on 10 floors, made of the shipped ones. */
function hundred(): { catalog: Catalog; index: ContentIndex } {
  const halls = Array.from({ length: 100 }, (_, i) => ({ ...index.halls![i % index.halls!.length], id: `hall-${i}`, title: `Hall number ${i} — a subtitle` }))
  return {
    catalog: {
      packs: halls.map((h) => ({ id: h.id, path: `packs/${h.id}` })),
      floors: Array.from({ length: 10 }, (_, f) => ({ id: `floor-${f}`, name: `Storey ${f}`, about: 'Made up.', halls: halls.slice(f * 10, f * 10 + 10).map((h) => h.id) })),
    },
    index: { version: 1, halls, edges: halls.slice(1).map((h, i) => [`${halls[i].id}::${halls[i].concepts[0]}`, `${h.id}::${h.concepts[0]}`]) },
  }
}
const served: Record<string, { catalog: unknown; index: unknown }> = {
  shipped: { catalog, index },
  // Kept from before the index had halls, and from before the newest hall.
  'old index': { catalog, index: { version: 1, edges: index.edges } },
  'index a hall behind': { catalog, index: { ...index, halls: index.halls!.filter((h) => h.id !== NEWEST) } },
  'no index': { catalog, index: null },
  // The other way round: the old catalog, from before floors and the newest hall.
  'old catalog': { catalog: { packs: catalog.packs.filter((p) => p.id !== NEWEST) }, index },
  hundred: hundred(),
}
const asked: string[] = []
globalThis.fetch = (async (input: string | URL) => {
  const path = String(input).replace(/^\//, '')
  asked.push(path)
  const kept = path === 'content/catalog.json' ? served[CASE].catalog : path === 'content/index.json' ? served[CASE].index : undefined
  if (kept === null || (kept === undefined && !existsSync(join(PUBLIC, path)))) return { ok: false, status: 404 } as Response
  const text = kept === undefined ? readFileSync(join(PUBLIC, path), 'utf8') : JSON.stringify(kept)
  return { ok: true, status: 200, json: async () => JSON.parse(text), text: async () => text } as Response
}) as typeof fetch

const { loadHallMetas } = await import('../src/content.ts')
const { renderToday } = await import('../src/pages/today.ts')
const { renderFloors } = await import('../src/pages/floors.ts')
const { renderReport } = await import('../src/pages/report.ts')
const { renderReview } = await import('../src/pages/review.ts')
const { buildIndex } = await import('../src/search.ts')
type Node = { textContent: string; querySelector(s: string): Node | null; querySelectorAll(s: string): Node[] }
const drawn = async (render: (root: HTMLElement) => Promise<void>): Promise<Node> => {
  const root = document.createElement('div') as unknown as HTMLElement & Node
  await render(root)
  return root
}
const hallFiles = (): string[] => asked.filter((p) => p.endsWith('/folio.json'))
const packs = (served[CASE].catalog as Catalog).packs

test(`${CASE}: every page shows every hall`, async () => {
  assert.match((await drawn(renderToday)).querySelector('h1')!.textContent, /Nothing is due/)
  const report = await drawn(renderReport)
  assert.equal(report.querySelectorAll('.report-hall').length, packs.length)
  const floors = (served[CASE].catalog as Catalog).floors
  const tiles = await drawn((r) => renderFloors(r, { name: 'halls', floorId: floors?.at(-1)!.id }))
  assert.equal(tiles.querySelectorAll('.pack-card').length, floors ? floors.at(-1)!.halls.length : packs.length)
  assert.equal(tiles.querySelectorAll('.storey').length, floors?.length ?? 0)
  const map = await drawn((r) => renderFloors(r, { name: 'map', floorId: floors?.[0].id })).catch((e: Error) => e.message)
  if (CASE === 'no index') assert.equal(map, 'Failed to load the content index', 'the wires have no other source')
  else assert.ok((map as Node).querySelector('.floor-canvas'))
  await drawn(renderReview)
  const want = { shipped: 0, 'old index': packs.length, 'index a hall behind': 1, 'no index': packs.length, 'old catalog': 0, hundred: 0 }[CASE]
  assert.equal(new Set(hallFiles()).size, want, `files of single halls: ${hallFiles().slice(0, 3)}`)
  assert.equal(hallFiles().length, want, 'and none is asked for twice')
})

if (CASE === 'shipped') {
  test('a hall is the same from the index as from its own file', async () => {
    for (const { path, meta } of await loadHallMetas()) {
      const own = read(`content/${path}/folio.json`) as Record<string, unknown>
      for (const [key, value] of Object.entries(meta)) assert.deepEqual(value, own[key], `${meta.id}: ${key}`)
    }
  })

  test('search asks for no session, and still finds every one', async () => {
    asked.length = 0
    const docs = await buildIndex()
    assert.deepEqual(asked, ['content/search-index.json'])
    assert.equal(docs.filter((d) => d.type === 'session').length, index.halls!.reduce((n, h) => n + h.sessions.length, 0))
  })

  for (const name of Object.keys(served).filter((c) => c !== CASE)) {
    test(`the same with: ${name}`, () => {
      const { NODE_TEST_CONTEXT: _, ...env } = process.env
      execFileSync(process.execPath, ['--experimental-strip-types', '--test', fileURLToPath(import.meta.url)], { env: { ...env, FOLIO_INDEX_CASE: name }, stdio: 'pipe' })
    })
  }
}
