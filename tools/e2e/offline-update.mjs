// A deploy, seen from a phone: does folio still open without a network?
//
// It needs what the rest of the suite does not have: two builds whose file
// names differ, a server that changes from one to the other, and a network
// that is really gone. Emulating "offline" reaches a page and not its service
// worker, so here the server hangs up on everybody instead. Every site is a
// fresh origin, so the first visit is a first visit.
import { execFileSync } from 'node:child_process'
import { appendFileSync, copyFileSync, cpSync, createReadStream, existsSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { extname, join } from 'node:path'

const ROOT = new URL('../..', import.meta.url).pathname
const NOTE = 'content/packs/math-xii-2026/concepts/matrices.md'
const CONCEPT = '#/pack/math-xii-2026/concept/matrices'

/**
 * `preview` as the build called `tag` would ship it: scripts under a name of
 * their own, which is what hashed assets amount to; a mark in the page and in
 * one note; and the worker stamped for exactly these files.
 */
function buildOf(preview, tag, mime) {
  const dir = mkdtempSync(join(tmpdir(), 'folio-preview-'))
  cpSync(preview, dir, { recursive: true })
  renameSync(join(dir, 'src'), join(dir, `assets-${tag}`))
  const page = join(dir, 'index.html')
  const html = readFileSync(page, 'utf8').replaceAll('"/src/', `"/assets-${tag}/`).replace('<head>', `<head><meta name="build" content="${tag}">`)
  if (!html.includes(`/assets-${tag}/main.js`)) throw new Error('the page does not load the renamed scripts')
  writeFileSync(page, html)
  appendFileSync(join(dir, NOTE), `\n\nNoteOfBuild-${tag}\n`)
  copyFileSync(join(ROOT, 'public/sw.js'), join(dir, 'sw.js'))
  execFileSync(process.execPath, [join(ROOT, 'tools/stamp-sw.mjs'), dir])
  return { tag, dir, mime, cache: /const VERSION = '([^']+)'/.exec(readFileSync(join(dir, 'sw.js'), 'utf8'))[1] }
}

/** One origin that serves whichever build is deployed, or nobody at all. */
async function site(first) {
  const state = { build: first, down: false, broken: '', refused: 0 }
  const server = createServer((req, res) => {
    if (state.down) { req.socket.destroy(); return }
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname)
    const file = join(state.build.dir, path === '/' ? 'index.html' : path)
    if (state.broken && path === state.broken) { state.refused++; res.writeHead(503); res.end(); return }
    if (!existsSync(file)) { res.writeHead(404); res.end('gone'); return }
    res.writeHead(200, { 'content-type': state.build.mime[extname(file)] ?? 'application/octet-stream' })
    createReadStream(file).pipe(res)
  })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  return {
    state,
    origin: `http://127.0.0.1:${server.address().port}`,
    unplug() { state.down = true; server.closeAllConnections() },
    plug() { state.down = false },
    close() { server.closeAllConnections(); server.close() },
  }
}

const TODAY = '!!document.querySelector(".today-due")'

/** What a tab shows, and which build its page and its scripts came from. */
const SEEN = `JSON.stringify({
  build: document.querySelector('meta[name=build]')?.content ?? null,
  scripts: [...new Set(performance.getEntriesByType('resource').map((r) => /\\/assets-(\\w+)\\//.exec(r.name)?.[1]).filter(Boolean))].join(),
})`

/**
 * @param {{ browser: { newPage(): Promise<any> }, check: (name: string, fn: () => Promise<string>) => Promise<void>, preview: string, mime: Record<string, string> }} o
 */
export async function offlineAfterUpdate({ browser, check, preview, mime }) {
  const builds = {}
  const opened = []
  const sites = []
  const assert = (cond, msg) => { if (!cond) throw new Error(msg) }

  const tab = async (on, hash, ready, label) => {
    const page = await browser.newPage()
    opened.push(page)
    await page.goto(`${on.origin}/${hash}`)
    await page.waitFor(`location.origin === ${JSON.stringify(on.origin)} && ${ready}`, { label })
    return page
  }
  const opensOffline = async (on, build, label) => {
    const page = await tab(on, '#/', TODAY, label)
    const seen = JSON.parse(await page.evaluate(SEEN))
    assert(seen.build === build && seen.scripts === build, `${label}: expected page and scripts of build ${build}, got ${JSON.stringify(seen)}`)
    return page
  }
  /** Until the worker of `build` is in charge and nothing is on its way. */
  const inCharge = (page, build) => page.waitFor(`(async () => {
    // The cache first, the workers after: a worker still filling its cache has
    // one, and is then seen installing.
    if (!await caches.has(${JSON.stringify(build.cache)})) return false
    const reg = await navigator.serviceWorker.getRegistration()
    return !!navigator.serviceWorker.controller && !reg.installing && !reg.waiting && reg.active?.state === 'activated'
  })()`, { label: `the worker of build ${build.tag} in charge` })
  // Chrome looks for a new worker a second or more after a navigation, later
  // while the old one is busy. Asked for here, so that the check need not wait.
  const lookForUpdate = (page) => page.evaluate('navigator.serviceWorker.getRegistration().then((r) => r.update()).then(() => 1, () => 0)')
  const closeAll = async () => { for (const p of opened.splice(0)) await p.close() }
  const start = async () => { const s = await site(builds.a); sites.push(s); return s }

  try {
    for (const tag of ['a', 'b']) builds[tag] = buildOf(preview, tag, mime)

    await check('offline after the very first visit (specs/050)', async () => {
      const on = await start()
      await inCharge(await tab(on, '#/', TODAY, 'first visit'), builds.a)
      await closeAll()
      on.unplug()
      await opensOffline(on, 'a', 'the start page, offline after one visit')
      return 'one visit, network gone, new tab: Today renders'
    })
    await closeAll()

    await check('offline after an update: the new build opens, whole, with the notes already read (specs/050)', async () => {
      const on = await start()
      const old = await tab(on, CONCEPT, 'document.body.textContent.includes("NoteOfBuild-a")', 'a note read in build a')
      await inCharge(old, builds.a)
      await old.goto(`${on.origin}/?again=1${CONCEPT}`)
      await old.waitFor('location.search === "?again=1" && document.body.textContent.includes("NoteOfBuild-a")', { label: 'the note read again, with the worker in charge' })
      await old.evaluate('caches.open("neighbour-v1").then((c) => c.put("/theirs", new Response("x")))')

      on.state.build = builds.b
      const fresh = await tab(on, '#/', TODAY, 'a visit after the deploy')
      await lookForUpdate(fresh)
      await inCharge(fresh, builds.b)
      // The tab left open since before the deploy still runs the old scripts.
      await old.evaluate('location.hash = "#/halls"')
      await old.waitFor('!!document.querySelector(".pack-card")', { label: 'the old tab, still walking about' })
      const neighbour = await old.evaluate('caches.has("neighbour-v1")')
      const kept = JSON.parse(await fresh.evaluate(`caches.keys().then((ks) => JSON.stringify(ks.filter((k) => k.startsWith('folio-sw-'))))`))
      await closeAll()

      on.unplug()
      await opensOffline(on, 'b', 'the start page, offline after the update')
      await tab(on, CONCEPT, 'document.body.textContent.includes("NoteOfBuild-b")', 'the note read before the update, offline')
      assert(neighbour, 'the cache of another site on this origin was deleted')
      return 'deploy, worker updated, all tabs closed, network gone: build b opens, and the note is there' + (kept.length > 1 ? ` (caches left: ${kept})` : '')
    })
    await closeAll()

    await check('offline after an update that broke off: the old build still opens (specs/050)', async () => {
      const on = await start()
      await inCharge(await tab(on, '#/', TODAY, 'first visit'), builds.a)
      // One file of the new build fails: one the page itself does not need.
      on.state.build = builds.b
      on.state.broken = '/icon-512.png'
      const page = await tab(on, '#/', TODAY, 'a visit during a broken deploy')
      await lookForUpdate(page)
      for (let i = 0; !on.state.refused && i < 150; i++) await new Promise((r) => setTimeout(r, 100))
      assert(on.state.refused, 'the broken file was never asked for: no update was tried')
      await page.waitFor(`(async () => {
        const left = (await caches.keys()).join()
        const reg = await navigator.serviceWorker.getRegistration()
        return left === ${JSON.stringify(builds.a.cache)} && !reg.installing && !reg.waiting
      })()`, { label: 'the broken update dropped, with its cache' })
      await closeAll()
      on.unplug()
      await opensOffline(on, 'a', 'the start page, offline after a broken update')
      return 'one file refused: the update is dropped, build a opens offline'
    })
  } finally {
    await closeAll()
    for (const s of sites) s.close()
    for (const b of Object.values(builds)) rmSync(b.dir, { recursive: true, force: true })
  }
}
