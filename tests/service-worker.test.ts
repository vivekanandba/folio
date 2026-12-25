// The service worker's answers, run for real: public/sw.js in a vm with a
// cache, a network and Node's own Response (specs/049).
//
// Why a stream may not be the answer: Chrome can collect a streamed response
// while its body is still going out, and the page then loses a module it had
// in the cache. That needs a browser and a badly timed collection, so what is
// asserted here is the rule that removes it.

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { createContext, runInContext } from 'node:vm'

const SOURCE = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8')
const ORIGIN = 'https://folio.test'

type Req = { url: string; method: string; mode: string }
type Net = (request: Req) => Promise<Response>

/** The worker, with `cached` already stored and `net` as its network. */
function worker(cached: Record<string, Response>, net: Net) {
  const store = new Map(Object.entries(cached))
  const handlers = new Map<string, (event: unknown) => void>()
  const cache = {
    match: async (r: Req | string) => store.get(typeof r === 'string' ? r : r.url),
    // As a real cache does: a partial answer is refused, and a body that breaks
    // off stores nothing. Marked as handled, since the worker does not wait.
    put(r: Req, res: Response) {
      const done = (async () => {
        if (res.status === 206) throw new TypeError('Partial response')
        store.set(r.url, new Response(await res.blob(), { status: res.status, headers: res.headers }))
      })()
      done.catch(() => {})
      return done
    },
  }
  const self = {
    location: { origin: ORIGIN },
    registration: { scope: `${ORIGIN}/` },
    addEventListener: (type: string, fn: (event: unknown) => void) => handlers.set(type, fn),
  }
  runInContext(SOURCE, createContext({ self, caches: { open: async () => cache }, fetch: net, Response, URL }))
  return {
    store,
    ask(path: string, mode = 'cors'): Promise<Response> {
      let answer: Promise<Response> | undefined
      handlers.get('fetch')!({
        request: { url: ORIGIN + path, method: 'GET', mode },
        respondWith: (p: Promise<Response>) => { answer = p },
      })
      assert.ok(answer, 'the worker answered')
      return answer
    },
  }
}

const js = (body: string) => new Response(body, { status: 200, statusText: 'As sent', headers: { 'content-type': 'text/javascript', 'x-kept': 'yes' } })
const offline: Net = async () => { throw new TypeError('Failed to fetch') }

/** Let what the worker does not wait for, the storing, run out. */
const settled = () => new Promise((go) => { setTimeout(go, 20) })

/** Read to its end by the worker, and not the response the page is given. */
function handedOverWhole(source: Response, answer: Response) {
  assert.notEqual(answer, source, 'the stream itself was the answer')
  assert.equal(source.bodyUsed, true, 'the body was read before answering')
}

test('a file from the cache is answered whole, not as an open stream', async () => {
  const hit = js('export const a = 1')
  const answer = await worker({ [`${ORIGIN}/src/a.js`]: hit }, offline).ask('/src/a.js')
  handedOverWhole(hit, answer)
  assert.equal(answer.status, 200)
  assert.equal(answer.statusText, 'As sent')
  assert.equal(answer.headers.get('content-type'), 'text/javascript', 'a module without its type is refused')
  assert.equal(answer.headers.get('x-kept'), 'yes', 'the other headers survive too')
  assert.equal(await answer.text(), 'export const a = 1')
})

test('a file from the network is answered whole, and kept for next time', async () => {
  const fresh = js('export const b = 2')
  const w = worker({}, async () => fresh)
  const answer = await w.ask('/src/b.js')
  handedOverWhole(fresh, answer)
  assert.equal(await answer.text(), 'export const b = 2')
  await settled()
  assert.equal(await w.store.get(`${ORIGIN}/src/b.js`)?.text(), 'export const b = 2')
})

test('a page is answered whole, online and offline', async () => {
  const fresh = new Response('<p>new</p>', { headers: { 'content-type': 'text/html' } })
  const online = await worker({}, async () => fresh).ask('/', 'navigate')
  handedOverWhole(fresh, online)
  assert.equal(await online.text(), '<p>new</p>')

  const kept = new Response('<p>kept</p>', { headers: { 'content-type': 'text/html' } })
  const cached = await worker({ [`${ORIGIN}/`]: kept }, offline).ask('/never-seen', 'navigate')
  handedOverWhole(kept, cached)
  assert.equal(await cached.text(), '<p>kept</p>')
})

test('a redirect and an error go back untouched', async () => {
  // What fetch() gives a navigation that is redirected: status 0, which the
  // Response constructor refuses. Rebuilding it would send the reader to the
  // offline page instead of where the server pointed.
  const redirect = { ok: false, status: 0, type: 'opaqueredirect' } as Response
  assert.equal(await worker({}, async () => redirect).ask('/content', 'navigate'), redirect)
  const missing = new Response('nope', { status: 404 })
  assert.equal(await worker({}, async () => missing).ask('/src/gone.js'), missing)
})

test('an error page is not kept, for a file or for a page', async () => {
  const w = worker({}, async () => new Response('down', { status: 503 }))
  await w.ask('/src/d.js')
  await w.ask('/', 'navigate')
  await settled()
  assert.deepEqual([...w.store.keys()], [], 'replayed offline, it would stand in for the museum')
})

test('an empty answer and a partial one keep their status', async () => {
  // 204 may not carry a body at all, not even an empty one.
  const none = await worker({}, async () => new Response(null, { status: 204 })).ask('/ping')
  assert.equal(none.status, 204)
  assert.equal(none.body, null)
  const part = await worker({}, async () => new Response('half', { status: 206 })).ask('/clip')
  assert.equal(part.status, 206, 'a part passed off as the whole is a corrupt file')
  assert.equal(await part.text(), 'half')
})

test('a page cut off halfway falls back to the kept one', async () => {
  const cut = new Response(new ReadableStream({
    start(c) { c.enqueue(new TextEncoder().encode('<p>ne')) },
    pull(c) { c.error(new TypeError('network error')) },
  }))
  const kept = new Response('<p>kept</p>')
  const answer = await worker({ [`${ORIGIN}/`]: kept }, async () => cut).ask('/', 'navigate')
  assert.equal(await answer.text(), '<p>kept</p>')
})

test('nothing cached and no network is a network error, not a throw', async () => {
  assert.equal((await worker({}, offline).ask('/src/c.js')).type, 'error')
})
