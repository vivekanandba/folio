#!/usr/bin/env node
// Precompute the halls and the wires between their concepts, every concept's
// title, and what search reads.
//
// The museum floor draws a line between two concepts when one links to the
// other. To find those links it was fetching EVERY concept's full markdown —
// 73 files and ~500 KB on the home page, to render 46 line segments. The cost
// grew with every pack added, and it was paid on the page a phone opens first.
//
// Those links cannot change between deploys, so they are computed here instead
// and shipped as one small file.
//
// So are the halls (specs/048): Today, the floors, the review and the report
// each asked for one file per hall, 38 of them and growing, to show its name and
// count what is in it.
//
// The titles are the notes' own H1s. A page that lists concepts used to show
// their file names in title case, because the real titles were inside 172
// markdown files it had no reason to fetch. They go into src/ and not into
// public/content/: the pages need them at once, not after another request.
//
// What only search lists, the sessions and the halls' words, is in
// search-index.json: it was 478 session files. The notes' words go into a file of
// their own, search.json, because the floor
// loads index.json on the first visit and most visits never search. It is
// fetched when search is opened (src/search.ts).
//
//   node tools/content-index/build.mjs           regenerate
//   node tools/content-index/build.mjs --check   fail if the committed file is stale
//
// The index is COMMITTED rather than generated at build time so the dev server
// and the offline preview serve it without a build step. That makes staleness
// the risk, which --check exists to remove — it runs in the test suite, so an
// index that no longer matches the content fails before it ships.
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const ROOT = new URL('../..', import.meta.url).pathname
const CONTENT = join(ROOT, 'public/content')
const OUT = join(CONTENT, 'index.json')
const SEARCH_INDEX_OUT = join(CONTENT, 'search-index.json')
const SEARCH_OUT = join(CONTENT, 'search.json')
const TITLES_OUT = join(ROOT, 'src/concept-titles.ts')

/** Same shape the floor matched against concept prose. */
const LINK_RE = /#\/pack\/([a-z0-9-]+)\/concept\/([a-z0-9-]+)/g

export function buildIndex() {
  const catalog = JSON.parse(readFileSync(join(CONTENT, 'catalog.json'), 'utf8'))

  /** Every concept that exists, so a link to a deleted one is not emitted. */
  const known = new Set()
  const packs = []
  for (const ref of catalog.packs) {
    const meta = JSON.parse(readFileSync(join(CONTENT, ref.path, 'folio.json'), 'utf8'))
    packs.push({ ref, meta })
    for (const cid of meta.concepts) known.add(`${meta.id}::${cid}`)
  }

  const edges = new Set()
  for (const { ref, meta } of packs) {
    for (const cid of meta.concepts) {
      const file = join(CONTENT, ref.path, 'concepts', `${cid}.md`)
      if (!existsSync(file)) continue
      const md = readFileSync(file, 'utf8')
      const from = `${meta.id}::${cid}`
      for (const m of md.matchAll(LINK_RE)) {
        const to = `${m[1]}::${m[2]}`
        if (to === from || !known.has(to)) continue
        // Undirected: the floor draws one wire, not two.
        edges.add([from, to].sort().join('|'))
      }
    }
  }

  return {
    // No timestamp: the index must be a pure function of the content, or
    // --check could never tell staleness from the clock moving.
    version: 1,
    edges: [...edges].sort().map((k) => k.split('|')),
    halls: packs.map(({ meta }) => ({
      id: meta.id, title: meta.title, subject: meta.subject, category: meta.category,
      concepts: meta.concepts, sessions: meta.sessions,
    })),
  }
}

/** One entry to a line, so a changed hall is one line of diff, and no more bytes than that. */
const rows = (list) => `[\n${list.map((x) => JSON.stringify(x)).join(',\n')}\n]`

/** index.json, as text. */
export function indexText() {
  const { version, edges, halls } = buildIndex()
  return `{"version":${version},\n"edges":${rows(edges)},\n"halls":${rows(halls)}}\n`
}

/** What search lists of each hall besides its title and concepts. */
export function buildSearchIndex() {
  const catalog = JSON.parse(readFileSync(join(CONTENT, 'catalog.json'), 'utf8'))
  return {
    version: 1,
    halls: Object.fromEntries(catalog.packs.map((ref) => {
      const meta = JSON.parse(readFileSync(join(CONTENT, ref.path, 'folio.json'), 'utf8'))
      const sessions = meta.sessions.map((file) => {
        const { id, title, kind, conceptIds } = JSON.parse(readFileSync(join(CONTENT, ref.path, 'sessions', file), 'utf8'))
        return { id, title, kind, conceptIds }
      })
      return [meta.id, { summary: meta.summary, tags: meta.tags, sessions }]
    })),
  }
}

/** search-index.json, as text. */
export function searchIndexText() {
  const { version, halls } = buildSearchIndex()
  const lines = Object.entries(halls).map(([id, h]) => `${JSON.stringify(id)}:${JSON.stringify(h)}`)
  return `{"version":${version},"halls":{\n${lines.join(',\n')}\n}}\n`
}

/** `pack::concept` → the note's H1. A note without one is left out: the app falls back to its id. */
export function buildTitles() {
  const catalog = JSON.parse(readFileSync(join(CONTENT, 'catalog.json'), 'utf8'))
  const titles = {}
  for (const ref of catalog.packs) {
    const meta = JSON.parse(readFileSync(join(CONTENT, ref.path, 'folio.json'), 'utf8'))
    for (const cid of meta.concepts) {
      const file = join(CONTENT, ref.path, 'concepts', `${cid}.md`)
      if (!existsSync(file)) continue
      const h1 = readFileSync(file, 'utf8').split(/\r?\n/).find((l) => /^# /.test(l))
      if (h1) titles[`${meta.id}::${cid}`] = h1.slice(2).trim()
    }
  }
  return titles
}

/** The line crediting the course. Every note ends with one, so its words would find them all. */
const CREDIT_RE = /^\*\(?Personal (study notes|paraphrase).*\*\s*$/

/** One line without its inline markdown. Code spans are literal, as in src/markdown.ts. */
function plainInline(line) {
  const spans = []
  return line
    .replace(/`([^`]+)`/g, (_m, code) => `\u0000${spans.push(code) - 1}\u0000`)
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/\*(\S[^*]*?)\*/g, '$1')
    .replace(/\u0000(\d+)\u0000/g, (_m, i) => spans[Number(i)])
}

/**
 * The words a note shows, on one line. Left out: the title (search has it),
 * the credit line, and ```viz blocks, which are JSON. Other code is kept.
 */
export function plainText(md) {
  const out = []
  let fence = null
  let titled = false
  for (const raw of md.split(/\r?\n/)) {
    // A callout's marker and its "> " go first: a list or a table can sit inside one.
    const line = fence === null ? raw.replace(/^>\s*\[!\w+\]\s*/, '').replace(/^>\s?/, '') : raw
    const mark = /^```(\w*)\s*$/.exec(line)
    if (mark) {
      fence = fence === null ? mark[1] : null
    } else if (fence !== null) {
      if (fence !== 'viz') out.push(line)
    } else if (!titled && /^# /.test(line)) {
      titled = true
    } else if (/^\|/.test(line)) {
      if (!/^\|[-| ]+\|$/.test(line)) out.push(...line.split('|').slice(1, -1).map((c) => plainInline(c.trim())))
    } else if (!CREDIT_RE.test(line)) {
      out.push(plainInline(line.replace(/^(#{1,3}|[-*]|\d+\.)\s+/, '')))
    }
  }
  return out.join(' ').replace(/\s+/g, ' ').trim()
}

/** `pack::concept` → the note's words. */
export function buildSearchNotes() {
  const catalog = JSON.parse(readFileSync(join(CONTENT, 'catalog.json'), 'utf8'))
  const notes = {}
  for (const ref of catalog.packs) {
    const meta = JSON.parse(readFileSync(join(CONTENT, ref.path, 'folio.json'), 'utf8'))
    for (const cid of meta.concepts) {
      const file = join(CONTENT, ref.path, 'concepts', `${cid}.md`)
      if (existsSync(file)) notes[`${meta.id}::${cid}`] = plainText(readFileSync(file, 'utf8'))
    }
  }
  return { version: 1, notes }
}

/** search.json, as text: one note to a line, so a changed note is one line of diff. */
export function searchNotesText() {
  return `${JSON.stringify(buildSearchNotes(), null, 1)}\n`
}

/** The generated module, as text. */
export function titlesModule() {
  const rows = Object.entries(buildTitles()).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)},`)
  return [
    '// Generated by tools/content-index/build.mjs from the notes\' own H1s.',
    '// Do not edit: run `npm run content:index`. tests/delivery.test.ts fails when it is stale.',
    'export const CONCEPT_TITLES: Readonly<Record<string, string>> = {',
    ...rows,
    '}',
    '',
  ].join('\n')
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { edges, halls } = buildIndex()
  const text = indexText()
  const said = `${halls.length} halls, ${edges.length} edges`

  if (process.argv.includes('--check')) {
    const current = existsSync(OUT) ? readFileSync(OUT, 'utf8') : ''
    if (current !== text) {
      console.error('content-index: public/content/index.json is stale — run `npm run content:index`')
      process.exit(1)
    }
    if ((existsSync(TITLES_OUT) ? readFileSync(TITLES_OUT, 'utf8') : '') !== titlesModule()) {
      console.error('content-index: src/concept-titles.ts is stale — run `npm run content:index`')
      process.exit(1)
    }
    if ((existsSync(SEARCH_INDEX_OUT) ? readFileSync(SEARCH_INDEX_OUT, 'utf8') : '') !== searchIndexText()) {
      console.error('content-index: public/content/search-index.json is stale — run `npm run content:index`')
      process.exit(1)
    }
    if ((existsSync(SEARCH_OUT) ? readFileSync(SEARCH_OUT, 'utf8') : '') !== searchNotesText()) {
      console.error('content-index: public/content/search.json is stale — run `npm run content:index`')
      process.exit(1)
    }
    console.log(`content-index: up to date (${said})`)
  } else {
    writeFileSync(OUT, text)
    writeFileSync(TITLES_OUT, titlesModule())
    writeFileSync(SEARCH_INDEX_OUT, searchIndexText())
    writeFileSync(SEARCH_OUT, searchNotesText())
    console.log(`content-index: wrote ${said} → public/content/index.json`)
  }
}
