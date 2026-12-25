import { loadCatalog, loadPackMeta, loadSearchIndex, loadSearchNotes } from './content'
import { prettyId } from './dom'
import { floorLabel, floorOfHall, floorRoute, floorsOf } from './floors'
import { href, type Route } from './router'
import { kindLabel } from './sessions'
import { conceptTitle } from './titles'

export interface SearchDoc {
  type: 'floor' | 'pack' | 'concept' | 'session'
  title: string
  subtitle: string
  /** Tags, ids, the kind and the hall's name. */
  haystack: string
  /** Where a concept's text is in the notes' file. */
  noteKey?: string
  /** A concept's note as plain text, once it has arrived. */
  note?: string
  /** The words of the note around the match, on a result found by its note. */
  snippet?: string
  route: Route
  href: string
}

let indexPromise: Promise<SearchDoc[]> | null = null

/** Build (once) a flat search index across every pack, concept, and session. */
export function buildIndex(): Promise<SearchDoc[]> {
  if (!indexPromise) {
    // Memoise the SUCCESS, never the failure. A rejected promise cached here
    // is permanent: one transient catalog fetch — a flaky connection on the
    // first Ctrl-K of a session — would leave every later open awaiting the
    // same dead promise, so the palette opened on a blank list forever, with
    // no message and no way back short of a reload. Dropping the handle lets
    // the next open try again, which is what a reader of "build (once)"
    // would reasonably assume it already did.
    //
    // One without the sessions is not kept either: it is what there is offline.
    indexPromise = build().then((docs) => {
      if (!hasSessions(docs)) indexPromise = null
      return docs
    }).catch((err: unknown) => {
      indexPromise = null
      throw err
    })
  }
  return indexPromise
}

/** False for an index that was built while the sessions' names could not be had. */
export function hasSessions(docs: SearchDoc[]): boolean {
  return docs.some((d) => d.type === 'session')
}

async function build(): Promise<SearchDoc[]> {
  const docs: SearchDoc[] = []
  // Without it the floors, halls and concepts are still found.
  const names = loadSearchIndex().catch(() => null)
  const catalog = await loadCatalog()
  const floors = floorsOf(catalog)
  const packs = await Promise.all(
    catalog.packs.map((ref) => loadPackMeta(ref.path)),
  )
  const sessions = (await names)?.sessions ?? {}

  for (const floor of floors) {
    const r = floorRoute(floor)
    docs.push({
      type: 'floor',
      title: floor.name,
      subtitle: `Floor ${floor.no}`,
      haystack: `floor ${floor.no} ${floor.about}`.toLowerCase(),
      route: r,
      href: href(r),
    })
  }

  for (const meta of packs) {
    const packRoute: Route = { name: 'pack', packId: meta.id }
    const floor = floorOfHall(floors, meta.id)
    docs.push({
      type: 'pack',
      title: meta.title,
      subtitle: floor ? floorLabel(floor) : meta.subject,
      haystack: `${meta.title} ${meta.subject} ${meta.summary} ${meta.tags.join(' ')}`.toLowerCase(),
      route: packRoute,
      href: href(packRoute),
    })

    for (const cid of meta.concepts) {
      const r: Route = { name: 'concept', packId: meta.id, conceptId: cid }
      const title = conceptTitle(meta.id, cid)
      docs.push({
        type: 'concept',
        title,
        subtitle: meta.title,
        // The id's words too: they are often the shorter name for the thing.
        haystack: `${title} ${prettyId(cid)} ${cid} ${meta.title}`.toLowerCase(),
        noteKey: `${meta.id}::${cid}`,
        route: r,
        href: href(r),
      })
    }

    for (const s of sessions[meta.id] ?? []) {
      const r: Route = { name: 'session', packId: meta.id, sessionId: s.id }
      docs.push({
        type: 'session',
        title: s.title,
        subtitle: kindLabel(s.kind),
        haystack: `${s.title} ${kindLabel(s.kind)} ${s.conceptIds.join(' ')} ${meta.title}`.toLowerCase(),
        route: r,
        href: href(r),
      })
    }
  }
  return docs
}

/** The same entries with the text of the notes. Rejects when it cannot be loaded; the next call asks again. */
export async function withNotes(docs: SearchDoc[]): Promise<SearchDoc[]> {
  const { notes } = await loadSearchNotes()
  return docs.map((d) => (d.noteKey === undefined ? d : { ...d, note: notes[d.noteKey] }))
}

/* ------------------------------------------------------------ matching --- */

const WORD = '\\p{L}\\p{N}\\p{M}'
const NOT_WORDS = new RegExp(`[^${WORD}]+`, 'gu')
const TOKEN = new RegExp(`[${WORD}'’‘]+`, 'gu')

/**
 * Words with one space around each, so " rag" is a word's start and " rag " a
 * whole word. All punctuation is a space, so "fine-tuning" is "fine tuning".
 * Apostrophes go without one: "doesn't", "doesn’t" and "doesnt" are the same.
 */
function fold(text: string): string {
  return ` ${text.toLowerCase().replace(/['’‘]/g, '').replace(NOT_WORDS, ' ').trim()} `
}

interface Folded { title: string; labels: string; all: string }
const folded = new WeakMap<SearchDoc, Folded>()

function foldDoc(d: SearchDoc): Folded {
  let f = folded.get(d)
  if (!f) {
    const title = fold(d.title)
    const labels = title + fold(d.haystack)
    f = { title, labels, all: labels + fold(d.note ?? '') }
    folded.set(d, f)
  }
  return f
}

/** How well the words match one text: the phrase, then whole words, then words begun. 0 is no match. */
function fit(text: string, words: string[]): number {
  const phrase = ` ${words.join(' ')}`
  if (text.includes(`${phrase} `)) return 4
  if (text.includes(phrase)) return 3
  if (words.every((w) => text.includes(` ${w} `))) return 2
  return words.every((w) => text.includes(` ${w}`)) ? 1 : 0
}

const NOTE_HIT = 10

/** Every word typed must start a word of the entry: of its title first, then its labels, then its note. */
function rank(d: SearchDoc, words: string[]): number {
  const { title, labels, all } = foldDoc(d)
  const inTitle = fit(title, words)
  if (inTitle) return 30 + inTitle * 2 + (title.startsWith(` ${words.join(' ')}`) ? 1 : 0)
  const inLabels = fit(labels, words)
  if (inLabels) return 20 + inLabels
  const anywhere = fit(all, words)
  if (anywhere) return NOTE_HIT + anywhere
  // "llm" in "vLLM": worth listing, after everything that starts with it.
  return words.every((w) => title.includes(w)) ? 1 : 0
}

/** The note around the match, to say why a title without the word is listed. */
function snippet(d: SearchDoc, words: string[], all: string[]): string {
  const note = d.note ?? ''
  const { labels } = foldDoc(d)
  const tokens = [...note.matchAll(TOKEN)]
    .map((m) => ({ at: m.index, end: m.index + m[0].length, word: fold(m[0]).trim() }))
    .filter((t) => t.word)
  // The phrase as typed, or without its small words, else the first word that only the note has; whole words before begun ones.
  const wanted = [all, words, ...words.filter((w) => !labels.includes(` ${w}`)).map((w) => [w])]
  for (const phrase of wanted) {
    const last = phrase.length - 1
    for (const whole of [true, false]) {
      const i = tokens.findIndex((_t, from) => phrase.every((w, k) => {
        const word = tokens[from + k]?.word ?? ''
        return whole || k < last ? word === w : word.startsWith(w)
      }))
      if (i >= 0) return around(note, tokens[i].at, tokens[i + last].end)
    }
  }
  return ''
}

/** Whole words of `note`, from about two before the match. */
function around(note: string, at: number, matchEnd: number): string {
  const gap = note.indexOf(' ', at - 14)
  const start = at <= 14 ? 0 : gap < 0 || gap > at ? at : gap + 1
  const end = start + 56 >= note.length ? note.length : Math.max(matchEnd, note.lastIndexOf(' ', start + 56))
  return `${start > 0 ? '…' : ''}${note.slice(start, end)}${end < note.length ? '…' : ''}`
}

/**
 * A word typed without its vowels ("mtrx" for "matrix"), or with up to a
 * quarter of its letters missed ("matix"). The first letter must be right, and
 * fewer than four letters fit too many words.
 */
function scattered(word: string, typed: string): boolean {
  if (typed.length < 4 || typed[0] !== word[0]) return false
  if ((word[0] + word.slice(1).replace(/[aeiou]/g, '')).startsWith(typed)) return true
  let i = 0
  for (const ch of word) if (ch === typed[i]) i += 1
  return i === typed.length && typed.length >= word.length * 0.75
}

/** Left out of a question when it has other words: "what is rag" asks about rag. */
const SMALL = new Set('a an and are be can do does for how i in is it of on or the to what when where which who why with'.split(' '))

/** A sign that is not punctuation between words: O(n), C++, ₹, %, →. Such a query is also looked up as it stands. */
const SIGN = /[^\p{L}\p{N}\p{M}\s'’‘"“”?.!,;:–—-]/u

/** Where the text stands exactly as typed: 60 in the title, 50 in the labels, 40 in the note, 0 nowhere. */
function rankAsTyped(d: SearchDoc, typed: string): number {
  if (d.title.toLowerCase().includes(typed)) return 60
  if (d.haystack.includes(typed)) return 50
  return d.note?.toLowerCase().includes(typed) ? NOTE_AS_TYPED : 0
}
const NOTE_AS_TYPED = 40

/** `guess`: try scattered letters when nothing matches. Not while the notes, which may match, are on their way. */
export function query(index: SearchDoc[], q: string, guess = true): SearchDoc[] {
  const typed = q.trim().toLowerCase()
  if (!typed) return index.slice(0, 20)
  const all = fold(q).split(' ').filter(Boolean)
  const key = all.filter((w) => !SMALL.has(w))
  const words = key.length ? key : all
  // Everything typed is a little better than the same without the small words.
  const score = (d: SearchDoc): number => {
    const full = rank(d, all)
    return full ? Math.max(full + 0.5, rank(d, words)) : rank(d, words)
  }
  let found: { d: SearchDoc; score: number }[] = []
  const signed = SIGN.test(typed)
  if (signed) found = index.map((d) => ({ d, score: rankAsTyped(d, typed) })).filter((x) => x.score > 0)
  // What is left of "O(n)" or "C++" without its signs is single letters, which
  // begin a word in every entry.
  if (words.length && !(signed && words.some((w) => w.length === 1))) {
    const exact = new Set(found.map((x) => x.d))
    found.push(...index.filter((d) => !exact.has(d)).map((d) => ({ d, score: score(d) })).filter((x) => x.score > 0))
  }
  const hits = found
    .sort((a, b) => b.score - a.score)
    .slice(0, 20)
    .map(({ d, score }) => {
      if (score === NOTE_AS_TYPED) {
        const at = d.note!.toLowerCase().indexOf(typed)
        return { ...d, snippet: around(d.note!, at, at + typed.length) }
      }
      return score > NOTE_HIT && score < 20 ? { ...d, snippet: snippet(d, words, all) } : d
    })
  if (hits.length || !guess || !words.length || signed) return hits
  return index.filter((d) => {
    const title = foldDoc(d).title.split(' ')
    return words.every((w) => title.some((t) => t.startsWith(w) || scattered(t, w)))
  }).slice(0, 20)
}
