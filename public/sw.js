/* Folio service worker — the pocket museum.
 *
 * Hand-written (no deps). Strategy:
 *  - install: fetch everything this build needs to open, then take over
 *  - navigations: network-first (fresh deploys win), this build's page offline
 *  - everything else same-origin GET: stale-while-revalidate
 * After one online visit folio opens on a plane, with every hall in its lists
 * and every note, exhibit and machine that was opened before.
 *
 * A cache holds one build. The old one is deleted only when the new one can
 * open the app by itself, so an update can never leave a reader with neither
 * (specs/050).
 *
 * The two lines below are rewritten at build time by tools/stamp-sw.mjs: a
 * digest of the built tree, and the files that open it. If you rename them,
 * the build fails loudly. Unstamped, as under `npm run dev`, the page asks for
 * files that are not in the list and the worker declines to install.
 */

const VERSION = 'folio-sw-v1'
const SHELL = ['./']

/** Ours to read and delete: other sites share this origin, and its caches. */
const isOurs = (key) => key.startsWith('folio-sw-')
const inScope = (path) => new URL(path, self.registration.scope).href

/**
 * Is this page the one SHELL was written for? A deploy can land between two
 * requests, and an old page beside new scripts opens nothing.
 */
async function isThisBuild(page) {
  const files = SHELL.map(inScope)
  return [...(await page.text()).matchAll(/ (?:src|href)="([^"]+)"/g)]
    .map(([, ref]) => new URL(ref, self.registration.scope))
    .every((url) => url.origin !== self.location.origin || files.includes(url.href))
}

/**
 * The content the reader has opened under earlier builds. Not each hall's own
 * folio.json, which older builds asked for: the index carries them all.
 */
async function readBefore() {
  const urls = new Set()
  for (const key of (await caches.keys()).filter((k) => isOurs(k) && k !== VERSION)) {
    for (const { url } of await (await caches.open(key)).keys()) {
      if (url.startsWith(inScope('content/')) && !url.endsWith('/folio.json')) urls.add(url)
    }
  }
  for (const path of SHELL) urls.delete(inScope(path))
  return [...urls]
}

/** Fill this build's cache. All of it, or it throws. */
async function prepare() {
  const cache = await caches.open(VERSION)
  // no-cache: ask the server, or a page the browser kept from the last build
  // could be taken for this one's.
  const get = (url) => fetch(url, { cache: 'no-cache' })
  await Promise.all(SHELL.map(async (path) => {
    const res = await get(inScope(path))
    if (!res.ok) throw new Error(`${path}: ${res.status}`)
    if (path === './' && !(await isThisBuild(res.clone()))) throw new Error('the page is from another build')
    await cache.put(inScope(path), res)
  }))
  // Fetched again rather than copied: old notes may not suit new scripts.
  await Promise.all((await readBefore()).map(async (url) => {
    const res = await get(url)
    if (res.ok) await cache.put(url, res)
    else if (res.status !== 404) throw new Error(`${url}: ${res.status}`) // 404: taken out of the museum
  }))
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      try {
        await prepare()
      } catch (err) {
        // The browser keeps the worker and the cache it had, and tries this one
        // again at the next visit.
        await caches.delete(VERSION)
        throw err
      }
      await self.skipWaiting()
    })(),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      // Claim first: a request the old worker still answered would open its
      // cache again, and leave it behind.
      await self.clients.claim()
      const keys = await caches.keys()
      await Promise.all(keys.filter((k) => isOurs(k) && k !== VERSION).map((k) => caches.delete(k)))
    })(),
  )
})

/**
 * Every address in scope is the same page, so one copy is kept, and only if it
 * belongs with the scripts beside it: after a deploy the network already sends
 * the next build's page, while this worker still holds the last one's files.
 * The install stored it; this puts it back if the browser cleared the cache.
 */
async function keepPage(cache, page) {
  if (await isThisBuild(page.clone())) await cache.put(self.registration.scope, page)
}

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return // fonts etc. stay browser-managed

  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        const cache = await caches.open(VERSION)
        try {
          const fresh = await fetch(request)
          if (fresh.ok) keepPage(cache, fresh.clone()).catch(() => {})
          return fresh
        } catch {
          return (await cache.match(self.registration.scope)) ?? Response.error()
        }
      })(),
    )
    return
  }

  event.respondWith(
    (async () => {
      const cache = await caches.open(VERSION)
      const hit = await cache.match(request)
      const refresh = fetch(request)
        .then((fresh) => {
          if (fresh.ok) cache.put(request, fresh.clone())
          return fresh
        })
        .catch(() => undefined)
      return hit ?? (await refresh) ?? Response.error()
    })(),
  )
})
