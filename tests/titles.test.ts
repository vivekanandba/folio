// A concept is called what its note calls it, everywhere it is listed. The hall
// route, the review and the search used to show the file name in title case:
// "Four Gates" for "Four gates between an agent and your product".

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

const { conceptTitle } = await import('../src/titles.ts')
const { addDays, freshState, today } = await import('../src/srs.ts')

type Node = { textContent: string; querySelector: (s: string) => Node | null; querySelectorAll: (s: string) => Node[] }
const root = (): HTMLElement & Node => document.createElement('div') as unknown as HTMLElement & Node
const PACK = 'ai-agent-ready-web-2026'
const TITLE = 'Four gates between an agent and your product'

test('the title is the note\'s H1, and the id only where there is none', () => {
  assert.equal(conceptTitle(PACK, 'four-gates'), TITLE)
  assert.equal(conceptTitle('finance-mfi-2026-07', 'flexi-cap-vs-multi-cap'), 'Flexi-cap vs multi-cap')
  assert.equal(conceptTitle(PACK, 'not-written-yet'), 'Not Written Yet')
})

test('the hall route names its stations, and what a stop ties in, by title', async () => {
  const { renderPack } = await import('../src/pages/pack.ts')
  const meta = JSON.parse(readFileSync(join(PUBLIC, `content/packs/${PACK}/folio.json`), 'utf8')) as { concepts: string[] }
  const el = root()
  await renderPack(el, PACK)
  const names = el.querySelectorAll('.station-name').map((n) => n.textContent)
  assert.deepEqual(names.slice(0, meta.concepts.length), meta.concepts.map((c) => conceptTitle(PACK, c)))
  assert.ok(names.includes(TITLE))
  for (const also of el.querySelectorAll('.stop-also')) {
    assert.ok(meta.concepts.some((c) => also.textContent === `With ${conceptTitle(PACK, c)}`), also.textContent)
  }
})

test('the review is headed by the title, and gives the document a name', async () => {
  const storage = globalThis.localStorage as unknown as Storage
  storage.clear()
  storage.setItem('folio-progress-v2', JSON.stringify({
    version: 2, sessions: {}, attempts: [], daily: {},
    concepts: { [`${PACK}::four-gates`]: { ...freshState(PACK, 'four-gates'), reviewCount: 1, due: addDays(today(), -1) } },
  }))
  const { renderReview } = await import('../src/pages/review.ts')
  const el = root()
  await renderReview(el)
  assert.equal(el.querySelector('.stage-title')?.textContent, TITLE)
  // main.ts builds document.title from the page's h1.
  assert.equal(el.querySelector('h1')?.textContent, 'Today’s review')
  storage.clear()
})

test('search shows the title and still finds the concept by its id\'s words', async () => {
  const { buildIndex, query } = await import('../src/search.ts')
  const index = await buildIndex()
  for (const q of ['four gates between', 'Style Drift Flexi']) {
    const hit = query(index, q).find((d) => d.type === 'concept')
    assert.ok(hit, q)
    assert.equal(hit.title, q.startsWith('four') ? TITLE : 'Style drift & the "flexi-cap tax"')
  }
})

test('the pager and the report use it too', async () => {
  const { renderConcept } = await import('../src/pages/concept.ts')
  const el = root()
  await renderConcept(el, PACK, 'four-gates')
  const meta = JSON.parse(readFileSync(join(PUBLIC, `content/packs/${PACK}/folio.json`), 'utf8')) as { concepts: string[] }
  const at = meta.concepts.indexOf('four-gates')
  const want = [meta.concepts[at - 1], meta.concepts[at + 1]].filter(Boolean).map((c) => conceptTitle(PACK, c))
  assert.deepEqual(el.querySelectorAll('.pager-title').map((n) => n.textContent), want)

  const storage = globalThis.localStorage as unknown as Storage
  storage.setItem('folio-progress-v2', JSON.stringify({
    version: 2, sessions: {}, daily: { [today()]: 1 },
    attempts: [{ id: 'a', packId: PACK, conceptIds: ['four-gates'], source: 'flashcard', ref: 'four-gates', normalized: 0.2, grade: 1, at: new Date().toISOString() }],
    concepts: { [`${PACK}::four-gates`]: { ...freshState(PACK, 'four-gates'), reviewCount: 1, mastery: 0.2 } },
  }))
  const { renderReport } = await import('../src/pages/report.ts')
  const report = root()
  await renderReport(report)
  assert.ok(report.querySelector('.report-lamp')?.textContent.includes(TITLE))
  storage.clear()
})
