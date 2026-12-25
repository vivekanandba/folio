import { floorsOf, type Floor } from './floors'
import type { Hall } from './milestones'
import type { Catalog, ContentIndex, FolioPackMeta, HallMeta, SearchIndex, SearchNotes, Session } from './types'

const base = import.meta.env.BASE_URL

export function contentUrl(...parts: string[]): string {
  const path = parts.join('/').replace(/\/+/g, '/')
  return `${base}${path.replace(/^\//, '')}`
}

// Promise cache: dedupes concurrent requests and persists results across navigations.
const cache = new Map<string, Promise<unknown>>()

function cachedFetch<T>(url: string, parse: (r: Response) => Promise<T>, err: string): Promise<T> {
  let p = cache.get(url) as Promise<T> | undefined
  if (!p) {
    p = fetch(url)
      .then((r) => {
        if (!r.ok) throw new Error(err)
        return parse(r)
      })
      .catch((e) => {
        cache.delete(url) // don't cache failures — allow a retry on next visit
        throw e
      })
    cache.set(url, p)
  }
  return p
}

const asJson = <T>(r: Response) => r.json() as Promise<T>

/** Session id as progress.ts keys it: no leading number, no .json. */
export function sessionIdOf(file: string): string {
  return file.replace(/\.json$/, '').replace(/^\d+-/, '')
}

/** The halls in the catalog's order, each with the path of its files. */
export async function loadHallMetas(): Promise<{ path: string; meta: HallMeta }[]> {
  const catalog = await loadCatalog()
  // The index knows them all, in one file. A service worker can hand this code
  // the copy it kept from before that, or from before the newest hall: such a
  // hall is read from its own file, as every hall once was.
  const index = await loadContentIndex().catch(() => null)
  const known = new Map<string, HallMeta>((index?.halls ?? []).map((h): [string, HallMeta] => [h.id, h]))
  return Promise.all(catalog.packs.map(async ({ id, path }) => ({ path, meta: known.get(id) ?? await loadPackMeta(path) })))
}

/** Every hall and what it contains, as the milestone rules judge "this hall is complete" and "every hall visited". */
export async function loadHalls(): Promise<Hall[]> {
  return (await loadHallMetas()).map(({ meta }) => ({
    packId: meta.id,
    title: meta.title,
    sessionIds: meta.sessions.map(sessionIdOf),
  }))
}
const asText = (r: Response) => r.text()

export function loadCatalog(): Promise<Catalog> {
  return cachedFetch(contentUrl('content/catalog.json'), asJson<Catalog>, 'Failed to load catalog')
}

/** The floors, bottom first. They are in the catalog, so this asks for nothing more. */
export async function loadFloors(): Promise<Floor[]> {
  return floorsOf(await loadCatalog())
}

/**
 * The halls and the wires between their concepts, precomputed. Read at runtime
 * they took a request for every hall, and for every concept's markdown. Neither
 * can change between deploys, so they ship as one file.
 */
export function loadContentIndex(): Promise<ContentIndex> {
  return cachedFetch(
    contentUrl('content/index.json'),
    asJson<ContentIndex>,
    'Failed to load the content index',
  )
}

/** The names of every session, and the words of every hall, for search. */
export function loadSearchIndex(): Promise<SearchIndex> {
  return cachedFetch(contentUrl('content/search-index.json'), asJson<SearchIndex>, 'Failed to load the search index')
}

/** The text of the notes, in one file. Search asks for it; no page does. */
export function loadSearchNotes(): Promise<SearchNotes> {
  return cachedFetch(
    contentUrl('content/search.json'),
    // Checked here, so that a file of the wrong shape counts as a failed
    // download: cachedFetch forgets it, and the next opening asks again.
    async (r) => {
      const data = (await r.json()) as SearchNotes | null
      const notes = data?.notes
      if (!notes || typeof notes !== 'object' || !Object.values(notes).every((t) => typeof t === 'string')) {
        throw new Error('The text of the notes is not in the expected shape')
      }
      return data
    },
    'Failed to load the text of the notes',
  )
}

export function loadPackMeta(packPath: string): Promise<FolioPackMeta> {
  return cachedFetch(
    contentUrl('content', packPath, 'folio.json'),
    asJson<FolioPackMeta>,
    `Failed to load pack ${packPath}`,
  )
}

export function loadConcept(packPath: string, conceptId: string): Promise<string> {
  return cachedFetch(
    contentUrl('content', packPath, 'concepts', `${conceptId}.md`),
    asText,
    `Failed to load concept ${conceptId}`,
  )
}

export function loadSession(packPath: string, sessionFile: string): Promise<Session> {
  const file = sessionFile.endsWith('.json') ? sessionFile : `${sessionFile}.json`
  return cachedFetch(
    contentUrl('content', packPath, 'sessions', file),
    asJson<Session>,
    `Failed to load session ${sessionFile}`,
  )
}
