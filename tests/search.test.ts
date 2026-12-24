// Search looks inside the notes, and what it reads is what the pages show.

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { installDomStub } from './support/dom-stub.ts'
import { installModuleHooks } from './support/module-hooks.mjs'
import type { SearchDoc } from '../src/search.ts'

installModuleHooks()
const { document } = installDomStub()

const PUBLIC = new URL('../public/', import.meta.url).pathname
const fetched: string[] = []
globalThis.fetch = (async (input: string | URL) => {
  const path = String(input).replace(/^\//, '')
  fetched.push(path)
  const body = readFileSync(join(PUBLIC, path), 'utf8')
  return { ok: true, status: 200, json: async () => JSON.parse(body), text: async () => body } as Response
}) as typeof fetch

const { buildIndex, query } = await import('../src/search.ts')
const { renderFloor } = await import('../src/pages/floor.ts')
const { renderMarkdown } = await import('../src/markdown.ts')
const { plainText } = await import('../tools/content-index/build.mjs')

const SEARCH = 'content/search.json'

test('the home page does not download the text of the notes; search does, once', async () => {
  await renderFloor(document.createElement('div') as unknown as HTMLElement)
  assert.ok(fetched.includes('content/index.json'), 'the floor loaded')
  assert.ok(!fetched.includes(SEARCH), 'and left the text of the notes alone')
  await buildIndex()
  await buildIndex()
  assert.equal(fetched.filter((p) => p === SEARCH).length, 1)
})

test('a word that is only in a note finds that note, and says where', async () => {
  const index = await buildIndex()
  const kafka = query(index, 'kafka')
  assert.deepEqual(kafka.map((d) => d.href), ['#/pack/sysarch-data-2026/concept/message-brokers'])
  assert.match(kafka[0].subtitle, /Kafka/)
  const robots = query(index, ' Robots.txt ')
  assert.deepEqual(robots.map((d) => d.href), ['#/pack/ai-agent-ready-web-2026/concept/found-and-read'])
  assert.match(robots[0].subtitle, /robots\.txt/)
})

test('a word nobody wrote finds nothing', async () => {
  const index = await buildIndex()
  // The last four are not in the notes either, and used to list 20 unrelated things each.
  for (const word of ['wibblefrotz', 'zzqx', 'blorft', 'snorkel', 'kubernetes', 'robotsxtxt']) {
    assert.deepEqual(query(index, word).map((d) => d.title), [], word)
  }
})

const doc = (title: string, haystack = '', note?: string): SearchDoc => ({
  type: 'concept', title, subtitle: 'Hall', haystack, note, route: { name: 'hub' }, href: `#/${title}`,
} as SearchDoc)
const titles = (index: SearchDoc[], q: string) => query(index, q).map((d) => d.title)

test('titles come first, then tags and ids, then the notes', () => {
  const index = [doc('In a note', '', 'About a matrix here.'), doc('By tag', 'matrix-id'), doc('The matrix'), doc('Matrix first')]
  assert.deepEqual(titles(index, 'matrix'), ['Matrix first', 'The matrix', 'By tag', 'In a note'])
})

test('a note matches where a word starts, not inside one', () => {
  const index = [doc('A', '', 'Cheap storage.'), doc('B', '', 'What (RAG) is.'), doc('C', '', 'Use **kwargs freely.')]
  assert.deepEqual(titles(index, 'rag'), ['B'])
  assert.deepEqual(titles(index, '**kw'), ['C'], 'and punctuation is searched as typed')
  assert.deepEqual(titles(index, 'r.g'), [], 'not as a pattern')
})

test('scattered letters are the last resort, on titles only', () => {
  const index = [doc('The matrix'), doc('Maths retold: axes'), doc('Other', 'matrix', 'A matrix.')]
  assert.deepEqual(titles(index, 'mtrx'), ['The matrix'], 'inside one word of a title')
  assert.deepEqual(titles([...index, doc('Exact', 'mtrx')], 'mtrx'), ['Exact'], 'and not beside a real match')
})

test('the words around a match are whole words', () => {
  const at = (note: string, q: string) => query([doc('T', '', note)], q)[0].subtitle
  assert.equal(at('Kafka is a log.', 'kafka'), 'Kafka is a log.')
  assert.equal(
    at('Some brokers keep the events, as Kafka does, so that a new reader can start at the beginning.', 'kafka'),
    '…events, as Kafka does, so that a new…',
  )
  assert.equal(at(`${'x'.repeat(30)} end`, 'end'), '…end')
  assert.equal(at(`${'x'.repeat(30)}/end of it`, 'end'), '…end of it', 'unless the word before is too long')
  const long = 'a phrase of more than forty characters, typed in full'
  assert.equal(at(`${long} and then some`, long), `${long}…`, 'the match is never cut')
})

test('the text of a note is what its page shows, without the drawings and the credit', () => {
  // Compared with the app's own renderer, so the two cannot drift apart.
  const shown = (md: string) => renderMarkdown(md)
    .replace(/<div class="viz-slot"[^>]*><\/div>|<p class="callout-label">.*?<\/p>|<h1>.*?<\/h1>/g, ' ')
    .replace(/<p><em>\(?Personal (study notes|paraphrase).*?<\/em><\/p>/g, ' ')
    .replace(/<\/?(strong|em|a|code)\b[^>]*>/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ').trim()
  const catalog = JSON.parse(readFileSync(join(PUBLIC, 'content/catalog.json'), 'utf8')) as { packs: { path: string }[] }
  let notes = 0
  for (const { path } of catalog.packs) {
    const dir = join(PUBLIC, 'content', path)
    const meta = JSON.parse(readFileSync(join(dir, 'folio.json'), 'utf8')) as { concepts: string[] }
    for (const id of meta.concepts) {
      const md = readFileSync(join(dir, 'concepts', `${id}.md`), 'utf8')
      assert.equal(plainText(md), shown(md), `${path}/${id}`)
      assert.doesNotMatch(plainText(md), /not affiliated|personal study notes/i, `${path}/${id} keeps its credit line`)
      notes += 1
    }
  }
  assert.ok(notes > 100)
})
