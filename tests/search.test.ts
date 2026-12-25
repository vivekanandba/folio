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

const { buildIndex, query, withNotes } = await import('../src/search.ts')
const { renderFloors } = await import('../src/pages/floors.ts')
const { renderMarkdown } = await import('../src/markdown.ts')
const { plainText } = await import('../tools/content-index/build.mjs')

const SEARCH = 'content/search.json'

test('the home page does not download the text of the notes; search does, once', async () => {
  await renderFloors(document.createElement('div') as unknown as HTMLElement, { name: 'map' })
  assert.ok(fetched.includes('content/index.json'), 'the floor loaded')
  assert.ok(!fetched.includes(SEARCH), 'and left the text of the notes alone')
  await withNotes(await buildIndex())
  await withNotes(await buildIndex())
  assert.equal(fetched.filter((p) => p === SEARCH).length, 1)
})

const shipped = async () => withNotes(await buildIndex())
/** "type title" of the first results, over the shipped content. */
const first = async (q: string, n = 3) => query(await shipped(), q).slice(0, n).map((d) => `${d.type} ${d.title}`)
const BROKERS = "concept Message brokers: don't make the caller wait"
const STORES = 'concept Choosing a store: what are you willing to give up?'

test('a word that is only in a note finds that note, and says where', async () => {
  const index = await shipped()
  const [kafka, ...others] = query(index, 'kafka')
  assert.deepEqual(others, [])
  assert.equal(kafka.href, '#/pack/sysarch-data-2026/concept/message-brokers')
  assert.equal(kafka.subtitle, 'Building Blocks, Data & Patterns', 'the hall is still named')
  assert.match(kafka.snippet ?? '', /Kafka/)
  const robots = query(index, ' Robots.txt ')
  assert.deepEqual(robots.map((d) => d.title), ['Agent-Ready Web — When the Visitor Is a Machine', 'Being found, being read'])
  assert.equal(robots[0].snippet, undefined, 'the hall has it in its tags or summary, not in a note')
  assert.match(robots[1].snippet ?? '', /robots\.txt/)
})

test('several words need not stand together, nor all be in the title', async () => {
  // These three worked before the notes were searched.
  assert.ok((await first('mcp quiz')).includes('session MCP — check what stuck'))
  assert.deepEqual(await first('matrix explainer'), ['session A matrix is an operator'])
  assert.equal((await first('class xii matrices', 2))[1], 'concept Matrices — operators, not arrays')
  // And these are spread over a note.
  assert.deepEqual(await first('kafka event stream'), [BROKERS])
  assert.deepEqual(await first('event kafka'), [BROKERS])
  assert.deepEqual(await first('redis key value'), [STORES])
  assert.deepEqual(await first('kafka wibblefrotz'), [], 'but every word must be there')
})

test('punctuation, quotes and apostrophes do not matter', async () => {
  for (const [a, b] of [
    ['robots txt', 'robots.txt'], ['fine tuning', 'fine-tuning'], ['rate limit', 'rate-limit'],
    ["don't make", 'don’t make'], ["don't make", 'dont make'], ['kafka', '“Kafka”?'],
  ]) {
    const found = await first(a, 20)
    assert.ok(found.length > 0, a)
    assert.deepEqual(await first(b, 20), found, `${a} = ${b}`)
  }
  assert.ok((await first('fine-tuning')).includes('concept When to tune the model itself'))
  assert.equal((await first('HTTP/2'))[0], 'concept API design — RPC, REST, and contracts that last')
  assert.deepEqual(await first('?!'), [], 'and nothing but punctuation finds nothing')
})

test('a word nobody wrote finds nothing, and few letters are not a guess', async () => {
  for (const word of ['wibblefrotz', 'zzqx', 'blorft', 'snorkel', 'kubernetes', 'robotsxtxt', 'cone', 'cnn', 'cors', 'reit']) {
    assert.deepEqual(await first(word), [], word)
  }
  assert.deepEqual(await first('mtrx'), ['session A matrix is an operator'])
})

test('"rag" starts with RAG, not with averaging; "redis" with Redis, not with rediscover', async () => {
  const rag = await first('rag', 5)
  assert.ok(rag.every((t) => /\bRAG\b/.test(t)), rag.join(' | '))
  const redis = query(await shipped(), 'redis')
  assert.match(redis[0].snippet ?? '', /Redis\b/)
  assert.match(redis[1].snippet ?? '', /rediscover/)
})

const doc = (title: string, haystack = '', note?: string): SearchDoc => ({
  type: 'concept', title, subtitle: 'Hall', haystack, note, route: { name: 'halls' }, href: `#/${title}`,
} as SearchDoc)
const titles = (index: SearchDoc[], q: string) => query(index, q).map((d) => d.title)

test('the phrase in the title, all words in the title, then labels, then the note', () => {
  const index = [
    doc('Unmatrix ruled'),
    doc('Note begun', '', 'Matrixes by the ruler.'),
    doc('Note whole', '', 'A rule for the matrix.'),
    doc('Note phrase begun', '', 'Two matrix rules.'),
    doc('Note phrase', '', 'The matrix rule.'),
    doc('Half matrix', '', 'A rule.'),
    doc('Labels', 'rule matrix'),
    doc('Rules of the matrix'),
    doc('Rule of the matrix'),
    doc('The matrix rule'),
    doc('Matrix rule first'),
  ]
  assert.deepEqual(titles(index, 'matrix rule'), [
    'Matrix rule first', 'The matrix rule', 'Rule of the matrix', 'Rules of the matrix', 'Labels',
    'Note phrase', 'Note phrase begun', 'Note whole', 'Half matrix', 'Note begun', 'Unmatrix ruled',
  ])
})

test('a query with a sign is looked up as it stands', async () => {
  const integrals = query(await shipped(), 'O(n)')
  assert.deepEqual(integrals.map((d) => d.title), ['Definite integrals and areas — boundary states, slices, and a free shortcut'])
  assert.match(integrals[0].snippet!, /O\(n\)/i)
  for (const sign of ['₹', '%', '→']) {
    const hits = query(await shipped(), sign)
    assert.ok(hits.length > 0, sign)
    for (const d of hits) assert.ok(`${d.title} ${d.haystack} ${d.note}`.includes(sign), `${sign}: ${d.title}`)
  }
  assert.match((await first('HTTP/2', 1))[0], /API design/, 'and one with whole words puts it first')
  assert.deepEqual(await first('C++'), [], 'not everything with a c')
  assert.deepEqual(await first('?!'), [], 'mere punctuation is no query')
})

test('the small words of a question are not looked for', async () => {
  assert.deepEqual(await first('what is rag'), await first('rag'))
  assert.deepEqual(await first('how does kafka work'), await first('kafka work'))
  assert.deepEqual(await first('what is kafka?'), [BROKERS])
  assert.match((await first('check what stuck', 1))[0], /check what stuck/, 'a title that has them is still met whole')
  const doc = (title: string): SearchDoc => ({ type: 'concept', title, subtitle: '', haystack: '', route: { name: 'halls' }, href: title })
  assert.equal(query([doc('Limit orders'), doc('To the limit')], 'to the limit')[0].title, 'To the limit')
  assert.ok((await first('what')).length > 0, 'alone, they are all there is')
})

test('a note matches where a word starts, not inside one', () => {
  const index = [doc('A', '', 'Cheap storage.'), doc('B', '', 'What (RAG) is.'), doc('C', '', 'Use **kwargs freely.')]
  assert.deepEqual(titles(index, 'rag'), ['B'])
  assert.deepEqual(titles(index, '**kw'), ['C'])
  assert.deepEqual(titles(index, 'r.g'), [], 'not as a pattern')
})

test('scattered letters are the last resort, on titles only', () => {
  const index = [doc('The matrix'), doc('Two matrices'), doc('Maths retold: axes'), doc('Other', 'matrix', 'A matrix.')]
  for (const q of ['mtrx', 'matix', 'the mtrx']) assert.deepEqual(titles(index, q), ['The matrix'], q)
  for (const q of ['mtx', 'atrces', 'maix']) assert.deepEqual(titles(index, q), [], q)
  assert.deepEqual(titles([...index, doc('Exact', 'mtrx')], 'mtrx'), ['Exact'], 'not beside a real match')
  assert.deepEqual(query(index, 'mtrx', false), [], 'and not while the notes are on their way')
})

test('the words around a match are whole words', () => {
  const at = (note: string, q: string) => query([doc('T', 'label', note)], q)[0].snippet
  assert.equal(at('Kafka is a log.', 'kafka'), 'Kafka is a log.')
  assert.equal(
    at('Some brokers keep the events, as Kafka does, so that a new reader can start at the beginning.', 'kafka'),
    '…events, as Kafka does, so that a new reader can start at…',
  )
  assert.equal(at(`${'x'.repeat(30)} end`, 'end'), '…end')
  assert.equal(at(`${'x'.repeat(30)}/end of it`, 'end'), '…end of it', 'unless the word before is too long')
  const long = 'a phrase of more than sixty characters, all of it typed in full'
  assert.equal(at(`${long} and then some`, long), `${long}…`, 'the match is never cut')
  const far = `Labels come first in this one, ${'and then a good deal more, '.repeat(3)}`
  assert.match(at(`Rediscover it. ${far}Redis.`, 'label redis') ?? '', /Redis\.$/, 'the word only the note has, whole')
  assert.match(at(`${far}and it doesn’t end.`, "doesn't end") ?? '', /doesn’t end\.$/)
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
