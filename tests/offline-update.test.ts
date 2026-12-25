// An update may never leave the reader without a museum (specs/050): the
// worker's install, activate and page rules, run for real in a vm, and the
// list tools/stamp-sw.mjs writes into it. The whole path, in a browser with
// the network gone, is in tools/e2e/offline-update.mjs.

import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { createContext, runInContext } from 'node:vm'

const ROOT = new URL('..', import.meta.url).pathname
const SCOPE = 'https://pages.test/folio/'
const NEW = 'folio-sw-new'
const OLD = 'folio-sw-old'
const NOTE = `${SCOPE}content/packs/p/concepts/a.md`
const page = (build: string) => `<link href="https://fonts.test/x"><link rel="icon" href="/folio/icon.svg"><script src="/folio/assets/${build}.js"></script>`

const SOURCE = readFileSync(join(ROOT, 'public/sw.js'), 'utf8')
  .replace("const VERSION = 'folio-sw-v1'", `const VERSION = '${NEW}'`)
  .replace("const SHELL = ['./']", "const SHELL = ['./', 'assets/new.js', 'icon.svg', 'content/catalog.json']")

/** What the server has: a body, or a status. Anything else is not there. */
type Server = Record<string, string | number>
const DEPLOYED: Server = {
  [SCOPE]: page('new'),
  [`${SCOPE}assets/new.js`]: 'new()',
  [`${SCOPE}icon.svg`]: '<svg/>',
  [`${SCOPE}content/catalog.json`]: '{}',
}

function worker(server: Server | 'offline', kept: Record<string, Record<string, string>> = {}) {
  const stores = new Map(Object.entries(kept).map(([k, v]) => [k, new Map(Object.entries(v))]))
  const asked: { url: string; cache?: string }[] = []
  const did: string[] = []
  const handlers = new Map<string, (event: unknown) => void>()
  const href = (r: string | { url: string }) => (typeof r === 'string' ? r : r.url)
  const caches = {
    keys: async () => [...stores.keys()],
    delete: async (k: string) => stores.delete(k),
    open: async (k: string) => {
      const store = stores.get(k) ?? new Map<string, string>()
      stores.set(k, store)
      return {
        keys: async () => [...store.keys()].map((url) => ({ url })),
        match: async (r: string | { url: string }) => {
          const body = store.get(href(r))
          return body === undefined ? undefined : new Response(body)
        },
        put: async (r: string | { url: string }, res: Response) => { store.set(href(r), await res.text()) },
      }
    },
  }
  const fetch = async (r: string | { url: string }, init?: { cache?: string }) => {
    const url = href(r)
    asked.push({ url, cache: init?.cache })
    if (server === 'offline') throw new TypeError('Failed to fetch')
    const has = server[url.split('?')[0]] ?? 404
    return typeof has === 'number' ? new Response('', { status: has }) : new Response(has)
  }
  const self = {
    location: { origin: new URL(SCOPE).origin },
    registration: { scope: SCOPE },
    addEventListener: (type: string, fn: (event: unknown) => void) => handlers.set(type, fn),
    skipWaiting: async () => { did.push('took over') },
    clients: { claim: async () => { did.push(`claimed beside ${[...stores.keys()]}`) } },
  }
  runInContext(SOURCE, createContext({ self, caches, fetch, Response, URL }))
  return {
    stores, asked, did,
    async run(type: 'install' | 'activate') {
      let work: Promise<unknown> | undefined
      handlers.get(type)!({ waitUntil: (p: Promise<unknown>) => { work = p } })
      assert.ok(work, `${type} makes the browser wait for its work`)
      await work
    },
    async visit(url = SCOPE) {
      let answer: Promise<Response> | undefined
      handlers.get('fetch')!({ request: { url, method: 'GET', mode: 'navigate' }, respondWith: (p: Promise<Response>) => { answer = p } })
      const res = await answer!
      const text = await res.text()
      await new Promise((go) => { setTimeout(go, 20) }) // what is stored on the side
      return { type: res.type, text }
    },
  }
}

const read = { [OLD]: { [SCOPE]: page('old'), [`${SCOPE}assets/old.js`]: 'old()', [NOTE]: 'old note' } }

test('the new worker takes over only once it has everything that opens the app', async () => {
  const w = worker(DEPLOYED, read)
  await w.run('install')
  assert.deepEqual([...w.stores.get(NEW)!.keys()].sort(), Object.keys(DEPLOYED).sort())
  assert.deepEqual(w.did, ['took over'])
  assert.ok(w.asked.every((a) => a.cache === 'no-cache'), 'a page the browser kept from the last build must not pass for this one')
  assert.ok(w.stores.has(OLD), 'the old cache stays until activate')
})

for (const [what, server] of Object.entries({
  'a script that is not there yet': { ...DEPLOYED, [`${SCOPE}assets/new.js`]: 404 },
  'a list that fails': { ...DEPLOYED, [`${SCOPE}content/catalog.json`]: 503 },
  'the page of another build': { ...DEPLOYED, [SCOPE]: page('other') },
  'a note that fails': { ...DEPLOYED, [NOTE]: 500 },
  'no network': 'offline' as const,
})) {
  test(`${what} calls the update off, and the old cache is untouched`, async () => {
    const w = worker(server, read)
    await assert.rejects(w.run('install'))
    assert.deepEqual(w.did, [], 'it did not take over')
    assert.deepEqual([...w.stores.keys()], [OLD], 'nothing half-filled is left')
    assert.equal(w.stores.get(OLD)!.size, 3)
  })
}

test('what was read before comes along in its new version; old scripts and removed notes do not', async () => {
  const gone = `${SCOPE}content/packs/p/concepts/gone.md`
  const w = worker({ ...DEPLOYED, [NOTE]: 'new note' }, { [OLD]: { ...read[OLD], [gone]: 'x', [`${SCOPE}content/catalog.json`]: 'x', [`${SCOPE}content/packs/p/folio.json`]: '{}' }, 'neighbour-v1': { [`${SCOPE}content/theirs`]: 'x' } })
  await w.run('install')
  const kept = w.stores.get(NEW)!
  assert.equal(kept.get(NOTE), 'new note')
  assert.equal(kept.has(gone), false)
  assert.equal(kept.has(`${SCOPE}assets/old.js`), false)
  const asked = w.asked.map((a) => a.url)
  assert.deepEqual([...asked].sort(), [...new Set(asked)].sort(), 'nothing is fetched twice')
  assert.equal(asked.includes(`${SCOPE}assets/old.js`), false, 'an old script was asked for')
  assert.equal(asked.some((url) => url.endsWith('folio.json')), false, 'the index has what these say')
  assert.equal(w.asked.some((a) => a.url.endsWith('theirs')), false, 'the cache of another site was read')
})

test('activate deletes our older caches and nobody else’s', async () => {
  const w = worker(DEPLOYED, { ...read, [NEW]: {}, 'neighbour-v1': {} })
  await w.run('activate')
  assert.deepEqual([...w.stores.keys()], [NEW, 'neighbour-v1'])
  assert.deepEqual(w.did, [`claimed beside ${OLD},${NEW},neighbour-v1`], 'open tabs change over before the old cache goes')
})

test('the page of a later build is shown, but never kept beside these scripts', async () => {
  const kept = { [NEW]: { [SCOPE]: page('new') } }
  const w = worker({ [SCOPE]: page('later') }, kept)
  assert.equal((await w.visit()).text, page('later'))
  assert.equal(w.stores.get(NEW)!.get(SCOPE), page('new'))
  assert.equal((await worker('offline', kept).visit(`${SCOPE}?from=home`)).text, page('new'), 'any address opens the one page')
})

test('a cache the browser has cleared gets its page back; an error page never does', async () => {
  const w = worker(DEPLOYED)
  await w.visit(`${SCOPE}?x=1`)
  assert.deepEqual([...w.stores.get(NEW)!], [[SCOPE, page('new')]])
  const down = worker({ [SCOPE]: 503 })
  await down.visit()
  assert.equal(down.stores.get(NEW)!.size, 0)
  assert.equal((await worker('offline').visit()).type, 'error')
})

test('the stamp lists what opens the app, and a changed worker gets a cache of its own', () => {
  const dir = mkdtempSync(join(tmpdir(), 'folio-sw-'))
  const stamped = (sw: string) => {
    writeFileSync(join(dir, 'sw.js'), sw)
    const res = spawnSync(process.execPath, [join(ROOT, 'tools/stamp-sw.mjs'), dir], { encoding: 'utf8' })
    const out = readFileSync(join(dir, 'sw.js'), 'utf8')
    return { code: res.status, version: /VERSION = '(.*)'/.exec(out)?.[1], shell: JSON.parse(/^const SHELL = (\[".*\])$/m.exec(out)?.[1] ?? 'null') }
  }
  try {
    for (const f of ['index.html', 'favicon.svg', 'assets/app.js', 'content/catalog.json', 'content/index.json', 'content/search.json', 'content/packs/p/folio.json', 'content/packs/p/concepts/a.md', 'content/packs/p/sessions/s.json']) {
      mkdirSync(dirname(join(dir, f)), { recursive: true })
      writeFileSync(join(dir, f), f)
    }
    const source = readFileSync(join(ROOT, 'public/sw.js'), 'utf8')
    const first = stamped(source)
    assert.deepEqual(first.shell, ['./', 'assets/app.js', 'content/catalog.json', 'content/index.json', 'favicon.svg'])
    assert.equal(stamped(source).version, first.version)
    assert.notEqual(stamped(`${source}\n// changed`).version, first.version, 'it would fill the cache of the worker still running')
    assert.equal(stamped(source.replace("const SHELL = ['./']", 'const SHELL = []')).code, 1, 'no list, no build')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
