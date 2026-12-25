import { floorsOf, type Floor } from './floors'
import type { Hall } from './milestones'
import type { Catalog, ContentIndex, FolioPackMeta, SearchNotes, Session } from './types'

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

/**
 * Every hall and what it contains — what the milestone rules need to judge
 * "this hall is complete" and "every hall visited". Cheap after the first
 * call: the catalog and each pack's folio.json are memoised above and cached
 * by the service worker, so a learner finishing a session pays for this once
 * per visit, not once per exhibit.
 */
export async function loadHalls(): Promise<Hall[]> {
  const catalog = await loadCatalog()
  const metas = await Promise.all(catalog.packs.map((ref) => loadPackMeta(ref.path)))
  return metas.map((meta) => ({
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
 * The constellation's wires, precomputed.
 *
 * Deriving these at runtime meant fetching every concept's full markdown —
 * 73 files and ~500 KB on the home page — to draw 41 line segments. The links
 * cannot change between deploys, so they ship as one small file instead.
 */
export function loadContentIndex(): Promise<ContentIndex> {
  return cachedFetch(
    contentUrl('content/index.json'),
    asJson<ContentIndex>,
    'Failed to load the content index',
  )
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
