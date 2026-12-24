import { loadCatalog, loadPackMeta, loadSearchNotes, loadSession } from './content'
import { prettyId } from './dom'
import { href, type Route } from './router'
import { kindLabel } from './sessions'
import { conceptTitle } from './titles'

export interface SearchDoc {
  type: 'pack' | 'concept' | 'session'
  title: string
  subtitle: string
  /** Tags, ids and the hall's name, in lower case. */
  haystack: string
  /** A concept's note as plain text, when it could be loaded. */
  note?: string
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
    // An index without the notes' text answers this time, and is not kept
    // either: the next open asks for the text again. Everything else in it
    // comes from the content cache, so that costs one request.
    indexPromise = build().then(
      ({ docs, complete }) => {
        if (!complete) indexPromise = null
        return docs
      },
      (err: unknown) => {
        indexPromise = null
        throw err
      },
    )
  }
  return indexPromise
}

async function build(): Promise<{ docs: SearchDoc[]; complete: boolean }> {
  const docs: SearchDoc[] = []
  // Asked for first, so it downloads beside the rest. Without it, search
  // still finds titles, tags and ids.
  const notesRequest = loadSearchNotes().catch(() => null)
  const catalog = await loadCatalog()
  const packs = await Promise.all(
    catalog.packs.map(async (ref) => ({ ref, meta: await loadPackMeta(ref.path) })),
  )

  const notes = await notesRequest

  for (const { ref, meta } of packs) {
    const packRoute: Route = { name: 'pack', packId: meta.id }
    docs.push({
      type: 'pack',
      title: meta.title,
      subtitle: meta.subject,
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
        note: notes?.notes[`${meta.id}::${cid}`],
        route: r,
        href: href(r),
      })
    }

    const sessions = await Promise.all(
      meta.sessions.map((f) => loadSession(ref.path, f).catch(() => null)),
    )
    for (const s of sessions) {
      if (!s) continue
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
  return { docs, complete: notes !== null }
}

function subseq(hay: string, needle: string): boolean {
  let i = 0
  for (const ch of hay) {
    if (ch === needle[i]) i += 1
    if (i === needle.length) return true
  }
  return false
}

/** Where `term` starts a word in a note. "rag" is not in "storage"; "txt" is in "robots.txt". */
function wordStart(term: string): RegExp {
  const literal = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(/^[\p{L}\p{N}]/u.test(term) ? `(^|[^\\p{L}\\p{N}])${literal}` : `()${literal}`, 'iu')
}

/** Title first, then tags and ids, then the note's text. */
function rank(d: SearchDoc, term: string, inNote: RegExp): number {
  const t = d.title.toLowerCase()
  if (t.startsWith(term)) return 100
  if (t.includes(term)) return 60
  if (d.haystack.includes(term)) return 30
  return d.note && inNote.test(d.note) ? 10 : 0
}

/** A few words around the match, to say why a title without the word is listed. */
function snippet(note: string, inNote: RegExp): string {
  const m = inNote.exec(note)
  if (!m) return ''
  const at = m.index + m[1].length
  const gap = note.indexOf(' ', at - 14) // whole words only, two or so before the match
  const start = at <= 14 ? 0 : gap < 0 || gap > at ? at : gap + 1
  const end = start + 40 >= note.length ? note.length : Math.max(m.index + m[0].length, note.lastIndexOf(' ', start + 40))
  return `${start > 0 ? '…' : ''}${note.slice(start, end)}${end < note.length ? '…' : ''}`
}

/** "mtrx" finds "matrix": each word typed has its letters, in order, in one word of the title. */
function scattered(title: string, term: string): boolean {
  const words = title.toLowerCase().split(/\s+/)
  return term.split(/\s+/).every((t) => words.some((w) => subseq(w, t)))
}

export function query(index: SearchDoc[], q: string): SearchDoc[] {
  const term = q.trim().toLowerCase()
  if (!term) return index.slice(0, 20)
  const inNote = wordStart(term)
  const hits = index
    .map((d) => ({ d, score: rank(d, term, inNote) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 20)
    .map(({ d, score }) => (score === 10 && d.note ? { ...d, subtitle: snippet(d.note, inNote) } : d))
  if (hits.length) return hits
  // Scattered letters are a guess, so they are tried last, on titles only and
  // inside one word: a whole sentence has nearly any few letters in order.
  return index.filter((d) => scattered(d.title, term)).slice(0, 20)
}
