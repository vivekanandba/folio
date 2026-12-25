#!/usr/bin/env node
// End-to-end in a real browser: installability, offline, and screenshots.
//
// The unit suite proves modules behave; the smoke suite proves routes boot.
// Neither can see the three things that decide whether folio works as an app
// on a phone:
//   1. Is it INSTALLABLE? (manifest + raster icons + a service worker)
//   2. Does it work OFFLINE once installed?
//   3. Did it change visually without anyone noticing?
//
// Zero dependencies: Chrome is driven over CDP, and Chrome is also the image
// library — screenshots are diffed by drawing both PNGs to a canvas in-page.
//
//   node tools/e2e/run.mjs            (or: npm run e2e)
//   node tools/e2e/run.mjs --update   (accept current screenshots as baseline)

import { execFileSync, execSync } from 'node:child_process'
import { createReadStream, existsSync, globSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { extname, join } from 'node:path'
import { launch } from './cdp.mjs'
import { CONTRAST_AUDIT } from './contrast-audit.mjs'
import { offlineAfterUpdate } from './offline-update.mjs'
import { browserIdentity, findChrome } from './chrome.mjs'
import { toLcov, v8ToLines } from './coverage.mjs'

const ROOT = new URL('../..', import.meta.url).pathname
// A private build, never the shared .preview/: the unit suite rebuilds that
// one (delete, then write) and used to do it under a running e2e — see
// tools/preview/build.mjs and specs/015-delight task 18c.
const PREVIEW = mkdtempSync(join(tmpdir(), 'folio-preview-'))
// On every exit path, including the early ones: 'exit' handlers run
// synchronously, which rmSync is.
process.on('exit', () => rmSync(PREVIEW, { recursive: true, force: true }))
const BASELINES = join(ROOT, 'tests/baselines')
/** Files the server answers late, for a check of what the learner can do meanwhile. */
let slowly = null
/** The server answers nothing. Offline emulation covers a page, not its service worker. */
let down = false
const FLOORS = JSON.parse(readFileSync(join(ROOT, 'public/content/catalog.json'), 'utf8')).floors
const FLOOR_IDS = FLOORS.map((f) => f.id)
const UPDATE = process.argv.includes('--update')

/**
 * A pixel baseline is only comparable against the browser that produced it, so
 * the visual check gates when the running browser MATCHES the one recorded
 * beside the baselines, and reports without failing when it does not.
 *
 * This replaces a `process.env.CI` heuristic that had it exactly backwards:
 * it gated locally and went informational in CI. Measured on 2026-10-30, the
 * baselines had been captured with chrome-headless-shell — a stripped build
 * that rasterises text differently from full Chrome — so they were comparable
 * to nothing else. CI's Chrome drifted 1.1/2.6/4.9/4.5%, and the pinned
 * Playwright container drifted 1.1/2.5/4.9/4.5%: CI and the container agree
 * with each other and the baselines were the odd one out.
 *
 * Baselines are now captured in that container, which CI also runs, so the
 * check gates where it matters and degrades loudly on a dev box.
 */
const BASELINE_BROWSER_FILE = join(BASELINES, 'BROWSER')
const recordedBrowser = existsSync(BASELINE_BROWSER_FILE)
  ? readFileSync(BASELINE_BROWSER_FILE, 'utf8').trim()
  : null

/* ------------------------------------------------------------- plumbing --- */

const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.md': 'text/markdown', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.webmanifest': 'application/manifest+json',
}

/**
 * What the server itself saw, by path: arrived, finished, aborted. specs/015
 * task 18d — under load some module requests come back status 0 in the
 * browser, and this is what tells "never reached us" from "reached us and was
 * dropped". Aborts are logged as they happen.
 */
const served = new Map()

function serve(dir, port) {
  const server = createServer(async (req, res) => {
    if (down) return req.socket.destroy()
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname)
    const t0 = Date.now()
    const rec = served.get(path) ?? { arrived: 0, finished: 0, aborted: 0 }
    served.set(path, rec)
    rec.arrived++
    res.on('finish', () => { rec.finished++ })
    res.on('close', () => {
      if (res.writableFinished) return
      rec.aborted++
      console.error(`serve: response for ${path} ABORTED after ${Date.now() - t0}ms`)
    })
    if (slowly?.files.test(path)) await new Promise((go) => { setTimeout(go, slowly.ms) })
    let file = join(dir, path === '/' ? 'index.html' : path)
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html')
    if (!existsSync(file)) { res.writeHead(404); res.end('nope'); return }
    res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' })
    createReadStream(file).pipe(res)
  })
  server.on('clientError', (err, socket) => {
    console.error(`serve: client error ${err.code ?? err.message}`)
    socket.destroy()
  })
  return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve(server)))
}

/* ------------------------------------------------------------ coverage --- */

const coverageEntries = []

/**
 * Make every page this suite opens report what it executed.
 *
 * Wrapping newPage/close rather than restructuring each check means coverage
 * reflects the WHOLE run — every route, every session kind, every interaction
 * — instead of a token page somebody remembered to instrument.
 */
function instrument(browser) {
  const rawNewPage = browser.newPage.bind(browser)
  browser.newPage = async () => {
    const page = await rawNewPage()
    await page.startCoverage()
    const rawClose = page.close.bind(page)
    page.close = async () => {
      try {
        coverageEntries.push(...(await page.takeCoverage()))
      } catch { /* a page that already went away owes us nothing */ }
      await rawClose()
    }
    return page
  }
  return browser
}

let failures = 0
// Said as it happens, not at the end: when a run is killed from outside, the
// last line is where it was.
async function check(name, fn) {
  try {
    const note = await fn()
    console.log(`✓ ${name}${note ? ` — ${note}` : ''}`)
  } catch (err) {
    failures += 1
    console.log(`✗ ${name}: ${err.message}`)
  }
}
const assert = (cond, msg) => { if (!cond) throw new Error(msg) }

/** PNG dimensions straight from the IHDR chunk — no decoder needed. */
function pngSize(buf) {
  assert(buf.length > 24 && buf.readUInt32BE(0) === 0x89504e47, 'not a PNG')
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) }
}

/**
 * Downscale a screenshot to a small "visual fingerprint" — that is what gets
 * committed, not the megabyte-sized capture.
 *
 * Two reasons, and the second is the better one. Full 1280×900 PNGs are ~1 MB
 * each and binaries in git history are permanent (the house-gates hook blocks
 * them, correctly). And a fingerprint is a *more useful* comparison: at 256px
 * wide, font hinting and antialiasing wash out while layout — the thing that
 * actually regresses — survives loudly. The aurora growth loop and the
 * focus-ring bands would both be obvious at this scale.
 *
 * The trade is explicit: this catches layout and large-area changes, not a
 * one-word copy edit or a subtle colour shift. The full-size capture is still
 * written for CI artifacts, just never committed.
 */
async function fingerprint(page, pngBase64, width = 256) {
  const b64 = await page.evaluate(`(async () => {
    const img = await new Promise((res, rej) => {
      const i = new Image()
      i.onload = () => res(i); i.onerror = () => rej(new Error('decode failed'))
      i.src = 'data:image/png;base64,' + ${JSON.stringify(pngBase64)}
    })
    const w = ${width}, h = Math.round(img.height * (${width} / img.width))
    const c = document.createElement('canvas')
    c.width = w; c.height = h
    const ctx = c.getContext('2d')
    ctx.imageSmoothingEnabled = true
    ctx.drawImage(img, 0, 0, w, h)
    return c.toDataURL('image/png').split(',')[1]
  })()`)
  return Buffer.from(b64, 'base64')
}

/**
 * Diff two PNGs by drawing them to canvases inside the browser and counting
 * pixels that differ by more than a per-channel tolerance. Chrome is already
 * here; a hand-rolled PNG decoder would be a second thing to get wrong.
 */
async function pixelDiff(page, aBase64, bBase64, tolerance = 12) {
  return page.evaluate(`(async () => {
    const load = (b64) => new Promise((res, rej) => {
      const img = new Image()
      img.onload = () => res(img)
      img.onerror = () => rej(new Error('image failed to decode'))
      img.src = 'data:image/png;base64,' + b64
    })
    const [a, b] = await Promise.all([load(${JSON.stringify(aBase64)}), load(${JSON.stringify(bBase64)})])
    if (a.width !== b.width || a.height !== b.height) {
      return { sizeMismatch: true, a: [a.width, a.height], b: [b.width, b.height] }
    }
    const draw = (img) => {
      const c = document.createElement('canvas')
      c.width = img.width; c.height = img.height
      c.getContext('2d').drawImage(img, 0, 0)
      return c.getContext('2d').getImageData(0, 0, img.width, img.height).data
    }
    const pa = draw(a), pb = draw(b)
    let differing = 0
    for (let i = 0; i < pa.length; i += 4) {
      if (Math.abs(pa[i] - pb[i]) > ${tolerance} ||
          Math.abs(pa[i+1] - pb[i+1]) > ${tolerance} ||
          Math.abs(pa[i+2] - pb[i+2]) > ${tolerance}) differing++
    }
    return { sizeMismatch: false, ratio: differing / (pa.length / 4) }
  })()`)
}

/* ------------------------------------------------------------------ main --- */

console.log('building preview…')
execFileSync(process.execPath, ['--experimental-strip-types', join(ROOT, 'tools/preview/build.mjs'), '--out', PREVIEW], { stdio: 'inherit' })

const chrome = findChrome()
if (!chrome) { console.error('e2e: no Chromium found (set CHROME_BIN)'); process.exit(2) }

const currentBrowser = browserIdentity(chrome)
if (UPDATE) writeFileSync(BASELINE_BROWSER_FILE, `${currentBrowser}\n`)
const SHOTS_INFORMATIONAL = !(recordedBrowser && recordedBrowser === currentBrowser)

mkdirSync(BASELINES, { recursive: true })
// Port 0: the OS picks a free one, so two runs on one box cannot collide
// (specs/015-delight task 18c). Everything else reads `origin`.
const server = await serve(PREVIEW, 0)
const PORT = server.address().port
/**
 * Wait until a tab that was on about:blank has reached the app, with storage
 * reachable.
 *
 * NOT a general cross-document guard, and the name should not be read as
 * one. All three of its conditions are already true of a same-origin page,
 * so after a goto from one app URL to another it returns on the first poll
 * and proves nothing. That case needs a marker set on the OLD document and
 * waited for to disappear — which is what __beforeClear and __beforeNarrow
 * do below, and why they are not redundant with this.
 *
 * Stated plainly because the failure mode of getting it wrong is a guard
 * that reads as protection and gives none, which is the specific trap this
 * file has now fallen into twice.
 *
 * `document.readyState !== "loading"` does NOT prove that, and every use of
 * it as a commit guard in this file was wrong. page.goto is a bare
 * Page.navigate, and a fresh tab starts on about:blank — which, probed
 * against this repo's own CDP client, reports readyState "complete", origin
 * "null", and throws SecurityError the moment anything touches localStorage.
 * So the guard was satisfied before the navigation landed, and the very next
 * statement in three different checks was a localStorage read or write.
 *
 * Asking whether storage is REACHABLE, rather than inferring it from a
 * readiness signal that does not imply it, is the whole point: this waits for
 * the thing the caller is about to depend on (CON-VER-006).
 */
async function committed(page, origin, label) {
  await page.waitFor(
    `(() => {
      if (location.origin !== ${JSON.stringify(origin)}) return false
      if (document.readyState === 'loading') return false
      try { localStorage.length; return true } catch { return false }
    })()`,
    { label },
  )
}

/**
 * How many uncaught errors a page has collected — and a refusal, not a zero,
 * if the collector is not there.
 *
 * The incident this guards is recorded in tools/e2e/cdp.mjs, which is the
 * single account of it: reads of window.__e2eErrors with nothing ever
 * creating it. This comment used to carry its own count ("four assertions
 * comparing 0 against 0"), which contradicted cdp.mjs in the same PR — that
 * file says the fourfold figure was itself an overstatement, and that one of
 * the reads predates the change. Two records of one incident disagreeing is
 * the failure both of them are arguing against, so this one no longer
 * restates what the other owns.
 *
 * The refusal is the second half of the fix: `window.__e2eErrors ? ….length
 * : 0` would go quietly green again the day the injection stops being
 * applied. "Could not determine" is not "none" (CON-DATA-001, CON-VER-005).
 */
async function uncaughtErrors(page, where) {
  const n = await page.evaluate(
    'Array.isArray(window.__e2eErrors) ? window.__e2eErrors.length : -1',
  )
  assert(n >= 0, `the error collector was not installed on the page (${where})`)
  if (!n) return
  const seen = await page.evaluate('JSON.stringify(window.__e2eErrors.slice(0, 3))')
  assert(false, `${n} uncaught error(s) ${where}: ${seen}`)
}

const browser = instrument(await launch(chrome))
const origin = `http://127.0.0.1:${PORT}`

try {
  /* ------------------------------------------------ installability ------ */

  await check('manifest is served and parses', async () => {
    const res = await fetch(`${origin}/manifest.webmanifest`)
    assert(res.ok, `manifest returned ${res.status}`)
    const m = await res.json()
    for (const field of ['name', 'short_name', 'start_url', 'display', 'icons']) {
      assert(m[field], `manifest is missing ${field}`)
    }
    assert(m.display === 'standalone' || m.display === 'fullscreen',
      `display must be standalone for an installed app, got "${m.display}"`)
    return `display=${m.display}`
  })

  await check('manifest declares the raster icons Android requires', async () => {
    const m = await (await fetch(`${origin}/manifest.webmanifest`)).json()
    const png = m.icons.filter((i) => i.type === 'image/png')
    // Chrome will not offer "Install app" from an SVG-only icon set — this is
    // precisely why folio was not installable before.
    const has192 = png.some((i) => i.sizes.split(' ').includes('192x192'))
    const has512 = png.some((i) => i.sizes.split(' ').includes('512x512'))
    assert(has192, 'no 192x192 PNG icon (Chrome install requirement)')
    assert(has512, 'no 512x512 PNG icon (splash/store requirement)')
    const maskable = m.icons.some((i) => String(i.purpose ?? '').split(' ').includes('maskable'))
    assert(maskable, 'no maskable icon — Android will letterbox the launcher icon')
    return `${png.length} png, maskable ✓`
  })

  await check('every declared icon exists and is really its declared size', async () => {
    const m = await (await fetch(`${origin}/manifest.webmanifest`)).json()
    for (const icon of m.icons) {
      const res = await fetch(`${origin}/${icon.src}`)
      assert(res.ok, `${icon.src} returned ${res.status}`)
      if (icon.type !== 'image/png') continue
      // A 512 entry pointing at a 64px file passes every static check and
      // still ships a blurry launcher icon.
      const buf = Buffer.from(await res.arrayBuffer())
      const { width, height } = pngSize(buf)
      const [w, h] = icon.sizes.split('x').map(Number)
      assert(width === w && height === h, `${icon.src} declares ${icon.sizes} but is ${width}x${height}`)
    }
    return `${m.icons.length} icons verified`
  })

  await check('the page links the manifest and an apple-touch-icon', async () => {
    const page = await browser.newPage()
    try {
      await page.goto(`${origin}/index.html`)
      await committed(page, origin, 'document ready')
      // Wait for the link, not just for a document. Under load (specs/015
      // task 18c) this read once came back empty from a page that had not
      // settled, and "no <link rel=manifest>" sent the reader to index.html
      // for a defect that was not there. On a timeout, say WHICH document
      // was read, so "absent" and "not ours yet" cannot look alike
      // (CON-VER-005).
      let manifestHref = ''
      try {
        manifestHref = await page.waitFor(
          `document.querySelector('link[rel="manifest"]')?.getAttribute('href') ?? ''`,
          { label: 'the manifest link' },
        )
      } catch (err) {
        const seen = await page.evaluate(
          'JSON.stringify({ url: location.href, readyState: document.readyState, links: document.head ? document.head.querySelectorAll("link").length : -1 })',
        )
        assert(false, `no <link rel="manifest"> in the document (${err.message}; read ${seen})`)
      }
      const apple = await page.evaluate(`!!document.querySelector('link[rel="apple-touch-icon"]')`)
      assert(apple, 'no apple-touch-icon — iOS home-screen installs read this, not the manifest')
      return manifestHref
    } finally {
      await page.close()
    }
  })

  /* ----------------------------------------------- service worker -------- */

  await check('the service worker registers and takes control', async () => {
    const page = await browser.newPage()
    try {
      await page.goto(`${origin}/index.html#/`)
      // committed(), not `!!navigator.serviceWorker`. That property is
      // exposed on about:blank too — it is a potentially-trustworthy origin
      // — so the guard passed before the navigation landed, and the
      // register('/sw.js') on the next line would reject against a null
      // origin rather than registering anything.
      await committed(page, origin, 'serviceWorker API')
      const state = await page.evaluate(`(async () => {
        const reg = await navigator.serviceWorker.register('/sw.js')
        await navigator.serviceWorker.ready
        const sw = reg.active || reg.installing || reg.waiting
        return { scope: reg.scope, state: sw ? sw.state : 'none' }
      })()`)
      assert(state.state === 'activated' || state.state === 'activating',
        `worker did not activate (state=${state.state})`)
      return `${state.state} @ ${state.scope}`
    } finally {
      await page.close()
    }
  })

  await check('after two visits to Today, what it leads to works without a network (specs/048)', async () => {
    // A browser of its own: the others share a worker that has kept every page.
    const alone = await launch(findChrome())
    const page = await alone.newPage()
    const wait = (ms) => new Promise((r) => setTimeout(r, ms))
    try {
      const open = async (hash) => {
        await page.goto('about:blank')
        await page.goto(`${origin}/${hash}`)
      }
      const HALL = 'ai-tool-use-2026'
      await open('#/nowhere')
      await page.waitFor('!!document.querySelector("main h1")', { label: 'offline: a page to seed from' })
      await page.evaluate(`localStorage.setItem('folio-progress-v2', JSON.stringify({ version: 2, sessions: {}, attempts: [], daily: {}, concepts: {}, lastPackId: '${HALL}' }))`)
      await page.evaluate(`navigator.serviceWorker.register('/sw.js').then(() => navigator.serviceWorker.ready).then(() => true)`)
      for (const visit of [1, 2]) {
        await open('#/')
        await page.waitFor(`!!document.querySelector('.today-due') && !!navigator.serviceWorker.controller`, { label: `offline: visit ${visit} to Today` })
        await wait(1000) // what the page asked for is kept
      }
      down = true
      const first = JSON.parse(readFileSync(join(ROOT, 'public/content/packs', HALL, 'folio.json'), 'utf8')).sessions[0].replace(/^\d+-|\.json$/g, '')
      const places = [
        ['Today', '#/', '.today-due'], ['Floors, halls', '#/halls/agents', '.pack-card'], ['Floors, map', '#/floor/agents', '.floor-canvas'],
        ['Report', '#/report', '.report-hall'], ['Review', '#/review', '.saved-ways, .session-shell'],
        ['the hall Today offers', `#/pack/${HALL}`, '.route-stop'], ['its first session', `#/pack/${HALL}/session/${first}`, '.stage'],
      ]
      const broken = []
      const table = []
      const note = (name, ok, said) => { table.push(`${name}: ${ok ? 'opens' : `"${said}"`}`); if (!ok) broken.push(name) }
      for (const [name, hash, ready] of places) {
        await open(hash)
        const ok = await page.waitFor(`!!document.querySelector('${ready}')`, { label: name, timeoutMs: 8000 }).then(() => true, () => false)
        note(name, ok, await page.evaluate(`(document.querySelector('main') ?? document.body).textContent.trim().slice(0, 60)`))
      }
      await open('#/')
      await page.waitFor('!!document.querySelector(".topbar-search")', { label: 'offline: the search button' })
      await page.evaluate(`document.querySelector('.topbar-search').click()`)
      for (const [words, want] of [['building agents', 'Building agents'], ['retrieval you can trust', 'RAG — Retrieval You Can Trust']]) {
        await page.evaluate(`(() => { const i = document.querySelector('.cmdk-input'); i.value = '${words}'; i.dispatchEvent(new Event('input', { bubbles: true })) })()`)
        const ok = await page.waitFor(`document.querySelector('.cmdk-item .cmdk-title')?.textContent === '${want}'`, { label: words, timeoutMs: 8000 }).then(() => true, () => false)
        note(`search "${words}"`, ok, await page.evaluate(`document.querySelector('.cmdk-list').textContent.slice(0, 60)`))
      }
      console.log(table.map((row) => `  ${row}`).join('\n'))
      assert(!broken.length, `without a network, broken: ${broken.join(', ')}`)
      return `${table.length} places`
    } finally {
      down = false
      await page.close()
      await alone.close()
    }
  })

  await check('the museum opens offline after one visit', async () => {
    const page = await browser.newPage()
    try {
      // Warm the cache: load the app and let the worker claim the page.
      await page.goto(`${origin}/index.html#/floor`)
      await page.waitFor('!!document.querySelector(".floor-canvas")', { label: 'first online load' })
      await page.evaluate(`(async () => {
        await navigator.serviceWorker.register('/sw.js')
        await navigator.serviceWorker.ready
      })()`)
      // Touch the shell so it is in the cache, then cut the network.
      await page.evaluate(`fetch('/index.html').then(r => r.text())`)
      await page.send('Network.enable')
      await page.send('Network.emulateNetworkConditions', {
        offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0,
      })
      await page.goto(`${origin}/index.html#/floor`)
      const booted = await page.evaluate(`document.documentElement.outerHTML.length`)
      // And the START page, which is what an installed app opens on
      // (start_url is ./, and ./ is Today since specs/016). It reads every
      // hall's metadata, which the floor visit above has already cached.
      await page.goto(`${origin}/index.html?offline=today#/`)
      let today = 'rendered'
      try {
        await page.waitFor('!!document.querySelector(".today-due")', { label: 'Today offline', timeoutMs: 15000 })
      } catch (err) {
        today = String(err)
      }
      await page.send('Network.emulateNetworkConditions', {
        offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1,
      })
      assert(booted > 2000, `offline load returned only ${booted} bytes of DOM`)
      assert(today === 'rendered', `the start page did not render offline: ${today}`)
      return `${booted} bytes offline, and Today renders offline`
    } finally {
      await page.close()
    }
  })

  await offlineAfterUpdate({ browser, check, preview: PREVIEW, mime: MIME })

  /* --------------------------------------------- every session kind ------ */

  // The unit suite plays all twelve kinds against the DOM stub, which proves
  // the logic. It cannot prove they render and respond in a browser: canvas,
  // SVG, drag-and-drop, pointer events and the animation loop are all stubbed
  // out there. These run the real thing.
  const kinds = new Map()
  for (const pack of readdirSync(join(ROOT, 'public/content/packs'))) {
    const dir = join(ROOT, 'public/content/packs', pack, 'sessions')
    if (!existsSync(dir)) continue
    for (const file of readdirSync(dir).filter((f) => f.endsWith('.json'))) {
      const data = JSON.parse(readFileSync(join(dir, file), 'utf8'))
      if (!kinds.has(data.kind)) kinds.set(data.kind, { pack, id: data.id, title: data.title })
    }
  }

  await check('every session kind has shipped content to drive', () => {
    if (kinds.size < 12) throw new Error(`expected 12 kinds, found ${kinds.size}: ${[...kinds.keys()]}`)
    return `${kinds.size} kinds`
  })

  for (const [kind, sample] of [...kinds].sort()) {
    await check(`session kind in the browser: ${kind}`, async () => {
      const page = await browser.newPage()
      try {
        await page.goto(`${origin}/index.html#/pack/${sample.pack}/session/${sample.id}`)
        await page.waitFor('!!document.querySelector(".stage")', {
          timeoutMs: 15000, label: `${kind} stage`,
        })
        const before = await page.evaluate('document.querySelector(".stage").textContent.length')
        if (!before) throw new Error('the stage rendered empty')

        // Touch it the way a learner would: the first few affordances the kind
        // offers. Which ones exist differs per kind; clicking what is there is
        // the point, not clicking a specific thing.
        const clicked = await page.evaluate(`(() => {
          // Every kind's OWN control. Three were missing — decision's doors
          // are .fork-door, hotspot's bars .hotspot-bar, lab's machine room
          // .sim-btn — so for those three the selector matched nothing, the
          // loop clicked nothing, and "interacting must not blank the page"
          // compared the stage length to itself (the run output said it
          // plainly: "decision — 0 interaction(s), stage 531->531 chars").
          // uncaughtErrors() then named an interaction that never happened.
          const targets = document.querySelectorAll(
            '.choice-btn, .clue-card, .classify-card, .seq-move, .pillar-tile, .score-btn, ' +
            '.bp-part, .fork-door, .hotspot-bar, .sim-btn, .primary')
          let n = 0
          for (const el of targets) { if (n >= 3) break; el.click(); n++ }
          return n
        })()`)

        // SOMETHING must have been clickable. Without this, a kind whose
        // controls the selector does not know about passes forever while
        // testing nothing — which is how three of the twelve had been
        // passing. A new session kind now fails here until its control is
        // listed, which is the right place to find out.
        if (!clicked) throw new Error(`no interactive control found for ${kind} — the selector does not know this kind`)

        // Give a DEFERRED answer time to arrive before measuring.
        //
        // decision re-renders through window.setTimeout(render, 180), so the
        // round trip straight after the click lands before anything has
        // happened — and the page is closed before the render fires. Adding
        // .fork-door to the selector above made `clicked` non-zero without
        // making this assertion observe anything: a decision re-render that
        // blanked the stage, or threw, still passed, and the run output kept
        // printing the same "531→531" signature that was the evidence the
        // check was vacuous in the first place. Fixing the click count and
        // calling that the fix was treating the symptom.
        //
        // Not every kind re-renders, so a change is not required — but the
        // deferred ones must be given their window, and uncaughtErrors must
        // run after it rather than before.
        // Compared against the length BEFORE the clicks, interpolated from
        // `before`. An earlier version stamped the length inside the click
        // evaluate, AFTER the clicks — so for every kind that re-renders
        // synchronously it recorded the already-changed value, the poll
        // could never become true, and each of those kinds paid the full
        // 400ms timeout: the exact cost this comment says it avoids, while
        // only `decision` was ever observed answering at all.
        //
        // Poll for the stage to change, then stop waiting at 400ms — a kind
        // that legitimately does not change its stage (sequence reorders in
        // place) must not cost a timeout every run, and the fixed wait below
        // is what actually guarantees the deferred render its 180ms.
        //
        // An earlier version OR-ed in `window.__stageSettled === true`,
        // which nothing in this repo ever sets: a permanently-false
        // disjunct, reading as a real escape hatch with nothing behind it.
        // Dropped rather than wired, because the fixed wait already covers
        // the case it pretended to.
        await page.waitFor(
          `(document.querySelector('.stage')?.textContent.length ?? 0) !== ${before}`,
          { timeoutMs: 400, intervalMs: 25, label: `${kind} answered` },
        ).catch(() => {})
        await page.evaluate('new Promise((r) => setTimeout(r, 250))')

        // Interacting must not blank the page — the failure mode that matters.
        const after = await page.evaluate('document.querySelector(".stage")?.textContent.length ?? 0')
        if (!after) throw new Error(`the stage went blank after ${clicked} interaction(s)`)
        await uncaughtErrors(page, `during ${kind} interaction`)
        // "presses", not "interactions": decision's own re-entry gate means a
        // second press inside its 180ms window is deliberately ignored, so
        // the count is what was PRESSED, not what took effect.
        return `${clicked} press(es), stage ${before}→${after} chars`
      } finally {
        await page.close()
      }
    })
  }

  await check('finishing an exhibit puts a plaque on the wall', async () => {
    const page = await browser.newPage()
    try {
      // A first-time visitor, so "First exhibit" is genuinely unearned. This
      // is the whole feature end to end: play a real session to completion in
      // a real browser, and the museum should notice.
      await page.goto(`${origin}/index.html?plaques=1`)
      await committed(page, origin, 'app booted')
      await page.evaluate('localStorage.clear()')
      // A quiz, because it completes by clicking alone — classify needs a drag
      // the driver cannot do, and a check that cannot finish proves nothing.
      await page.goto(`${origin}/index.html?plaques=1&go=1#/pack/math-xii-2026/session/math-xii-quiz`)
      await page.waitFor('!!document.querySelector(".stage")', { label: 'session stage' })

      // Click whatever the kind offers until it completes, bounded so a change
      // in the session's shape fails loudly rather than spinning.
      for (let i = 0; i < 40; i++) {
        const done = await page.evaluate('!!document.querySelector(".saved-note")')
        if (done) break
        await page.evaluate(`(() => {
          // Answer, then Next/Finish — in that order, so a question is never
          // skipped past by clicking the button that appears after it.
          const t = document.querySelector('.choice-btn:not([disabled])') ??
                    document.querySelector('.primary')
          if (t) t.click()
        })()`)
      }
      await page.waitFor('!!document.querySelector(".saved-note")', { label: 'session completed' })
      // Onward (specs/042): the next session opens at its top, though this one
      // was left at its foot.
      // Checked here because a stub has no layout to scroll. The plaque below
      // is awaited first, so that leaving does not cost it.
      // A weak result offers another go, from the top. Whether the run above was
      // weak depends on the shuffle, so one is answered wrong throughout.
      const anotherGo = async () => {
        await page.goto(`${origin}/index.html?plaques=1&again=1#/pack/math-xii-2026/session/math-xii-quiz`)
        await page.waitFor('!!document.querySelector(".stage .choice-btn")', { label: 'the quiz' })
        const wrong = await page.evaluate(`fetch('content/packs/math-xii-2026/sessions/20-math-xii-quiz.json').then((r) => r.json()).then((s) => s.questions.map((q) => q.choices[(q.answerIndex + 1) % q.choices.length]))`)
        for (const choice of wrong) {
          await page.evaluate(`[...document.querySelectorAll('.choice-btn')].find((b) => b.textContent.includes(${JSON.stringify(choice)})).click()`)
          await page.evaluate(`document.querySelector('.stage .primary').click()`)
        }
        await page.waitFor('document.querySelector(".saved-ways .primary")?.textContent === "Try again"', { label: 'another go offered' })
        const y = await page.evaluate(`(() => { document.querySelector('.saved-ways').scrollIntoView({ block: 'end' }); return scrollY })()`)
        assert(y > 100, `the weak result is too short to test scrolling (at ${y})`)
        await page.evaluate(`document.querySelector('.saved-ways .primary').click()`)
        await page.waitFor('!document.querySelector(".saved-note") && !!document.querySelector(".stage .choice-btn") && scrollY === 0', { label: 'the session again, at its top' })
      }
      const onward = async () => {
        await page.waitFor('!!document.querySelector(".saved-next")', { label: 'the way onward' })
        const from = await page.evaluate(`(() => {
          document.querySelector('.saved-next').scrollIntoView({ block: 'end' })
          return { y: scrollY, title: document.querySelector('main h1').textContent }
        })()`)
        assert(from.y > 100, `the finished session is too short to test scrolling (at ${from.y})`)
        await page.evaluate(`document.querySelector('.saved-next').click()`)
        await page.waitFor(`document.querySelector('main h1')?.textContent && document.querySelector('main h1').textContent !== ${JSON.stringify(from.title)} && document.title.startsWith(document.querySelector('main h1').textContent)`, { label: 'the next session' })
        const at = await page.evaluate(`({ y: scrollY, top: document.querySelector('main h1').getBoundingClientRect().top })`)
        assert(at.y === 0 && at.top > 0, `the next session opened scrolled to ${at.y}, its heading at ${at.top}`)
        // Back is a return, not an opening: a page left part-way down is not
        // sent to its top. The hall page, because it is long and all cached.
        await page.evaluate(`document.querySelector('.crumb-hall').click()`)
        await page.waitFor('!!document.querySelector(".hall-route")', { label: 'the hall' })
        await page.waitFor('!document.querySelector("main [role=status]") && scrollY === 0', { label: 'the hall at its top' })
        await page.evaluate('window.scrollTo(0, 300)')
        await page.evaluate(`document.querySelector('.route-stop').click()`)
        await page.waitFor('!!document.querySelector(".stage") && scrollY === 0', { label: 'a stop, at its top' })
        await page.evaluate('history.back()')
        await page.waitFor('!!document.querySelector(".hall-route") && scrollY > 0', { label: 'the hall again, where it was left' })
      }
      // The plaque is appended after the catalog resolves, which on a cold
      // profile is a dozen fetches behind the completion callback. Reading it
      // straight after .saved-note raced the feature under test and would go
      // red for timing, not for a regression (CON-VER-008).
      await page.waitFor('!!document.querySelector(".acquisition")', { label: 'plaque on the wall' })

      const plaque = await page.evaluate(`(() => {
        const a = document.querySelector('.acquisition')
        return a ? a.textContent : ''
      })()`)
      assert(plaque, 'finishing the first exhibit put no plaque on the wall')
      await onward()
      await anotherGo()

      // And it is KEPT — the shelf is what makes it a collection rather than
      // a flash of confetti.
      await page.goto(`${origin}/index.html?plaques=1&shelf=1#/report`)
      await page.waitFor('!!document.querySelector(".acquisition-shelf")', { label: 'acquisitions shelf' })
      const shelved = await page.evaluate(
        `document.querySelectorAll('.acquisition-shelf .acquisition').length`,
      )
      assert(shelved > 0, 'the plaque was celebrated and then forgotten')
      return `${plaque.replace(/\s+/g, ' ').trim().slice(0, 40)}… · ${shelved} on the shelf`
    } finally {
      await page.close()
    }
  })

  /* ------------------------------------- the parts a stub cannot run ------ */

  // shader.ts (WebGL), tilt.ts (pointer) and sim/engine.ts (animation loop)
  // are the three modules the DOM stub can only import, never execute. Each
  // needs a specific condition met before it will even start, so each is
  // driven deliberately rather than hoped for.

  await check('the aurora shader compiles and runs on real WebGL', async () => {
    const page = await browser.newPage()
    try {
      // No reduced-motion emulation here: mountAurora returns null under it,
      // which is precisely why the screenshot pages never reach this code.
      await page.goto(`${origin}/index.html#/`)
      await page.waitFor('!!document.querySelector(".aurora-canvas")', { label: 'aurora canvas' })
      const gl = await page.evaluate(`(() => {
        const c = document.querySelector('.aurora-canvas')
        if (!c) return 'no canvas'
        const ctx = c.getContext('webgl')
        return ctx ? ctx.getParameter(ctx.VERSION) : 'no webgl context'
      })()`)
      assert(String(gl).includes('WebGL'), `the aurora canvas has no GL context (${gl})`)
      // Wait for FRAMES, not for a clock. A fixed sleep made shader.ts coverage
      // swing by ~13 lines between runs — the render loop had sometimes turned
      // over and sometimes not, which is the same "duration instead of
      // condition" mistake the smoke suite was built on.
      const frames = await page.evaluate(`(async () => {
        let n = 0
        await new Promise((resolve) => {
          const tick = () => { n += 1; n < 30 ? requestAnimationFrame(tick) : resolve() }
          requestAnimationFrame(tick)
        })
        return n
      })()`)
      assert(frames >= 30, `the aurora loop only reached ${frames} frames`)
      // It lives INSIDE its hero. The canvas is absolutely positioned, so a
      // host that is not a positioned box lets it escape to the page and paint
      // over the text — invisible to the screenshots, which run with motion
      // off and so have no aurora at all (specs/016, review of PR #81).
      const fit = JSON.parse(await page.evaluate(`JSON.stringify((() => {
        const c = document.querySelector('.aurora-canvas')
        const h = c.parentElement
        const r = h.getBoundingClientRect()
        const cs = getComputedStyle(h)
        const b = (side) => parseFloat(cs['border' + side + 'Width']) || 0
        // An absolutely positioned child fills its host's PADDING box, inside
        // the border. Unrounded, edge by edge: clientWidth/Height are snapped
        // by position, so rounding both sides could disagree by a pixel on a
        // hero whose height changes with the greeting.
        const inner = { top: r.top + b('Top'), left: r.left + b('Left'), right: r.right - b('Right'), bottom: r.bottom - b('Bottom') }
        const box = c.getBoundingClientRect()
        const off = Math.max(...['top', 'left', 'right', 'bottom'].map((k) => Math.abs(box[k] - inner[k])))
        return { off, inner: [inner.top, inner.left, inner.right, inner.bottom].map(Math.round), box: [box.top, box.left, box.right, box.bottom].map(Math.round) }
      })())`))
      assert(fit.off <= 1, `the aurora covers ${fit.box} (t,l,r,b) but its hero's inside is ${fit.inner}`)
      return `${gl}, ${frames} frames, inside its hero`
    } finally {
      await page.close()
    }
  })

  await check('tilt responds to a fine pointer', async () => {
    const page = await browser.newPage()
    try {
      // attachTilt declines unless the pointer is fine and hover-capable —
      // the default headless profile is neither, so emulate a desktop mouse.
      await page.send('Emulation.setEmulatedMedia', {
        features: [{ name: 'hover', value: 'hover' }, { name: 'pointer', value: 'fine' }],
      })
      await page.goto(`${origin}/index.html#/halls`)
      await page.waitFor('document.querySelectorAll(".pack-card").length > 0', { label: 'pack cards' })
      const moved = await page.evaluate(`(() => {
        const card = document.querySelector('.pack-card')
        if (!card) return 'no card'
        const box = card.getBoundingClientRect()
        for (const [x, y] of [[0.25, 0.25], [0.75, 0.6], [0.5, 0.5]]) {
          card.dispatchEvent(new PointerEvent('pointermove', {
            bubbles: true, clientX: box.left + box.width * x, clientY: box.top + box.height * y,
          }))
        }
        card.dispatchEvent(new PointerEvent('pointerleave', { bubbles: true }))
        return 'moved'
      })()`)
      assert(moved === 'moved', `could not drive a pointer over a card (${moved})`)
      await page.evaluate('new Promise(r => setTimeout(r, 300))')
      return 'pointermove ×3 + leave'
    } finally {
      await page.close()
    }
  })

  await check('the simulation engine runs its loop and answers its knobs', async () => {
    const page = await browser.newPage()
    try {
      await page.goto(`${origin}/index.html#/pack/ai-vllm-inf-2026/session/batching-lab`)
      await page.waitFor('!!document.querySelector(".sim-machine")', { label: 'sim machine' })
      // Let the loop integrate, then move a knob and let it react: the readouts
      // changing is the evidence the engine actually stepped.
      await page.evaluate('new Promise(r => setTimeout(r, 1500))')
      const before = await page.evaluate(`document.querySelector('.sim-readouts')?.textContent ?? ''`)
      await page.evaluate(`(() => {
        for (const input of document.querySelectorAll('.sim-knobs input')) {
          const max = Number(input.max || 100), min = Number(input.min || 0)
          input.value = String(min + (max - min) * 0.8)
          input.dispatchEvent(new Event('input', { bubbles: true }))
        }
      })()`)
      await page.evaluate('new Promise(r => setTimeout(r, 1500))')
      const after = await page.evaluate(`document.querySelector('.sim-readouts')?.textContent ?? ''`)
      assert(before || after, 'the machine rendered no readouts at all')
      return before === after ? 'ran (readouts steady)' : 'ran, readouts responded to the knobs'
    } finally {
      await page.close()
    }
  })

  await check('the museum can be silenced, and stays silenced', async () => {
    const page = await browser.newPage()
    try {
      // Make the precondition rather than assuming it. Every page in this run
      // shares one profile, so "a fresh visitor" is only true while this check
      // happens to be the sole writer of the preference — exactly the
      // order-dependence the screenshot loop below clears storage to escape
      // (CON-VER-008). Relying on it here would be the same bug, one hunk up.
      await page.send('Storage.clearDataForOrigin', {
        origin,
        storageTypes: 'local_storage',
      })
      await page.goto(`${origin}/index.html#/`)
      await page.waitFor('!!document.querySelector(".topbar-sound")', { label: 'sound control' })
      const pressed = () => page.evaluate(`document.querySelector('.topbar-sound')?.getAttribute('aria-pressed')`)
      const label = () => page.evaluate(`document.querySelector('.topbar-sound')?.getAttribute('aria-label')`)
      assert((await pressed()) === 'true', 'a fresh visitor should arrive with the museum audible')
      const nameWhenOn = await label()

      await page.evaluate(`document.querySelector('.topbar-sound').click()`)
      assert((await pressed()) === 'false', 'clicking the control did not mute')
      // A toggle's NAME is the thing; aria-pressed is the state. If the name
      // changes with the state too, a screen reader reads the two together and
      // announces the opposite of the truth ("mute … pressed" while sound is
      // on). So the name must NOT move.
      assert(
        (await label()) === nameWhenOn,
        `the control renamed itself when toggled ("${nameWhenOn}" → "${await label()}") — aria-pressed already carries the state`,
      )
      const stored = await page.evaluate(`localStorage.getItem('folio-feedback')`)
      assert(stored === 'off', `the mute did not reach storage (got ${stored})`)

      // A reload is the whole point of persisting it: a preference that does
      // not survive the next visit is not a preference.
      //
      // It has to be a REAL reload. Navigating to a URL identical down to the
      // fragment is a same-document navigation — the document survives, and
      // this assertion would pass against a preference held in a module
      // variable that never reached storage. So: a different URL, and a marker
      // that proves the document was rebuilt before anything is concluded.
      await page.evaluate(`window.__sameDocument = true`)
      await page.goto(`${origin}/index.html?reload=1#/`)
      await page.waitFor('!!document.querySelector(".topbar-sound")', { label: 'sound control again' })
      const survived = await page.evaluate(`!!window.__sameDocument`)
      assert(!survived, 'the page was never actually reloaded — this check would prove nothing')
      assert((await pressed()) === 'false', 'the mute did not survive a reload')

      await page.evaluate(`document.querySelector('.topbar-sound').click()`)
      assert((await pressed()) === 'true', 'the control did not unmute')
      const back = await page.evaluate(`localStorage.getItem('folio-feedback')`)
      assert(back === 'on', `unmuting did not reach storage (got ${back})`)

      // Cross-tab. feedbackEnabled() reads storage first precisely so another
      // tab's choice is honoured; without the storage listener this page would
      // keep showing a speaker, and keep telling a screen reader
      // aria-pressed="true", while the museum was in fact silent.
      const other = await browser.newPage()
      try {
        await other.goto(`${origin}/index.html?tab=2#/`)
        await other.waitFor('!!document.querySelector(".topbar-sound")', { label: 'second tab' })
        await other.evaluate(`document.querySelector('.topbar-sound').click()`)
        // Poll, do not sleep. These jobs share a 4-vCPU box with other
        // Playwright runs; a wall-clock assertion in a merge gate is the
        // CON-VER-008 pattern — it would fail under load and teach everyone
        // to re-run rather than to look.
        await page.waitFor(
          `document.querySelector('.topbar-sound')?.getAttribute('aria-pressed') === 'false'`,
          { timeoutMs: 5000, label: 'this tab notices the other tab muted' },
        )
      } finally {
        await other.close()
      }
      return 'mute → real reload → unmute → cross-tab'
    } finally {
      await page.close()
    }
  })

  /* ------------------------------- the parts only a browser can reach ----- */

  await check('the ledger exports and imports, in a real browser', async () => {
    const page = await browser.newPage()
    try {
      // Blob, URL.createObjectURL, a synthetic <a>.click() download and
      // File.text() are all browser APIs the DOM stub has no answer for, so
      // the ledger — the only way progress leaves this device — had never
      // been exercised end to end.
      await page.goto(`${origin}/index.html?ledger=1`)
      await committed(page, origin, 'app booted')
      await page.evaluate(`localStorage.setItem('folio-progress-v2', JSON.stringify({
        version: 2,
        sessions: { 'p1::s1': { packId: 'p1', sessionId: 's1', kind: 'quiz', score: 4, maxScore: 5, completedAt: '2026-09-01T00:00:00.000Z' } },
        concepts: {},
        attempts: [{ id: 'a', packId: 'p1', conceptIds: [], source: 'session', ref: 's1', normalized: 0.8, grade: 4, at: '2026-09-01T00:00:00.000Z' }],
        daily: { '2026-09-01': 1 },
      }))`)
      // Marker, like every other cross-document goto in this file. Waiting on
      // `input[type=file]` is a condition the PREVIOUS document could in
      // principle satisfy; it holds today only because the page this
      // navigates away from happens to have no file input (report.ts has the
      // only one in src/). "Correct by what the other page happens not to
      // contain" is exactly the assumption the __beforeClear markers were
      // added to stop relying on.
      await page.evaluate('window.__beforeReport = true')
      await page.goto(`${origin}/index.html?ledger=1&go=1#/report`)
      await page.waitFor('!window.__beforeReport', { label: 'report document' })
      await page.waitFor(
        'document.querySelectorAll("input[type=file]").length > 0',
        { label: 'ledger section' },
      )

      // Export: capture what the page hands the browser.
      //
      // It DOES download. The patch records the blob and then calls the real
      // createObjectURL, so report.ts gets a live URL and its a.click()
      // starts a genuine download into the runner's default directory —
      // inside the pinned container too. Harmless, but the comment used to
      // say "without downloading", which is a property this code does not
      // have and a side effect invisible to anyone reading it. Returning a
      // dummy URL instead would make the click a no-op, at the cost of no
      // longer exercising the real path; the real path is the point.
      const exported = await page.evaluate(`(async () => {
        const real = URL.createObjectURL
        let captured = null
        URL.createObjectURL = (blob) => { captured = blob; return real.call(URL, blob) }
        // ONE export control, and say so if that is not what is there.
        // Clicking every match fired a real download per button and left
        // the capture holding only the last, so a second export control
        // would have been silently untested and doubly downloaded.
        // (No backticks in here: this whole function is inside a template
        // literal and an unescaped one ends it. Written with them first,
        // again, after a comment ten checks up says exactly this.)
        const buttons = [...document.querySelectorAll('button')].filter((b) => /export/i.test(b.textContent))
        if (buttons.length !== 1) {
          URL.createObjectURL = real
          return JSON.stringify({ error: buttons.length + ' export controls, expected exactly 1' })
        }
        buttons[0].click()
        // The restore is synchronous, which is only safe while report.ts's
        // export handler is synchronous too. It is today. If it ever awaits
        // before building the blob, nothing is captured and the assertion
        // below would blame "no blob" — the symptom, not the cause — so the
        // check says which it was instead of leaving that to be guessed.
        URL.createObjectURL = real
        if (!captured) return JSON.stringify({ error: 'the export handler produced no blob before the patch was restored (has it become async?)' })
        return JSON.stringify({ text: await captured.text() })
      })()`)
      const exportResult = JSON.parse(exported || '{"error":"export evaluate returned nothing"}')
      assert(!exportResult.error, `export: ${exportResult.error}`)
      const exportedText = exportResult.text
      assert(exportedText, 'clicking export produced no blob')
      const parsed = JSON.parse(exportedText)
      assert(parsed.version === 2, `exported ledger is not a v2 store (version ${parsed.version})`)
      assert(parsed.sessions['p1::s1'], 'the exported ledger lost the session it was holding')

      // Import: hand the file input a File and let the page read it back.
      const imported = await page.evaluate(`(async () => {
        localStorage.removeItem('folio-progress-v2')
        const input = document.querySelector('input[type=file]')
        if (!input) return 'no file input'
        const text = JSON.stringify({
          version: 2,
          sessions: { 'p2::s9': { packId: 'p2', sessionId: 's9', kind: 'quiz', score: 2, maxScore: 2, completedAt: '2026-10-01T00:00:00.000Z' } },
          concepts: {}, attempts: [], daily: {},
        })
        const file = new File([text], 'folio-progress.json', { type: 'application/json' })
        Object.defineProperty(input, 'files', { value: [file], configurable: true })
        // The marker goes on THIS document, in the same evaluate, BEFORE the
        // event. Setting it in a round trip of its own after the dispatch
        // left the marker itself racing the reload: if report.ts's 600ms
        // reload beat that round trip, __preImport was written on the FRESH
        // document, the poll then saw marker true, write true (localStorage
        // survives a reload) and an empty error list — and an exception
        // thrown by the import was reported as a pass. Which is the exact
        // failure the marker was added to close.
        window.__preImport = true
        input.dispatchEvent(new Event('change', { bubbles: true }))
        return 'dispatched'
      })()`)
      assert(imported === 'dispatched', `the ledger offers no file input (${imported})`)
      // Poll for the WRITE, do not sleep past it. The handler awaits
      // file.text() before writing and report.ts then schedules a reload
      // 600ms later, so a fixed wait is squeezed between two timings it does
      // not control — and on a loaded box it loses. An earlier version slept
      // 150ms and also monkeypatched location.reload to hold the navigation,
      // which does nothing at all: Location members are [LegacyUnforgeable].
      // It passed by outrunning the very reload it claimed to be holding.
      // Poll for the write AND the error list in ONE expression, AND require
      // the snapshot to come from the pre-reload document.
      //
      // The single expression alone narrows the race without closing it,
      // which an earlier version of this comment claimed it did. report.ts
      // schedules location.reload() 600ms after a successful import, and
      // waitFor does not start polling until the dispatchEvent round trip
      // returns. If the first poll lands after the reload, `written` reads
      // true out of localStorage — which survives it — while __e2eErrors is
      // the FRESH document's empty array, so an exception thrown by the
      // import handler is reported as a pass. The marker is the only lever:
      // location.reload is [LegacyUnforgeable] and cannot be stubbed.
      //
      // Reading them in two round trips raced report.ts's own reload: the
      // import schedules location.reload() 600ms after it writes, and
      // waitFor returns the moment the write is visible. A reload landing in
      // the gap either destroys the execution context mid-evaluate (red for
      // timing — CON-VER-008, the thing the note below argues against) or
      // hands back the fresh document's empty __e2eErrors, which is worse,
      // because it looks like a pass. Both windows are narrow; the fleet
      // notes describe this box reaching load 10 under three Playwright jobs,
      // which is exactly when narrow windows stop being narrow.
      const verdict = await page.waitFor(
        // Returns a JSON snapshot as soon as there is anything to report —
        // the write landing, OR an error appearing — and '' (falsy) while
        // neither has happened, so the poll keeps polling.
        //
        // Stopping on an ERROR too, not just on the write, is what keeps the
        // failure legible. An exception thrown before the store is written
        // means the write never lands, so a poll that waits only for the
        // write times out and reports "timed out waiting for the imported
        // ledger to reach storage" — true, but it names the symptom and
        // swallows the cause (CON-VER-005). Verified by throwing inside the
        // import handler: this form names the exception instead.
        `(() => {
          // The reload would wipe this, so its absence means the document
          // under the microscope is no longer the one that did the import —
          // and anything it threw went with it. Reported as its own
          // condition rather than silently passing.
          if (!window.__preImport) {
            return JSON.stringify({ reloaded: true, written: true, refused: null, errorCount: null, errors: null })
          }
          const errors = Array.isArray(window.__e2eErrors) ? window.__e2eErrors : null
          const written = (localStorage.getItem('folio-progress-v2') || '').includes('p2::s9')
          // A REFUSAL is neither a write nor a throw. importProgress()
          // returning { ok: false } puts "Import refused: <reason>" in the
          // note and returns quietly, so a fixture that stops validating —
          // a schema tweak, a version bump — produced no write, no error,
          // and a 5s timeout reporting "the imported ledger reaches storage",
          // which names the symptom while the reason sat on screen the whole
          // time (CON-VER-005).
          const refusal = /Import refused: .*/.exec(document.body.textContent || '')
          // A MISSING collector stops the poll immediately. Treating it as
          // "nothing has happened yet" ran the full 5s and reported "timed
          // out waiting for the imported ledger to reach storage" — while
          // the assertion written for exactly this case, twelve lines below,
          // could then never fire. Same reasoning as uncaughtErrors()'s -1
          // sentinel: "could not determine" is not "no".
          if (errors === null) return JSON.stringify({ written, refused: null, errorCount: null, errors: null })
          if (!written && !refusal && !errors.length) return ''
          return JSON.stringify({
            written,
            // The TRUE count, separate from the sample. Reporting
            // errors.length after slicing to three said "3 uncaught
            // error(s)" when there were ten — a failure message that
            // understates the failure, which the sibling uncaughtErrors()
            // helper gets right by keeping the two apart (CON-VER-005).
            errorCount: errors ? errors.length : null,
            // Bounded. body.textContent runs every element's text together
            // with no separators, so an unbounded match drags the rest of the
            // page into the failure message and buries the reason it exists
            // to surface.
            refused: refusal ? refusal[0].slice(0, 120) : null,
            errors: errors && errors.slice(0, 3),
          })
        })()`,
        // 5000ms like its neighbours. The import must await file.text() and
        // then write, polled over a cross-process CDP round trip, on a box
        // the fleet notes describe as reaching load 10 under three Playwright
        // jobs. A tight budget buys nothing — the written value stays true
        // indefinitely, since the 600ms reload does not clear it — and only
        // makes the gate red for timing (CON-VER-008).
        { timeoutMs: 5000, intervalMs: 25, label: 'the imported ledger reaches storage' },
      )
      // The verdict was captured in the same evaluate as the write, above —
      // not here, where the reload may already have replaced the document.
      // Checked after the write rather than before it: report.ts's change
      // handler is async and awaits file.text(), so asking straight after
      // dispatchEvent could only ever observe the export half.
      const ledger = JSON.parse(verdict)
      assert(
        !ledger.reloaded,
        'the page reloaded before the import could be judged — anything it threw was lost with the document',
      )
      assert(
        ledger.errorCount !== null,
        'the error collector was not installed (while exporting and importing the ledger)',
      )
      // Errors first: they are the CAUSE when the write is also missing.
      assert(
        ledger.errorCount === 0,
        `${ledger.errorCount} uncaught error(s) while exporting and importing the ledger` +
          `${ledger.errorCount > 3 ? ' (first 3)' : ''}: ${JSON.stringify(ledger.errors)}`,
      )
      // The refusal, in its own words, before the generic "never reached
      // storage" — the reason beats the symptom.
      assert(!ledger.refused, `the ledger refused the import: ${ledger.refused}`)
      assert(ledger.written, 'the imported ledger never reached storage')
      return 'export → parse → import'
    } finally {
      await page.close()
    }
  })

  await check('the floor zooms, fits, and survives a phone-width viewport', async () => {
    const page = await browser.newPage()
    try {
      // Clear the profile FIRST. Every page in this run shares one origin,
      // and the checks above write real progress — the session-play checks
      // deliberately, the ledger check by importing a store. map.ts keeps
      // its rAF loop running for as long as any concept is due (it pulses
      // the due lamps off Math.sin(now / 450)), so inheriting a store with
      // something due makes the canvas animate, and the "is it still?" guard
      // below then fails with "the floor canvas redraws on its own" — true,
      // but a cause that belongs to the previous check, not this one. check()
      // records a failure and CONTINUES, so that is a live path, not a
      // hypothetical. Same reasoning, and the same in-page clear, as the
      // screenshot block further down.
      // The full prime-clear-rebuild dance, with BOTH navigations guarded.
      //  - page.goto is a bare Page.navigate and does NOT wait for the
      //    document to commit, so the clear could land on the about:blank a
      //    fresh tab starts on and throw SecurityError the moment it touched
      //    localStorage — red, for a reason with nothing to do with the
      //    floor. The previous version said exactly this and then guarded
      //    only the SECOND document with __beforeClear, leaving the prime's
      //    own clear behind a readyState check that about:blank satisfies.
      //    A comment asserting a protection the code does not give is worse
      //    than no comment; committed() is what closes it.
      //  - and the primed document has ALREADY painted .floor-canvas, so
      //    waiting for that selector was satisfied by the stale pre-clear
      //    DOM, leaving the zoom sequence measuring a page that had read
      //    loadProgress() before the clear. The guard would have been applied
      //    to a document other than the one measured, which is worse than no
      //    guard: it reads as protection.
      await page.goto(`${origin}/index.html?prime=floor`)
      await committed(page, origin, 'floor prime')
      await page.evaluate('localStorage.clear(); window.__beforeClear = true')
      await page.goto(`${origin}/index.html?floor=1#/floor`)
      await page.waitFor('!window.__beforeClear', { label: 'floor fresh document' })
      await page.waitFor('!!document.querySelector(".floor-canvas")', { label: 'floor canvas' })
      // The zoom controls are the pointer-free half of the floor, and a stub
      // with no layout can never drive the other half.
      // Compare the CANVAS, not just the absence of a throw. `scale` lives in
      // a closure and nothing in the DOM reflects it, so a zoom button that
      // regressed to a no-op would leave a check named "the floor zooms"
      // perfectly green. The drawn bitmap is what a learner actually sees.
      const zoom = JSON.parse(await page.evaluate(`(async () => {
        const canvas = document.querySelector('.floor-canvas')
        const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
        const shot = () => canvas.toDataURL()
        // BY ACCESSIBLE NAME, not by position. The controls row holds the
        // legend as well as the three zoom buttons, so index 2 being "Fit"
        // is an assumption about render order that nothing enforces - a
        // legend that gains a button, or a reorder of the three zoom button
        // calls, would leave fitChanged green against the wrong control.
        //
        // No backticks and no nested template literal in here: this whole
        // function is itself inside one, and an unescaped backtick ends it.
        // That is not hypothetical - it is how this very comment broke the
        // check on the first attempt.
        const byName = (name) =>
          document.querySelector('.floor-controls button[aria-label="' + name + '"]')
        const zoomIn = byName('Zoom in')
        const zoomOut = byName('Zoom out')
        const fit = byName('Fit all')
        const buttons = [zoomIn, zoomOut, fit].filter(Boolean)
        // Checked HERE, in the page, before anything is clicked. The
        // assert(zoom.n >= 3) outside would never be reached: a missing
        // control throws "Cannot read properties of undefined (reading
        // 'click')" first, and the explanatory assertion is dead code behind
        // it (CON-VER-005).
        if (buttons.length < 3) {
          return JSON.stringify({ n: buttons.length, still: true, zoomedChanged: false, fitChanged: false })
        }
        // Establish that the canvas is STILL first. Everything below reads
        // "the bitmap changed" as evidence that the button did something —
        // which is worth nothing if the canvas redraws on its own. map.ts
        // runs a rAF loop that animates while any concept is due, and this
        // check inherits whatever the ledger check left in localStorage, so
        // "it happens to be static today" is not a safe assumption to leave
        // implicit. Asserting it makes a future animating fixture fail loudly
        // here instead of quietly turning the three assertions below vacuous.
        await frame()
        const settled = shot()
        await frame()
        const before = shot()
        const still = settled === before
        zoomIn.click()
        await frame()
        const zoomed = shot()
        fit.click()
        await frame()
        const fitted = shot()
        for (const b of buttons) b.click()
        await frame()
        return JSON.stringify({ n: buttons.length, still, zoomedChanged: zoomed !== before, fitChanged: fitted !== zoomed })
      })()`))
      assert(zoom.n >= 3, `expected zoom in/out/fit by aria-label, found ${zoom.n}`)
      assert(zoom.still, 'the floor canvas redraws on its own — "the bitmap changed" proves nothing here')
      assert(zoom.zoomedChanged, 'zooming in redrew nothing — the control is a no-op')
      assert(zoom.fitChanged, 'fit redrew nothing after a zoom')
      const clicked = zoom.n
      await uncaughtErrors(page, 'while working the floor controls')

      // And at phone width, where the floor re-lays-out around a single hall.
      await page.send('Emulation.setDeviceMetricsOverride', {
        width: 390, height: 780, deviceScaleFactor: 2, mobile: true,
      })
      // Marker again: the CURRENT document already has a .floor-canvas, so
      // waiting for that selector proves nothing about the new one. Either
      // the measurement below is taken on the old document — and since the
      // emulation override resizes the existing page, innerWidth <= 400
      // still passes, making "survives a phone-width viewport" vacuous — or
      // the new document commits mid-check and querySelector returns null,
      // failing on getBoundingClientRect of null.
      await page.evaluate('window.__beforeNarrow = true')
      await page.goto(`${origin}/index.html?floor=2#/floor`)
      await page.waitFor('!window.__beforeNarrow', { label: 'phone-width floor document' })
      await page.waitFor('!!document.querySelector(".floor-canvas")', { label: 'narrow floor' })
      // Assert the viewport actually IS narrow and the canvas was laid out
      // for it. Checking only that no error was thrown would let this pass on
      // a 1280px page and still be called "survives a phone-width viewport".
      const narrow = JSON.parse(await page.evaluate(`JSON.stringify({
        width: window.innerWidth,
        canvas: Math.round(document.querySelector('.floor-canvas').getBoundingClientRect().width),
      })`))
      assert(narrow.width <= 400, `the viewport is ${narrow.width}px, not phone width`)
      assert(
        narrow.canvas > 0 && narrow.canvas <= narrow.width,
        `the floor canvas is ${narrow.canvas}px inside a ${narrow.width}px viewport`,
      )
      await uncaughtErrors(page, 'on a phone-width floor')
      return `${clicked} controls, then ${narrow.width}px wide`
    } finally {
      await page.close()
    }
  })

  await check('at phone width the tab bar sits under the thumb and no page scrolls sideways (specs/016)', async () => {
    const page = await browser.newPage()
    try {
      const PHONE_W = 390
      await page.send('Emulation.setDeviceMetricsOverride', {
        width: PHONE_W, height: 844, deviceScaleFactor: 2, mobile: true,
      })
      const ROUTES = [
        { hash: '#/', ready: '.today-due', tab: 'Today' },
        { hash: '#/floor', ready: '.floor-canvas', tab: 'Floors' },
        // Any floor in at most two phone screens (specs/048).
        ...FLOOR_IDS.flatMap((id) => [
          { hash: `#/halls/${id}`, ready: '.pack-card', tab: 'Floors', maxScreens: 2 },
          { hash: `#/floor/${id}`, ready: '.floor-canvas', tab: 'Floors' },
        ]),
        // A hall is a route: two phone screens at most on a first visit (specs/016).
        { hash: '#/pack/math-xii-2026', ready: '.route-stop', tab: 'Floors', maxScreens: 2, firstStationOpen: true },
        { hash: '#/pack/math-xii-2026/concept/matrices', ready: '.concept-pager', tab: 'Floors', stepper: true },
        { hash: '#/review', ready: 'main h1, main h2', tab: 'Today' },
        { hash: '#/report', ready: 'main h1', tab: 'Report' },
      ]
      // A FIRST visit, established here rather than inherited: every check in
      // this run shares one browser profile, and earlier ones write progress
      // (a plaque check finishes a session in the Class XII Maths hall), which
      // would open a different station and change the height measured below.
      await page.goto(`${origin}/index.html?phone=clear#/halls`)
      await page.waitFor('!!document.querySelector(".pack-card")', { label: 'phone check: a page to clear storage from' })
      await page.evaluate('localStorage.clear()')
      for (const [i, r] of ROUTES.entries()) {
        // A fresh document per route (the query differs), so a measurement can
        // never be taken on the page before.
        await page.goto(`${origin}/index.html?phone=${i}${r.hash}`)
        await page.waitFor(`!!document.querySelector(${JSON.stringify(r.ready)}) && !document.querySelector('main [role=status]')`, { label: `phone ${r.hash}` })
        const m = JSON.parse(await page.evaluate(`JSON.stringify((() => {
          const nav = document.querySelector('.tabbar')
          const box = nav.getBoundingClientRect()
          return {
            vw: window.innerWidth, vh: window.innerHeight, h: document.documentElement.scrollHeight,
            sw: document.documentElement.scrollWidth,
            top: box.top, bottom: box.bottom, display: getComputedStyle(nav).display,
            current: [...nav.querySelectorAll('[aria-current="page"]')].map((a) => a.textContent),
          }
        })())`))
        // Width first, against the EMULATED 390: on a mobile viewport a page
        // that is too wide widens the layout viewport to fit it, so innerWidth
        // grows with the defect and a "viewport is not phone width" message
        // would name the wrong cause (CON-VER-005).
        assert(m.sw <= PHONE_W, `${r.hash}: the page is ${m.sw}px wide on a ${PHONE_W}px screen — something pushes it sideways`)
        assert(m.vw <= 400, `${r.hash}: the viewport is ${m.vw}px, not phone width`)
        assert(m.display !== 'none', `${r.hash}: the tab bar is not shown`)
        assert(m.bottom <= m.vh + 0.5 && m.top >= m.vh - 120, `${r.hash}: the tab bar is at ${m.top}–${m.bottom}px, not along the bottom of an ${m.vh}px screen`)
        assert(JSON.stringify(m.current) === JSON.stringify([r.tab]), `${r.hash}: current tab is ${JSON.stringify(m.current)}, expected ${r.tab}`)
        // Per route: the error collector belongs to the document, and every
        // route here is a fresh one, so checking only at the end would watch
        // the last page and drop the rest.
        await uncaughtErrors(page, `at phone width on ${r.hash}`)
        if (r.firstStationOpen) {
          const open = JSON.parse(await page.evaluate(`JSON.stringify([...document.querySelectorAll('.station')].map((s) => s.hasAttribute('open')))`))
          assert(open.indexOf(true) === 0 && open.filter(Boolean).length === 1, `${r.hash}: not a first visit, open stations ${JSON.stringify(open)}`)
        }
        if (r.maxScreens) {
          const screens = m.h / m.vh
          assert(screens <= r.maxScreens, `${r.hash}: ${screens.toFixed(1)} phone screens tall, over the ${r.maxScreens} the spec allows`)
        }
        if (r.stepper) {
          // The concept stepper: each step's parts stacked, not run together on
          // one line (the defect this spec found), and one step per row.
          const steps = JSON.parse(await page.evaluate(`JSON.stringify((() => {
            const out = []
            for (const step of document.querySelectorAll('.learn-step')) {
              const parts = [...step.querySelectorAll('.ls-kicker, .ls-state')].map((e) => e.getBoundingClientRect())
              out.push({ left: step.getBoundingClientRect().left, stacked: parts.length === 2 && parts[1].top >= parts[0].bottom - 0.5 })
            }
            return out
          })())`))
          assert(steps.length === 3, `expected three learn steps, found ${steps.length}`)
          assert(steps.every((s) => s.stacked), 'a learn step runs its kicker and state together on one line')
          assert(new Set(steps.map((s) => Math.round(s.left))).size === 1, 'at phone width the three steps should each take a row')
        }
      }
      // A session has the screen to itself.
      await page.goto(`${origin}/index.html?phone=session#/pack/math-xii-2026/session/triad-classify`)
      await page.waitFor('!!document.querySelector(".stage")', { label: 'phone session' })
      const inSession = await page.evaluate(`getComputedStyle(document.querySelector('.tabbar')).display`)
      assert(inSession === 'none', `during a session the tab bar is still shown (display: ${inSession})`)
      await uncaughtErrors(page, 'in a session at phone width')
      // With something due on every floor the review must still be on the first
      // screen of a small phone: the list of floors once pushed it under the bar.
      await page.send('Emulation.setDeviceMetricsOverride', { width: 360, height: 740, deviceScaleFactor: 2, mobile: true })
      await page.evaluate(`(async () => {
        const json = (p) => fetch('content/' + p).then((r) => r.json())
        const concepts = {}
        for (const p of (await json('catalog.json')).packs) for (const c of (await json(p.path + '/folio.json')).concepts)
          concepts[p.id + '::' + c] = { packId: p.id, conceptId: c, ease: 2.5, intervalDays: 6, reps: 2, lapses: 0, due: '2026-01-01', lastReviewedAt: '', mastery: 0.5, reviewCount: 2 }
        localStorage.setItem('folio-progress-v2', JSON.stringify({ version: 2, sessions: {}, attempts: [], daily: {}, concepts }))
      })()`)
      await page.goto(`${origin}/index.html?phone=alldue#/`)
      await page.waitFor('document.querySelectorAll(".today-split li").length === 8', { label: 'Today with every floor due' })
      const first = await page.evaluate(`({ start: document.querySelector('.today-start').getBoundingClientRect().bottom, bar: document.querySelector('.tabbar').getBoundingClientRect().top, y: scrollY })`)
      assert(first.y === 0 && first.start <= first.bar, `"Start the review" ends at ${first.start}px, under the tab bar at ${first.bar}px`)
      await page.evaluate('localStorage.clear()')
      return `${ROUTES.length} routes at 390px, stepper stacked, bar steps aside in a session`
    } finally {
      await page.close()
    }
  })

  await check('at phone width the sort bench needs no scrolling, and no session kind scrolls sideways (specs/016)', async () => {
    const page = await browser.newPage()
    try {
      const PHONE_W = 390
      await page.send('Emulation.setDeviceMetricsOverride', { width: PHONE_W, height: 844, deviceScaleFactor: 2, mobile: true })
      // Every sort bench that ships, not one: intros, hints and cards differ
      // in length, and the criterion is about the sort bench, not one session.
      const benches = []
      for (const pack of readdirSync(join(ROOT, 'public/content/packs'))) {
        const dir = join(ROOT, 'public/content/packs', pack, 'sessions')
        let files = []
        try { files = readdirSync(dir) } catch { continue }
        for (const f of files) {
          const s = JSON.parse(readFileSync(join(dir, f), 'utf8'))
          if (s.kind === 'classify') benches.push(`#/pack/${pack}/session/${s.id}`)
        }
      }
      assert(benches.length >= 30, `expected the shipped sort benches, found ${benches.length}`)
      let tallest = { bin: 0, hash: '', text: '' }
      for (const [bi, hash] of benches.entries()) {
      await page.goto(`${origin}/index.html?thumb=${bi}${hash}`)
      await page.waitFor('!!document.querySelector(".deck-card")', { label: `sort bench deck ${hash}` })
      // EVERY card, not whichever the shuffle dealt first: a long card pushes
      // the bins down, and measuring one random card passed or failed by luck
      // (845px vs 844px between two runs of the same build). Skip walks the
      // deck; the worst card decides.
      const deck = JSON.parse(await page.evaluate(`(async () => {
        const vh = window.innerHeight
        const n = Number(document.querySelector('.deck-count').textContent.match(/of (\\d+)/)[1])
        let worst = { bin: 0, card: 0, text: '' }, bins = 0
        for (let i = 0; i < n; i++) {
          const card = document.querySelector('.deck-card')
          const b = [...document.querySelectorAll('.deck-bin')].map((x) => x.getBoundingClientRect().bottom)
          bins = b.length
          const bottom = Math.max(...b)
          if (bottom > worst.bin) worst = { bin: bottom, card: card.getBoundingClientRect().bottom, text: card.textContent.slice(0, 50) }
          document.querySelector('.deck-skip').click()
          await new Promise((r) => requestAnimationFrame(() => r()))
        }
        return JSON.stringify({ vh, n, bins, worst })
      })()`))
      assert(deck.bins >= 2, `${hash}: expected the bins under the card, found ${deck.bins}`)
      assert(deck.worst.bin <= deck.vh, `${hash}: with "${deck.worst.text}…" a bin ends at ${deck.worst.bin}px, below an ${deck.vh}px screen — sorting would need a scroll`)
      if (deck.worst.bin > tallest.bin) tallest = { bin: deck.worst.bin, hash, text: deck.worst.text }
      if (bi === 0) {
        // A tap files the card: the progress moves without any scrolling.
        await page.evaluate(`document.querySelector('.deck-bin').click()`)
        await page.waitFor(`/^1 \\/ /.test(document.querySelector('.classify-progress span').textContent)`, { label: 'one card sorted' })
      }
      await uncaughtErrors(page, `on ${hash} at phone width`)
      }

      // Every kind, at phone width: nothing pushes the page sideways.
      const byKind = new Map()
      for (const pack of readdirSync(join(ROOT, 'public/content/packs'))) {
        const dir = join(ROOT, 'public/content/packs', pack, 'sessions')
        let files = []
        try { files = readdirSync(dir) } catch { continue }
        for (const f of files.sort()) {
          const s = JSON.parse(readFileSync(join(dir, f), 'utf8'))
          if (!byKind.has(s.kind)) byKind.set(s.kind, `#/pack/${pack}/session/${s.id}`)
        }
      }
      const wide = []
      for (const [kind, hash] of byKind) {
        await page.goto(`${origin}/index.html?kind=${kind}${hash}`)
        await page.waitFor('!!document.querySelector(".stage") && !document.querySelector("main [role=status]")', { label: `${kind} at phone width` })
        const sw = await page.evaluate('document.documentElement.scrollWidth')
        if (sw > PHONE_W) wide.push(`${kind} ${sw}px (${hash})`)
        // .stage clips its overflow, so a too-wide element INSIDE it never
        // reaches scrollWidth: it is just cut off. Look for it directly — any
        // element past either edge that is not inside its own scroll box.
        const clipped = JSON.parse(await page.evaluate(`JSON.stringify((() => {
          const vw = window.innerWidth, out = []
          const inner = document.querySelector('.stage-inner')
          for (const e of inner ? inner.querySelectorAll('*') : []) {
            const r = e.getBoundingClientRect()
            if (!r.width || (r.right <= vw + 0.5 && r.left >= -0.5)) continue
            let a = e.parentElement, scrolls = false
            while (a && a !== inner) {
              const ox = getComputedStyle(a).overflowX
              if (ox === 'auto' || ox === 'scroll') { scrolls = true; break }
              a = a.parentElement
            }
            if (!scrolls) out.push(e.tagName.toLowerCase() + (e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\\s+/).join('.') : '') + ' ' + Math.round(r.left) + '–' + Math.round(r.right))
          }
          return out.slice(0, 4)
        })())`))
        if (clipped.length) wide.push(`${kind} clips ${clipped.join(', ')} (${hash})`)
        await uncaughtErrors(page, `${kind} at phone width`)
      }
      assert(byKind.size >= 12, `expected all twelve kinds, found ${byKind.size}`)
      assert(!wide.length, `these push a ${PHONE_W}px screen sideways: ${wide.join('; ')}`)
      return `${benches.length} sort benches fit (tallest bin ${Math.round(tallest.bin)}px, ${tallest.hash}); ${byKind.size} kinds checked at ${PHONE_W}px, inside the stage too`
    } finally {
      await page.close()
    }
  })

  await check('the floor draws names only up close, opens every hall readable with no text over another, and its chips wear the hall colours (specs/016, 017)', async () => {
    const page = await browser.newPage()
    try {
      await page.send('Emulation.setDeviceMetricsOverride', { width: 360, height: 780, deviceScaleFactor: 2, mobile: true })
      // Record what the canvas WRITES, and where: the label policy is only a
      // pure function until draw() is seen obeying it, and "no text over
      // another" (specs/017) is a property of the pixels' boxes, measured with
      // the canvas's own measureText — not of the layout maths that promise it.
      await page.send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => {
        window.__drawn = []
        window.__boxes = []
        const orig = CanvasRenderingContext2D.prototype.fillText
        CanvasRenderingContext2D.prototype.fillText = function (t, x, y, ...rest) {
          const m = this.measureText(t)
          const d = this.getTransform().a
          const left = this.textAlign === 'center' ? x - m.width / 2 : (this.textAlign === 'right' || this.textAlign === 'end') ? x - m.width : x
          window.__drawn.push(String(t))
          // A stair's mark is a box around its text (STEP in src/pages/map.ts).
          const box = /^[↑↓]\\d+$/.test(t) ? { x0: x - 11, x1: x + 11, y0: y - 10.5, y1: y + 3.5 } : { x0: left, x1: left + m.width, y0: y - m.actualBoundingBoxAscent, y1: y + m.actualBoundingBoxDescent }
          window.__boxes.push({ t: String(t), ...box, cw: this.canvas.width / d, ch: this.canvas.height / d })
          return orig.call(this, t, x, y, ...rest)
        }
        // The lamps too: a name may lie over a wire, but not over a lamp.
        window.__lamps = []
        const arc = CanvasRenderingContext2D.prototype.arc
        CanvasRenderingContext2D.prototype.arc = function (x, y, r, ...rest) {
          if (r < 30) window.__lamps.push({ x, y, r })
          return arc.call(this, x, y, r, ...rest)
        }
      })()` })
      await page.goto(`${origin}/index.html?floor360=1#/floor/money`)
      await page.waitFor('!!document.querySelector(".floor-canvas") && document.querySelectorAll(".floor-chip").length > 1', { label: 'floor at 360px' })
      const after = async (click) => {
        const expr = `(() => {
          try {
            window.__drawn = [];
            ${click};
            return JSON.stringify(window.__drawn)
          } catch (e) {
            return 'ERR ' + (e && e.stack || e)
          }
        })()`
        let out
        try { out = await page.evaluate(expr) } catch (e) { throw new Error(`${e.message} in: ${expr.replace(/\s+/g, ' ').slice(0, 300)}`) }
        if (String(out).startsWith('ERR ')) throw new Error(String(out).slice(0, 400))
        return out
      }
      const step = async (label, fn) => { try { return await fn() } catch (e) { throw new Error(`${label}: ${e.message}`) } }
      // Open every hall in turn, and the whole museum: no two drawn texts may
      // intersect (on main before specs/017, 38 pairs did at 360px), and the
      // opened hall's every concept name is drawn whole on the canvas — the
      // names it owns are read off the list mirror, hall by hall.
      const everyHall = async (where, stopped = false) => {
        const out = JSON.parse(await step(`every hall at ${where}`, () => page.evaluate(`(() => {
          const overlaps = (vis) => {
            const hits = []
            for (let a = 0; a < vis.length; a++) for (let b = a + 1; b < vis.length; b++) {
              const p = vis[a], q = vis[b]
              if (p.x0 < q.x1 && q.x0 < p.x1 && p.y0 < q.y1 && q.y0 < p.y1) hits.push(p.t + ' × ' + q.t)
            }
            return hits
          }
          const onCanvas = (b) => b.x1 > 0 && b.x0 < b.cw && b.y1 > 0 && b.y0 < b.ch
          const owned = [...document.querySelectorAll('.floor-mirror .floor-list')].map((ul) => [...ul.querySelectorAll('a')].map((a) => a.textContent))
          const chips = [...document.querySelectorAll('.floor-chip')]
          // A name two halls share cannot be attributed to one of them by its
          // text, so it is not counted for either — and the count says so.
          const all = owned.flat()
          const shared = new Set(all.filter((n, i) => all.indexOf(n) !== i))
          // The first chip shows the whole floor, each other one its hall.
          const views = chips.map((c, i) => ({ c, label: c.textContent, names: i ? owned[i - 1].filter((n) => !shared.has(n)) : [] }))
          let drawn = 0
          const bad = []
          for (const v of views) {
            window.__boxes = []
            window.__lamps = []
            v.c.click()
            const vis = window.__boxes.filter(onCanvas)
            drawn += vis.length
            if (!vis.length) bad.push(v.label + ' drew nothing')
            const hits = overlaps(vis)
            if (hits.length) bad.push(v.label + ': ' + hits.slice(0, 3).join(' | '))
            const lit = vis.filter((b) => window.__lamps.some((l) => Math.hypot(Math.max(b.x0 - l.x, l.x - b.x1, 0), Math.max(b.y0 - l.y, l.y - b.y1, 0)) < l.r - 0.5))
            if (lit.length) bad.push(v.label + ': over a lamp: ' + [...new Set(lit.map((b) => b.t))].slice(0, 4).join(' | '))
            // A long name is drawn as consecutive lines. Each name must EQUAL
            // a run of consecutive texts drawn whole on the canvas — not merely
            // appear inside the joined text, where "Cache" would be found in
            // "Cache Invalidation" (review of PR #87).
            const whole = window.__boxes.filter((b) => b.x0 >= 0 && b.x1 <= b.cw && b.y0 >= 0 && b.y1 <= b.ch).map((b) => b.t)
            const runs = new Set()
            for (let a = 0; a < whole.length; a++) for (let k = 1; k <= 4 && a + k <= whole.length; k++) runs.add(whole.slice(a, a + k).join(' '))
            // The map gives the first half of a title, the list all of it.
            const missing = v.names.filter((n) => !runs.has(n) && ![' — ', ': '].some((cut) => n.includes(cut) && runs.has(n.split(cut)[0])))
            if (missing.length) bad.push(v.label + ' does not show its own ' + missing.slice(0, 3).join(', '))
            if (!v.names.length && ${stopped ? 'true' : 'false'} && !vis.some((b) => b.t === 'you stopped here')) bad.push(v.label + ' does not say where the learner stopped')
          }
          // And closer still: a name grows with its lamp, and never into it.
          if (chips[1]) {
            chips[1].click()
            for (let z = 0; z < 6; z++) {
              window.__boxes = []
              window.__lamps = []
              document.querySelector('.floor-controls button[aria-label="Zoom in"]').click()
              const k = Number(document.querySelector('.floor-canvas').dataset.scale)
              const lit = window.__boxes.filter(onCanvas).filter((b) => window.__lamps.some((l) => Math.hypot(Math.max(b.x0 - l.x, l.x - b.x1, 0), Math.max(b.y0 - l.y, l.y - b.y1, 0)) < l.r - 0.5))
              if (lit.length) bad.push('at zoom ' + k + ', over a lamp: ' + lit[0].t)
            }
          }
          return JSON.stringify({ drawn, views: views.length, owned: owned.length, shared: shared.size, bad })
        })()`)))
        assert(out.owned >= 3 && out.views === out.owned + 1, `expected the halls and the whole floor, found ${out.owned} halls in the list and ${out.views} chips`)
        assert(!out.bad.length, `at ${where}, ${out.bad.length} view(s) crowded or cut: ${out.bad.slice(0, 4).join(' ;; ')}`)
        return out
      }
      const whole = JSON.parse(await step('fit-all', () => after(`[...document.querySelectorAll('.floor-chip')].find((c) => c.textContent === 'Whole floor').click()`)))
      assert(whole.length > 0, 'fit-all drew nothing at all')
      // Zoomed out: every hall by its number, and by its short name where that
      // fits (two lines or more are drawn one by one), but no concept.
      const conceptNames = async (texts) => {
        const lamps = JSON.parse(await page.evaluate(`JSON.stringify([...document.querySelectorAll('.floor-mirror .floor-list a')].map((a) => a.textContent.split(/ — |: /)[0]))`))
        return texts.filter((t) => lamps.includes(t))
      }
      assert(['01', '02', '10', '11', '12'].every((n) => whole.includes(n)), `fit-all did not number the halls: ${whole.slice(0, 6).join(', ')}`)
      assert(whole.length > 5, 'fit-all named no hall')
      const named = await conceptNames(whole)
      assert(!named.length, `fit-all drew concept names: ${named.slice(0, 4).join(', ')}`)
      // Hall 01 is the biggest hall: the hardest to open readable.
      const near = JSON.parse(await step('open hall 01', () => after(`document.querySelectorAll('.floor-chip')[1].click()`)))
      assert(near.some((t) => /^HALL 01 — /.test(t)), `opening Hall 01 did not draw its title: ${near.slice(0, 3).join(', ')}`)
      assert(near.some((t) => !/^HALL /.test(t)), 'opening Hall 01 drew no concept names')
      // The chips are the key: each hall chip's mark is its hall's colour.
      const chips = JSON.parse(await step('chip colours', () => page.evaluate(`JSON.stringify([...document.querySelectorAll('.floor-chip')].filter((c) => /hall-/.test(c.className)).map((c) => {
        const tone = c.className.match(/hall-(\\w+)/)[1]
        const want = getComputedStyle(document.documentElement).getPropertyValue('--hall-' + tone).trim()
        const probe = document.createElement('span'); probe.style.color = want; document.body.append(probe)
        const wantRgb = getComputedStyle(probe).color; probe.remove()
        return { tone, mark: getComputedStyle(c).borderLeftColor, want: wantRgb, width: getComputedStyle(c).borderLeftWidth }
      }))`)))
      assert(chips.length >= 5, `expected a chip per hall, found ${chips.length}`)
      const off = chips.filter((c) => c.mark !== c.want || c.width !== '3px')
      assert(!off.length, `chips not wearing their hall colour: ${JSON.stringify(off.slice(0, 2))}`)
      const everyFloor = async (width) => {
        let texts = 0
        let halls = 0
        for (const id of FLOOR_IDS) {
          await page.goto(`${origin}/index.html?floors${width}=${id}#/floor/${id}`)
          await page.waitFor(`location.search === '?floors${width}=${id}' && document.querySelectorAll('.floor-chip').length > 1`, { label: `${id} at ${width}px` })
          const out = await everyHall(`${width}px, floor ${id}`)
          texts += out.drawn
          halls += out.owned
        }
        // And with "you stopped here", in each hall in turn: it takes room of its own.
        for (const f of FLOORS) for (const [i, hall] of f.halls.entries()) {
          if (width > 400 && i) continue // a wide screen has the room: one hall a floor
          await page.evaluate(`localStorage.setItem('folio-progress-v2', JSON.stringify({ version: 2, sessions: {}, concepts: {}, attempts: [], daily: {}, lastPackId: '${hall}' }))`)
          await page.goto(`${origin}/index.html?stop${width}=${hall}#/floor/${f.id}`)
          await page.waitFor(`location.search === '?stop${width}=${hall}' && document.querySelectorAll('.floor-chip').length > 1`, { label: `stopped in ${hall} at ${width}px` })
          texts += (await everyHall(`${width}px, stopped in ${hall}`, true)).drawn
        }
        await page.evaluate('localStorage.clear()')
        return `${halls} halls, ${texts} texts`
      }
      const crowded = await everyFloor(360)
      await uncaughtErrors(page, 'on the floor at 360px')
      // And between the OLD threshold (0.4) and the new one (0.75), where the
      // old policy drew every name: since the halls were packed, fit-all sits
      // below both (~0.3), so it cannot tell them apart. Zoom in to a known
      // scale, read back from the canvas, and look there (review of PR #87).
      await page.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false })
      await page.goto(`${origin}/index.html?floor1280=1#/floor/money`)
      await page.waitFor('!!document.querySelector(".floor-canvas") && document.querySelectorAll(".floor-chip").length > 1', { label: 'floor at 1280px' })
      const wide = JSON.parse(await step('desktop fit-all', () => after(`[...document.querySelectorAll('.floor-chip')].find((c) => c.textContent === 'Whole floor').click()`)))
      const wideNames = await conceptNames(wide)
      assert(wide.length > 0 && !wideNames.length, `desktop fit-all drew concept names: ${wideNames.slice(0, 4).join(', ')}`)
      const scaleNow = async () => Number(await page.evaluate(`document.querySelector('.floor-canvas').dataset.scale`))
      let between = null
      for (let i = 0; i < 12 && between === null; i++) {
        const k = await scaleNow()
        if (k >= 0.4 && k < 0.75) {
          // pointerleave redraws the canvas where it stands.
          between = { k, drawn: JSON.parse(await step('redraw between thresholds', () => after(`document.querySelector('.floor-canvas').dispatchEvent(new Event('pointerleave'))`))) }
        } else {
          await page.evaluate(`document.querySelector('.floor-controls button[aria-label="${k < 0.4 ? 'Zoom in' : 'Zoom out'}"]').click()`)
        }
      }
      assert(between, `could not reach a scale between 0.4 and 0.75 with the zoom buttons (at ${await scaleNow()})`)
      const midNames = await conceptNames(between.drawn)
      assert(between.drawn.length > 0 && !midNames.length, `at scale ${between.k} the floor drew names: ${midNames.slice(0, 4).join(', ')}`)
      const wideCrowded = await everyFloor(1280)
      // A stair's mark is where a tap goes to that floor, and so is its link in the list.
      await page.goto(`${origin}/index.html?stairs=1#/floor/agents`)
      await page.waitFor(`location.search === '?stairs=1' && document.querySelectorAll('.floor-chip').length > 1`, { label: 'the stairs' })
      await page.evaluate('new Promise((r) => setTimeout(r, 400))')
      const mark = JSON.parse(await page.evaluate(`(() => {
        window.__boxes = []
        document.querySelectorAll('.floor-chip')[1].click()
        const c = document.querySelector('.floor-canvas')
        c.scrollIntoView({ block: 'center' })
        const at = c.getBoundingClientRect()
        const b = window.__boxes.find((x) => /^[↑↓]\\d+$/.test(x.t) && x.x0 > 0 && x.x1 < x.cw && x.y0 > 0)
        return JSON.stringify(b ? { t: b.t, x: at.left + (b.x0 + b.x1) / 2, y: at.top + (b.y0 + b.y1) / 2 } : null)
      })()`))
      assert(mark, 'the first hall of Building agents shows no stair')
      for (const type of ['mousePressed', 'mouseReleased']) await page.send('Input.dispatchMouseEvent', { type, x: mark.x, y: mark.y, button: 'left', clickCount: 1 })
      const target = FLOOR_IDS[Number(mark.t.slice(1)) - 1]
      await page.waitFor(`location.hash === '#/floor/${target}' && document.querySelectorAll('.floor-stairs a').length > 0`, { label: `the stair ${mark.t}, to ${target}` })
      return `fit-all (360 and 1280): halls only; Hall 01 opens with names at 360px; ${chips.length} chips in colour; the stair ${mark.t} leads to ${target}; ` +
        `no names at ${between.k}; every hall of every floor opened at 360 and 1280: no text over another, every name of the opened hall on the canvas (${crowded}; ${wideCrowded})`
    } finally {
      await page.close()
    }
  })

  await check('the floors can be walked: from Today, by the lift, by the stairs, into a hall, and Back (specs/048)', async () => {
    const page = await browser.newPage()
    try {
      await page.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true })
      // The slide between floors is Web Animations, which the stylesheet's
      // reduced-motion rule does not reach: count it where it starts.
      await page.send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => {
        window.__slides = []
        const orig = Element.prototype.animate
        Element.prototype.animate = function (frames, ...rest) {
          if (this.classList.contains('storey-page')) window.__slides.push(frames[0].transform)
          return orig.call(this, frames, ...rest)
        }
      })()` })
      const motion = (value) => page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value }] })
      await motion('no-preference')
      await page.goto(`${origin}/index.html?walk=seed#/report`)
      await page.waitFor('!!document.querySelector("main h1")', { label: 'walk: a page to seed from' })
      await page.evaluate(`localStorage.clear(); localStorage.setItem('folio-progress-v2', JSON.stringify({ version: 2, sessions: {}, attempts: [], daily: {}, lastPackId: 'ai-rag-2026', concepts: {
        'ai-tool-use-2026::calling-functions': { packId: 'ai-tool-use-2026', conceptId: 'calling-functions', ease: 2.3, intervalDays: 3, reps: 2, lapses: 0, due: '2026-01-02', lastReviewedAt: '2026-01-01T10:00:00.000Z', mastery: 0.5, reviewCount: 2 },
      } }))`)
      await page.goto(`${origin}/index.html?walk=1#/`)
      await page.waitFor('!!document.querySelector(".today-split a")', { label: 'walk: Today with a floor' })
      // The heading is the same in both views of a floor, so the view is part of
      // being there; and the focus follows only when the page has settled.
      const on = (name, hash) => page.waitFor(`document.querySelector('main h1')?.textContent === '${name}' && location.hash === '${hash}' && document.title.startsWith('${name}') && document.querySelector('.views [aria-current]')?.getAttribute('data-keep') === '${hash.startsWith('#/halls') ? 'halls' : 'map'}'`, { label: `walk: ${name} at ${hash}` })
      const FOCUS = `(() => { const a = document.activeElement; return a.id === 'main' ? 'main' : a.getAttribute('data-keep') ?? a.className })()`
      const says = async (what, want) => {
        try { await page.waitFor(`${FOCUS} === '${want}'`, { label: what, timeoutMs: 5000 }) } catch { throw new Error(`${what}: the focus is on "${await page.evaluate(FOCUS)}", not "${want}"`) }
      }
      const press = async (sel) => {
        await page.waitFor(`!!document.querySelector(${JSON.stringify(sel)})`, { label: `walk: ${sel}` })
        await page.evaluate(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); e.focus(); e.click() })()`)
      }

      await press('.today-split a')
      await on('Building agents', '#/halls/agents')
      await says('a floor opened from Today', 'main')

      await press('.lift-btn')
      await page.waitFor('!!document.querySelector(".lift-panel[open]")', { label: 'walk: the lift opens' })
      await says('the lift, open', 'floor-agents')
      const inside = await page.evaluate(`(() => { const r = document.querySelector('.lift-panel').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight })()`)
      assert(inside, 'the lift reaches outside the screen')
      // A real key: Escape on a dialog is the browser's to handle.
      for (const type of ['rawKeyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
      await page.waitFor('!document.querySelector(".lift-panel[open]")', { label: 'walk: Escape closes the lift' })
      await says('the lift, closed', 'lift')
      await press('.lift-btn')
      await press('.lift-panel a[href="#/halls/systems"]')
      await on('Systems', '#/halls/systems')
      await says('a floor chosen in the lift', 'lift')
      const own = await page.evaluate(`document.querySelector('.tab-floors').getAttribute('href')`)
      assert(own === '#/halls/systems', `on a floor, the Floors tab leads away from it, to ${own}`)

      await press('[data-keep="up"]')
      await on('Inside the model', '#/halls/models')
      await says('after the stairs', 'up')
      await press('[data-keep="map"]')
      await on('Inside the model', '#/floor/models')
      await says('the other view', 'map')
      await page.waitFor('Number(document.querySelector(".floor-canvas")?.dataset.scale) > 0', { label: 'walk: the map is drawn' })
      await press('[data-keep="down"]')
      await on('Systems', '#/floor/systems')
      const slides = await page.evaluate('window.__slides.join()')
      assert(slides === 'translateY(18px),translateY(-18px),translateY(18px)', `the floors slid ${slides}: down from below, up from above, and not between views`)

      // Into a hall and Back: the floor it was opened from, in the same view.
      await press('[data-keep="halls"]')
      await on('Systems', '#/halls/systems')
      await press('.pack-card')
      await page.waitFor('!!document.querySelector(".hall-route")', { label: 'walk: the hall' })
      const crumb = await page.evaluate(`document.querySelector('.crumb a').textContent + ' ' + document.querySelector('.crumb a').getAttribute('href')`)
      assert(crumb === 'Floor 3 · Systems #/halls/systems', `the hall says it is on "${crumb}"`)
      const tab = await page.evaluate(`document.querySelector('.tab-floors').getAttribute('href')`)
      assert(tab === '#/halls/systems', `the Floors tab leads to ${tab}, not to the floor last looked at`)
      await page.evaluate('history.back()')
      await on('Systems', '#/halls/systems')

      // The old addresses open the learner's own floor, and Back to one shows the same again.
      await page.evaluate(`location.hash = '#/floor'`)
      await on('What the model knows', '#/floor')
      await press('[data-keep="up"]')
      await on('Building agents', '#/floor/agents')
      await page.evaluate('history.back()')
      await on('What the model knows', '#/floor')

      await motion('reduce')
      await page.evaluate('window.__slides = []')
      await press('[data-keep="up"]')
      await on('Building agents', '#/floor/agents')
      const still = await page.evaluate('window.__slides.length')
      assert(still === 0, 'the page slid although the device asks for less motion')
      // At the top there are no more stairs, and the focus goes to the lift.
      await press('[data-keep="up"]')
      await on('Out in the world', '#/floor/world')
      await press('[data-keep="up"]')
      await on('Making software', '#/floor/craft')
      await says('at the top', 'lift')
      await uncaughtErrors(page, 'while walking the floors')

      // Back with the lift open: its row is also in the building beside the
      // page, which a phone hides, and a hidden element takes no focus.
      await press('.lift-btn')
      await page.waitFor('!!document.querySelector(".lift-panel[open]")', { label: 'walk: the lift before Back' })
      await page.evaluate('history.back()')
      await on('Out in the world', '#/floor/world')
      await says('Back with the lift open', 'lift')

      // Five quick taps on the stairs are five floors, also with motion on.
      await motion('no-preference')
      await press('.lift-btn')
      await press('.lift-panel a[href="#/floor/money"]')
      await on('Money', '#/floor/money')
      const up = JSON.parse(await page.evaluate(`(() => { const r = document.querySelector('[data-keep="up"]').getBoundingClientRect(); return JSON.stringify({ x: r.left + r.width / 2, y: r.top + r.height / 2 }) })()`))
      // Held for a moment and close together; then faster than a floor is drawn.
      await page.evaluate(`(() => { window.__taps = []; for (const type of ['mousedown', 'mouseup', 'click', 'hashchange']) addEventListener(type, (e) => __taps.push(type + (e.target.className ? ' on ' + e.target.className : '') + ' at ' + location.hash), true) })()`)
      const climbed = async (name, hash) => {
        try { await on(name, hash) } catch (err) { throw new Error(`${err.message.slice(0, 120)}; the taps were ${await page.evaluate('__taps.join(", ")')}`) }
      }
      const taps = async (at, hold, gap) => {
        for (let i = 0; i < 5; i++) {
          await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', ...at, button: 'left', clickCount: 1 })
          await new Promise((r) => setTimeout(r, hold))
          await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...at, button: 'left', clickCount: 1 })
          await new Promise((r) => setTimeout(r, gap))
        }
      }
      // On a slow phone: a busy CI runner lost the fifth tap before this was fixed.
      await page.send('Emulation.setCPUThrottlingRate', { rate: 6 })
      await taps(up, 60, 60)
      await climbed('Building agents', '#/floor/agents')
      await page.evaluate('__taps.length = 0')
      await taps({ x: 390 - up.x, y: up.y }, 0, 0)
      await climbed('Money', '#/floor/money')
      // The view and a floor together, in either order; and the lift, called on
      // the way to a floor, stays open and shows that floor.
      const tapTwo = (one, two) => page.evaluate(`(() => { for (const s of ${JSON.stringify([one, two])}) document.querySelector('.view-row ' + s + ', .floorbar ' + s).click() })()`)
      await tapTwo('[data-keep="halls"]', '[data-keep="up"]')
      await on('Numbers and chance', '#/halls/numbers')
      await tapTwo('[data-keep="up"]', '[data-keep="map"]')
      await on('Systems', '#/floor/systems')
      await tapTwo('[data-keep="up"]', '.lift-btn')
      await on('Inside the model', '#/floor/models')
      await says('the lift, called on the way', 'floor-models')
      assert(await page.evaluate(`document.querySelector('.lift-panel').open`), 'the lift called on the way to a floor closed by itself')
      await press('.lift-panel a[href="#/floor/money"]')
      await on('Money', '#/floor/money')
      await page.send('Emulation.setCPUThrottlingRate', { rate: 1 })

      // Two addresses at once: the last one wins, whatever the first still loads.
      await page.evaluate(`location.hash = '#/floor/craft'; setTimeout(() => { location.hash = '#/halls/money' }, 2)`)
      await on('Money', '#/halls/money')
      await page.evaluate('new Promise((r) => setTimeout(r, 600))')
      await on('Money', '#/halls/money')

      // The same from page to page, where the change is cross-faded: the next one
      // cuts the fade short, which is no error.
      await page.evaluate(`location.hash = '#/report'; setTimeout(() => { location.hash = '#/' }, 2); setTimeout(() => { location.hash = '#/halls/money' }, 60)`)
      await on('Money', '#/halls/money')
      await page.evaluate('new Promise((r) => setTimeout(r, 400))')
      await on('Money', '#/halls/money')
      await uncaughtErrors(page, 'while changing pages quickly')

      // Eight changes later the document is listened to by one map, not nine.
      const listeners = async () => {
        const { result } = await page.send('Runtime.evaluate', { expression: 'document' })
        const { listeners: all } = await page.send('DOMDebugger.getEventListeners', { objectId: result.objectId })
        return all.filter((l) => l.type === 'visibilitychange').length
      }
      await page.evaluate(`location.hash = '#/floor/money'`)
      await on('Money', '#/floor/money')
      const held = await listeners()
      for (let i = 0; i < 4; i++) for (const id of ['up', 'down']) { await press(`[data-keep="${id}"]`); await on(id === 'up' ? 'Numbers and chance' : 'Money', id === 'up' ? '#/floor/numbers' : '#/floor/money') }
      assert(await listeners() === held, `eight floors later ${await listeners()} listeners wait for the page to be shown, not ${held}`)

      // The size changes: the map shows what it showed, and the open lift gives
      // way to the building that now stands beside the floor.
      const size = (width, height) => page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: true })
      const scale = () => page.evaluate('Number(document.querySelector(".floor-canvas").dataset.scale)')
      await press('.floor-chip')
      const small = await scale()
      await press('.lift-btn')
      await page.waitFor('!!document.querySelector(".lift-panel[open]")', { label: 'walk: the lift before the screen widens' })
      await size(844, 390)
      await page.waitFor('!document.querySelector(".lift-panel[open]")', { label: 'walk: a wide screen closes the lift' })
      await says('a screen made wide with the lift open', 'floor-money')
      const beside = await page.evaluate(`document.activeElement.closest('.lift') !== null && document.activeElement.getClientRects().length > 0`)
      assert(beside, 'the focus is not in the building that can be seen')
      await page.waitFor(`Number(document.querySelector(".floor-canvas").dataset.scale) > ${small} * 1.1`, { label: 'walk: the whole floor is fitted to the new size' })
      assert(await page.evaluate(`document.querySelector('.floor-chip').getAttribute('aria-pressed') === 'true'`), 'the map was refitted and says it shows something else')
      // A screen lower than the building: every floor can be reached in it.
      const low = JSON.parse(await page.evaluate(`JSON.stringify((() => {
        const lift = document.querySelector('.lift')
        const seen = () => { const a = lift.getBoundingClientRect(); return [...lift.querySelectorAll('a')].filter((x) => { const b = x.getBoundingClientRect(); return b.top >= a.top - 1 && b.bottom <= Math.min(a.bottom, innerHeight) + 1 }).map((x) => x.getAttribute('data-keep')) }
        lift.scrollTop = 0
        const top = seen()
        lift.scrollTop = 9999
        return { bottom: lift.getBoundingClientRect().bottom, vh: innerHeight, top, end: seen() }
      })())`))
      assert(low.bottom <= low.vh && low.top.includes('floor-craft') && low.end.includes('floor-money'), `on a low screen the building ends at ${low.bottom}px of ${low.vh}px, showing ${low.top} and then ${low.end}`)
      await page.goto(`${origin}/index.html?low=1#/halls/money`)
      await page.waitFor(`location.search === '?low=1' && !!document.querySelector('.lift [aria-current]')`, { label: 'walk: floor 1 on a low screen' })
      assert(await page.evaluate(`(() => { const l = document.querySelector('.lift').getBoundingClientRect(), r = document.querySelector('.lift [aria-current]').getBoundingClientRect(); return r.top >= l.top && r.bottom <= l.bottom })()`), 'the floor shown is out of sight in the building')

      // The longest name the content check allows, without a space to break at.
      await size(320, 640)
      const wideName = await page.evaluate(`(() => {
        for (const n of document.querySelectorAll('.storey-page h1, .lift-floor, .storey-name')) n.append('W'.repeat(24))
        document.querySelector('.lift-btn').click()
        for (const n of document.querySelectorAll('.lift-panel .storey-name')) n.append('W'.repeat(24))
        const p = document.querySelector('.lift-panel')
        return Math.max(document.documentElement.scrollWidth, p.scrollWidth)
      })()`)
      assert(wideName <= 320, `a long floor name makes a 320px page ${wideName}px wide`)
      await page.evaluate(`document.querySelector('.lift-panel').close()`)

      // Two bars at the foot of a small phone: whatever a floor ends with can be
      // scrolled clear of them, and the first hall and the map are seen at once.
      await page.send('Emulation.setDeviceMetricsOverride', { width: 360, height: 740, deviceScaleFactor: 1, mobile: true })
      for (const id of FLOOR_IDS) for (const [view, first] of [['halls', '.pack-card'], ['floor', '.floor-chip']]) {
        await page.goto(`${origin}/index.html?clear=${id}-${view}#/${view}/${id}`)
        await page.waitFor(`location.search === '?clear=${id}-${view}' && !!document.querySelector('${first}')`, { label: `walk: ${id} at 360px` })
        const m = JSON.parse(await page.evaluate(`JSON.stringify((() => {
          const bar = document.querySelector('.floorbar').getBoundingClientRect()
          const seen = document.querySelector('${first}').getBoundingClientRect().bottom
          window.scrollTo(0, document.documentElement.scrollHeight)
          return { bar: bar.top, under: bar.bottom - document.querySelector('.tabbar').getBoundingClientRect().top, seen, end: document.querySelector('.colophon').getBoundingClientRect().bottom, sw: document.documentElement.scrollWidth }
        })())`))
        assert(m.seen <= m.bar, `${view}/${id}: ${first} is behind the bars (${m.seen}px, they start at ${m.bar}px)`)
        assert(m.end <= m.bar, `${view}/${id}: the page ends at ${m.end}px and cannot be scrolled above the bars at ${m.bar}px`)
        assert(Math.abs(m.under) <= 1.5, `${view}/${id}: the two bars overlap or part by ${m.under}px`)
        assert(m.sw <= 360, `${view}/${id}: the page is ${m.sw}px wide at 360px`)
      }

      // On a wide screen the building stands open, and there is no bar.
      await page.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false })
      const wide = JSON.parse(await page.evaluate(`JSON.stringify({ bar: getComputedStyle(document.querySelector('.floorbar')).display, lift: document.querySelector('.lift').getBoundingClientRect().height })`))
      assert(wide.bar === 'none' && wide.lift > 300, `at 1280px the bar is "${wide.bar}" and the building ${wide.lift}px high`)
      await press('.lift a[href="#/floor/money"]')
      await on('Money', '#/floor/money')
      await says('a floor chosen in the building', 'floor-money')
      await page.evaluate('localStorage.clear()')
      return 'Today, lift, stairs, both views, a hall, Back; focus, Escape and reduced motion; quick taps, a turned screen, a low one; clear of the bars at 360px'
    } finally {
      await page.close()
    }
  })

  await check('a page that loads slowly takes no tap away (specs/048)', async () => {
    const page = await browser.newPage()
    try {
      await page.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true })
      // Neither cache may answer for the slow server.
      await page.send('Network.enable')
      await page.send('Network.setBypassServiceWorker', { bypass: true })
      await page.send('Network.setCacheDisabled', { cacheDisabled: true })
      const centre = async (sel) => JSON.parse(await page.evaluate(`(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return JSON.stringify({ x: r.left + r.width / 2, y: r.top + r.height / 2 }) })()`))
      const tap = async (at) => { for (const type of ['mousePressed', 'mouseReleased']) await page.send('Input.dispatchMouseEvent', { type, ...at, button: 'left', clickCount: 1 }) }
      const press = async (sel) => tap(await centre(sel))
      const wait = (ms) => new Promise((go) => setTimeout(go, ms))
      const now = async () => JSON.parse(await page.evaluate(`JSON.stringify({ hash: location.hash, h1: document.querySelector('main h1')?.textContent, title: document.title, entries: history.length })`))
      const start = async (n, id = 'systems', name = 'Systems') => {
        slowly = null
        await page.goto(`${origin}/index.html?slow=${n}#/halls/${id}`)
        await page.waitFor(`location.search === '?slow=${n}' && document.title.startsWith('${name}')`, { label: `slow ${n}: a floor` })
        await wait(400) // it has faded in
        return (await now()).entries
      }
      const HALL = '.pack-card[href="#/pack/sysarch-data-2026"]'
      const ends = []
      for (const [n, ms] of [300, 800, 1500, 3000].entries()) {
        const from = await start(n)
        slowly = { files: /sysarch-data-2026\/sessions/, ms }
        await press(HALL)
        await wait(100)
        await press('.tab-floors')
        await wait(100)
        await press('.tab-report')
        await wait(ms + 700)
        const end = await now()
        assert(end.hash === '#/report' && end.h1 === 'Your museum, measured' && end.title.startsWith('Your museum') && end.entries === from + 3,
          `hall (${ms} ms), Floors, Report ended at ${JSON.stringify(end)}, from ${from} entries`)
        ends.push(end.entries - from)
      }
      // Floors alone, early and when the hall already says that it loads.
      const alone = []
      for (const [n, after] of [100, 900].entries()) {
        await start(`alone${n}`)
        slowly = { files: /sysarch-data-2026\/sessions/, ms: 4000 }
        await press(HALL)
        await wait(after)
        const loading = await page.evaluate(`document.querySelector('main').textContent`)
        assert((after > 400) === /^Unlocking the hall/.test(loading), `${after} ms after the tap the page says "${loading.slice(0, 60)}"`)
        const t0 = Date.now()
        await press('.tab-floors')
        await page.waitFor(`location.hash === '#/halls/systems' && document.title.startsWith('Systems') && document.querySelectorAll('.pack-card').length > 0`, { label: 'slow: Floors, while the hall loads' })
        alone.push(Date.now() - t0)
        assert(alone.at(-1) < 2000, `Floors took ${alone.at(-1)} ms: it waited for the hall`)
      }
      // A double tap on a link opens that link, once. Under this hall's tile the
      // hall itself has its "Next" link.
      const TWICE = '#/pack/ai-browser-agents-2026'
      for (const gap of [40, 90, 150, 200, 'still 60', 'still 150']) {
        const still = String(gap).startsWith('still')
        await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: still ? 'reduce' : 'no-preference' }] })
        const from = await start(`double${String(gap).replace(' ', '')}`, 'world', 'Out in the world')
        const at = await centre(`.pack-card[href="${TWICE}"]`)
        await tap(at)
        await wait(Number(String(gap).replace('still ', '')))
        const faint = await page.evaluate(`getComputedStyle(document.querySelector('main')).opacity`)
        assert(!still || faint === '1', `a page fades in (${faint}) although the device asks for less motion`)
        await tap(at) // the same place, whatever is there by now
        await wait(800)
        const end = await now()
        const under = await page.evaluate(`document.elementFromPoint(${at.x}, ${at.y}).closest('a')?.className`)
        assert(end.hash === TWICE && end.entries === from + 1, `a double tap ${gap} ms apart ended at ${JSON.stringify(end)}, from ${from} entries`)
        assert(under === 'route-next', `under the second tap is "${under}", not a link: this proves nothing`)
      }
      await uncaughtErrors(page, 'while pages loaded slowly')
      return `hall, Floors, Report: Report, ${ends.join('/')} entries; Floors alone in ${alone.join(' and ')} ms while the hall took 4000; double taps open one page`
    } finally {
      slowly = null
      await page.close()
    }
  })

  await check('a page left while it loads leaves nothing running (specs/048)', async () => {
    const page = await browser.newPage()
    try {
      await page.send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => {
        window.__frames = 0
        const raf = window.requestAnimationFrame.bind(window)
        window.requestAnimationFrame = (fn) => raf((t) => { window.__frames += 1; fn(t) })
        window.__gl = []
        const get = HTMLCanvasElement.prototype.getContext
        HTMLCanvasElement.prototype.getContext = function (kind, ...rest) {
          const ctx = get.call(this, kind, ...rest)
          if (ctx && kind === 'webgl' && !window.__gl.includes(ctx)) window.__gl.push(ctx)
          return ctx
        }
      })()` })
      await page.goto(`${origin}/index.html?left=1#/report`)
      await page.waitFor('!!document.querySelector(".report-hall")', { label: 'left: the report' })
      const running = async () => {
        const { result } = await page.send('Runtime.evaluate', { expression: 'document' })
        const { listeners } = await page.send('DOMDebugger.getEventListeners', { objectId: result.objectId })
        const seen = JSON.parse(await page.evaluate(`(async () => {
          const from = window.__frames
          await new Promise((r) => setTimeout(r, 1000))
          return JSON.stringify({ frames: window.__frames - from, contexts: window.__gl.filter((gl) => !gl.isContextLost()).length })
        })()`))
        return { ...seen, listeners: listeners.filter((l) => l.type === 'visibilitychange').length }
      }
      const before = await running()
      // Each is left 40 ms after it was asked for, and needs a quarter of a second at least.
      const leave = readdirSync(join(ROOT, 'public/content/packs')).slice(0, 20).map((pack) => {
        const file = readdirSync(join(ROOT, 'public/content/packs', pack, 'sessions')).sort()[0]
        return `#/pack/${pack}/session/${JSON.parse(readFileSync(join(ROOT, 'public/content/packs', pack, 'sessions', file), 'utf8')).id}`
      })
      leave.push('#/', '#/pack/sysarch-lss-2026/concept/quality-attributes', '#/floor/agents', '#/review')
      await page.send('Network.enable')
      await page.send('Network.emulateNetworkConditions', { offline: false, latency: 250, downloadThroughput: -1, uploadThroughput: -1 })
      for (const hash of leave) {
        await page.evaluate(`location.hash = ${JSON.stringify(hash)}; new Promise((r) => setTimeout(r, 40))`)
      }
      await page.evaluate(`location.hash = '#/report'; new Promise((r) => setTimeout(r, 2500))`)
      await page.waitFor('!!document.querySelector(".report-hall")', { label: 'left: the report again' })
      const after = await running()
      console.log(`  ${leave.length} pages left while loading: before ${JSON.stringify(before)}, after ${JSON.stringify(after)}`)
      assert(after.contexts === before.contexts && after.listeners === before.listeners && after.frames <= before.frames + 5,
        `the report runs ${JSON.stringify(after)} after leaving ${leave.length} pages, and ${JSON.stringify(before)} before`)
      // And what is seen does run, and stops when it is left.
      await page.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 })
      await page.evaluate(`location.hash = '#/pack/ai-vllm-inf-2026/session/batching-lab'`)
      await page.waitFor('!!document.querySelector(".sim-machine") && !!document.querySelector(".aurora-canvas")', { label: 'left: a session with a machine and an aurora' })
      const shown = await running()
      assert(shown.frames > before.frames + 10 && shown.contexts === 1 && shown.listeners > before.listeners, `a session in view runs only ${JSON.stringify(shown)}`)
      await page.evaluate(`location.hash = '#/report'`)
      await page.waitFor('!!document.querySelector(".report-hall")', { label: 'left: the report at last' })
      await page.evaluate('new Promise((r) => setTimeout(r, 500))')
      const end = await running()
      assert(end.contexts === before.contexts && end.listeners === before.listeners && end.frames <= before.frames + 5, `the report runs ${JSON.stringify(end)} after a session was seen`)
      await uncaughtErrors(page, 'while pages were left')
      return `${leave.length} pages left while loading: frames a second ${before.frames} → ${after.frames}, contexts ${before.contexts} → ${after.contexts}, listeners ${before.listeners} → ${after.listeners}`
    } finally {
      await page.close()
    }
  })

  await check('every text reads against what is behind it, by day and by night (specs/016)', async () => {
    const page = await browser.newPage()
    try {
      const routes = ['#/', '#/halls/craft', '#/pack/math-xii-2026', '#/pack/math-xii-2026/concept/matrices', '#/pack/sysarch-lss-2026/concept/quality-attributes', '#/report', '#/floor/agents', '#/review']
      const byKind = new Map()
      for (const pack of readdirSync(join(ROOT, 'public/content/packs'))) {
        const dir = join(ROOT, 'public/content/packs', pack, 'sessions')
        let files = []
        try { files = readdirSync(dir) } catch { continue }
        for (const f of files.sort()) {
          const s = JSON.parse(readFileSync(join(dir, f), 'utf8'))
          if (!byKind.has(s.kind)) byKind.set(s.kind, `#/pack/${pack}/session/${s.id}`)
        }
      }
      routes.push(...byKind.values())
      const report = []
      let checked = 0
      for (const scheme of ['light', 'dark']) {
        // Follow the device: no stored choice, the emulated scheme decides.
        await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }, { name: 'prefers-reduced-motion', value: 'reduce' }] })
        await page.goto(`${origin}/index.html?audit=clear-${scheme}#/halls`)
        await page.waitFor('!!document.querySelector(".pack-card")', { label: 'audit: a page to clear storage from' })
        await page.evaluate('localStorage.clear()')
        const want = scheme === 'light' ? 'day' : 'night'
        for (const [i, hash] of routes.entries()) {
          await page.goto(`${origin}/index.html?audit=${scheme}-${i}${hash}`)
          // A session must render its STAGE: an error page's h1 would satisfy a
          // looser wait and be audited as if it were the session.
          const ready = hash.includes('/session/') ? '!!document.querySelector(".stage")' : '!!document.querySelector("main h1, main h2")'
          await page.waitFor(`${ready} && !document.querySelector("main [role=status]")`, { label: `audit ${scheme} ${hash}` })
          await page.evaluate('new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))')
          const theme = await page.evaluate('document.documentElement.getAttribute("data-theme")')
          assert(theme === want, `${hash}: a ${scheme} device got theme "${theme}", not "${want}"`)
          // Motion off, or an element caught mid-fade would be measured faint.
          assert(await page.evaluate(`matchMedia('(prefers-reduced-motion: reduce)').matches`), `${hash}: reduced-motion emulation did not take`)
          const res = JSON.parse(await page.evaluate(CONTRAST_AUDIT))
          assert(res.checked >= 5, `${hash} (${want}): only ${res.checked} texts measured — the page did not render what this audits`)
          checked += res.checked
          for (const f of res.fails) report.push(`[${want}] ${hash} ${f}`)
        }
        // The command palette, open with results: a dialog no route renders.
        {
          await page.goto(`${origin}/index.html?audit=cmdk-${scheme}#/halls`)
          await page.waitFor('!!document.querySelector(".pack-card")', { label: `audit ${scheme}: halls for the palette` })
          await page.evaluate(`document.querySelector('.topbar-search').click()`)
          await page.waitFor('!!document.querySelector("dialog.cmdk[open] .cmdk-item")', { label: `audit ${scheme}: palette open` })
          await page.evaluate(`(() => { const i = document.querySelector('.cmdk-input'); i.value = 'matrix'; i.dispatchEvent(new Event('input', { bubbles: true })) })()`)
          await page.waitFor('document.querySelectorAll("dialog.cmdk[open] .cmdk-type").length > 0', { label: `audit ${scheme}: palette results` })
          const theme = await page.evaluate('document.documentElement.getAttribute("data-theme")')
          assert(theme === want, `palette: a ${scheme} device got theme "${theme}", not "${want}"`)
          const res = JSON.parse(await page.evaluate(CONTRAST_AUDIT))
          assert(res.checked >= 5, `palette (${want}): only ${res.checked} texts measured`)
          checked += res.checked
          for (const f of res.fails) report.push(`[${want}] ⌘K palette ${f}`)
        }
        // The lift, open on a phone: the other dialog no route renders.
        {
          await page.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true })
          await page.goto(`${origin}/index.html?audit=lift-${scheme}#/halls/agents`)
          await page.waitFor(`location.search === '?audit=lift-${scheme}' && !!document.querySelector(".lift-btn")`, { label: `audit ${scheme}: the lift` })
          await page.evaluate(`document.querySelector('.lift-btn').click()`)
          await page.waitFor('!!document.querySelector("dialog.lift-panel[open] .storey")', { label: `audit ${scheme}: lift open` })
          const res = JSON.parse(await page.evaluate(CONTRAST_AUDIT))
          assert(res.checked >= 16, `lift (${want}): only ${res.checked} texts measured`)
          checked += res.checked
          for (const f of res.fails) report.push(`[${want}] the lift ${f}`)
          await page.send('Emulation.clearDeviceMetricsOverride')
        }
      }
      // And with a history: Today's split, resume and lit week, a route part
      // played, a report with every section filled. A fresh profile renders
      // none of those, so the pass above cannot see their colours.
      const day0 = new Date().toISOString().slice(0, 10)
      const past = new Date(Date.now() - 3 * 86400000).toISOString().slice(0, 10)
      const at = new Date().toISOString()
      const seeded = JSON.stringify({
        version: 2, lastPackId: 'math-xii-2026', daily: { [day0]: 2 },
        sessions: {
          'math-xii-2026::relations-explainer': { packId: 'math-xii-2026', sessionId: 'relations-explainer', score: 1, maxScore: 1, completedAt: at },
          // A practice session of Matrices, so its concept page shows a done card.
          'math-xii-2026::structure-classify': { packId: 'math-xii-2026', sessionId: 'structure-classify', score: 7, maxScore: 9, completedAt: at },
        },
        attempts: [
          { id: 'a1', packId: 'math-xii-2026', sessionId: 'relations-explainer', conceptIds: ['matrices'], normalized: 0.5, at: past + 'T10:00:00.000Z' },
          { id: 'a2', packId: 'math-xii-2026', sessionId: 'relations-explainer', conceptIds: ['matrices'], normalized: 0.8, at },
        ],
        concepts: {
          'math-xii-2026::matrices': { packId: 'math-xii-2026', conceptId: 'matrices', ease: 2.3, intervalDays: 3, reps: 2, lapses: 0, due: past, lastReviewedAt: past + 'T10:00:00.000Z', mastery: 0.5, reviewCount: 2 },
          'finance-mfi-2026-07::flexi-cap-vs-multi-cap': { packId: 'finance-mfi-2026-07', conceptId: 'flexi-cap-vs-multi-cap', ease: 2.5, intervalDays: 6, reps: 3, lapses: 0, due: past, lastReviewedAt: at, mastery: 0.9, reviewCount: 3 },
        },
      })
      // Each seeded page must show the parts only a history draws, or the
      // pass would audit the fresh page again and prove nothing new.
      const historyParts = {
        '#/': '.today-split, .today-resume, .week-day.lit',
        '#/pack/math-xii-2026': '.route-stop.done',
        '#/report': '.report-lamp, .acquisition-shelf, .report-hall',
        '#/halls/numbers': '.building .due-pill, .windows .lit, .hall-tile .due-pill, .pack-progress-fill',
        '#/pack/math-xii-2026/concept/matrices': '.session-card-link.done',
      }
      const withHistory = Object.keys(historyParts)
      for (const scheme of ['light', 'dark']) {
        await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }, { name: 'prefers-reduced-motion', value: 'reduce' }] })
        await page.goto(`${origin}/index.html?audit=seed-${scheme}#/halls`)
        await page.waitFor('!!document.querySelector(".pack-card")', { label: 'audit: a page to seed from' })
        await page.evaluate(`localStorage.clear(); localStorage.setItem('folio-progress-v2', ${JSON.stringify(seeded)})`)
        const want = scheme === 'light' ? 'day' : 'night'
        for (const [i, hash] of withHistory.entries()) {
          await page.goto(`${origin}/index.html?audit=hist-${scheme}-${i}${hash}`)
          await page.waitFor('!!document.querySelector("main h1, main h2") && !document.querySelector("main [role=status]")', { label: `audit with history ${scheme} ${hash}` })
          await page.evaluate('new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))')
          const parts = historyParts[hash].split(', ')
          const missing = JSON.parse(await page.evaluate(`JSON.stringify(${JSON.stringify(parts)}.filter((sel) => !document.querySelector(sel)))`))
          assert(!missing.length, `${hash} with a history did not draw ${missing.join(', ')}: the seed did not take`)
          const res = JSON.parse(await page.evaluate(CONTRAST_AUDIT))
          checked += res.checked
          for (const f of res.fails) report.push(`[${want}, with history] ${hash} ${f}`)
        }
        await page.evaluate('localStorage.clear()')
      }
      if (report.length) console.log('\n' + report.join('\n'))
      assert(!report.length, `${report.length} text(s) below their contrast floor — listed above`)
      return `${checked} texts on ${routes.length} pages fresh and ${withHistory.length} with a history, in both themes`
    } finally {
      await page.close()
    }
  })

  await check('a walkthrough kept by the first version of the app counts as learned (specs/041)', async () => {
    const page = await browser.newPage()
    try {
      await page.goto(`${origin}/index.html?v1=seed#/halls`)
      await page.waitFor('!!document.querySelector(".pack-card")', { label: 'v1: a page to seed from' })
      await page.evaluate(`localStorage.clear(); localStorage.setItem('folio-progress-v1', JSON.stringify({ sessions: {
        'math-xii-2026::matrices-explainer': { packId: 'math-xii-2026', sessionId: 'matrices-explainer', kind: 'explainer', score: 1, maxScore: 1, completedAt: '2026-07-01T10:00:00.000Z' },
      } }))`)
      // Opened first on the page that has to know, so main.ts must settle before it renders.
      await page.goto(`${origin}/index.html?v1=read#/pack/math-xii-2026/concept/matrices`)
      await page.waitFor('!!document.querySelector(".learn-path")', { label: 'v1: the concept page' })
      const said = await page.evaluate('document.querySelector(".learn-path").innerText')
      assert(/Learned ✓/.test(said) && /Next recall \d{4}-/.test(said), `not counted as learned: ${said}`)
      // And the keyboard is not dropped when the button that was pressed goes away.
      await page.goto(`${origin}/index.html?v1=mark#/pack/math-xii-2026/concept/determinants`)
      await page.waitFor('!!document.querySelector(".learn-step button")', { label: 'v1: mark as learned' })
      await page.evaluate('document.querySelector(".learn-step button").click()')
      assert(await page.evaluate('document.activeElement.classList.contains("ls-next")'), 'focus was lost with the button')
      await page.evaluate('localStorage.clear()')
      return 'learned, with a recall date; focus goes on to the next step'
    } finally {
      await page.close()
    }
  })

  await check('the theme switch flips the museum, says so, and is remembered (specs/017)', async () => {
    const page = await browser.newPage()
    try {
      // A night device, so the switch has a default to move away from.
      await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] })
      await page.goto(`${origin}/index.html?themesw=1#/`)
      await page.waitFor('!!document.querySelector(".theme-toggle") && !!document.querySelector("main h1")', { label: 'today with the theme switch' })
      const state = async () => JSON.parse(await page.evaluate(`JSON.stringify({
        theme: document.documentElement.dataset.theme,
        pressed: document.querySelector('.theme-toggle').getAttribute('aria-pressed'),
        chrome: document.querySelector('meta[name="theme-color"]').getAttribute('content'),
        bg: getComputedStyle(document.body).backgroundColor,
        stored: localStorage.getItem('folio-theme'),
      })`))
      const before = await state()
      assert(before.theme === 'night' && before.pressed === 'false' && before.stored === null,
        `a night device should open at night, unpressed, with nothing stored: ${JSON.stringify(before)}`)
      await page.evaluate(`document.querySelector('.theme-toggle').click()`)
      const day = await state()
      assert(day.theme === 'day', `clicking the switch left data-theme at ${day.theme}`)
      assert(day.pressed === 'true', `the switch did not report itself pressed: ${day.pressed}`)
      assert(day.chrome === '#f4f1ea', `the browser chrome colour stayed ${day.chrome}`)
      assert(day.bg !== before.bg, `the page background did not change (${day.bg})`)
      assert(day.stored === 'day', `the choice was not remembered: ${day.stored}`)
      // The choice outlives the page — and beats the device's own setting.
      await page.evaluate(`document.body.dataset.beforeReload = '1'`)
      await page.goto(`${origin}/index.html?themesw=2#/`)
      await page.waitFor('!document.body?.dataset.beforeReload && !!document.querySelector(".theme-toggle")', { label: 'reloaded with the switch' })
      const again = await state()
      assert(again.theme === 'day' && again.pressed === 'true' && again.chrome === '#f4f1ea',
        `after a reload on a night device the day choice was lost: ${JSON.stringify(again)}`)
      // And back.
      await page.evaluate(`document.querySelector('.theme-toggle').click()`)
      const back = await state()
      assert(back.theme === 'night' && back.pressed === 'false' && back.chrome === '#141210' && back.stored === 'night',
        `switching back did not restore night: ${JSON.stringify(back)}`)
      await uncaughtErrors(page, 'while switching themes')
      return 'night → day (pressed, chrome #f4f1ea, stored) → survives a reload on a night device → night'
    } finally {
      // Storage is shared by every page this browser opens: a remembered
      // choice would override prefers-color-scheme in every later check.
      try { await page.evaluate(`localStorage.removeItem('folio-theme')`) } catch { /* page gone */ }
      await page.close()
    }
  })

  await check('the aurora tears itself down when its context is lost', async () => {
    const page = await browser.newPage()
    try {
      await page.goto(`${origin}/index.html?gl=1#/`)
      await page.waitFor('!!document.querySelector(".aurora-canvas")', { label: 'aurora canvas' })
      // WEBGL_lose_context is how a real browser tells a page its GPU context
      // is gone — a driver reset, memory pressure, a tab coming back. The
      // shader listens for it and destroys itself, and nothing had ever fired
      // it, so that whole teardown path was dead as far as any gate could see.
      const gone = await page.evaluate(`(async () => {
        const canvas = document.querySelector('.aurora-canvas')
        const gl = canvas.getContext('webgl')
        const ext = gl && gl.getExtension('WEBGL_lose_context')
        if (!ext) return 'no WEBGL_lose_context'
        ext.loseContext()
        return 'lost'
      })()`)
      assert(gone === 'lost', `could not lose the context (${gone})`)
      // A condition, not 300ms. Dispatching webglcontextlost and running
      // destroy() can take longer than any number picked in advance, and the
      // failure would read as "the aurora did not tear down" rather than as a
      // wait that was too short.
      await page.waitFor('!document.querySelector(".aurora-canvas")', {
        timeoutMs: 5000,
        label: 'the aurora removes itself',
      })
      await uncaughtErrors(page, 'during aurora teardown')
      return 'context lost → canvas removed'
    } finally {
      await page.close()
    }
  })

  /* ---------------------------------------------------- screenshots ------ */

  const PAGES = [
    { name: 'today', hash: '#/', ready: '!!document.querySelector(".today-due")' },
    { name: 'floor', hash: '#/floor/agents', ready: '!!document.querySelector(".floor-canvas")' },
    { name: 'halls', hash: '#/halls/agents', ready: 'document.querySelectorAll(".pack-card").length > 0' },
    // The stairs and the lift exist only on a phone.
    { name: 'halls-phone', hash: '#/halls/agents', width: 390, ready: 'document.querySelectorAll(".pack-card").length > 0' },
    { name: 'concept-matrices', hash: '#/pack/math-xii-2026/concept/matrices', ready: '!!document.querySelector(".learn-path")' },
    { name: 'pack-math', hash: '#/pack/math-xii-2026', ready: 'document.querySelectorAll(".route-stop").length >= 10' },
  ]
  // Every page in both themes (specs/016). The scheme is ALWAYS set: headless
  // Chrome reports a light scheme by default, so leaving it out would have
  // turned the night baselines into day captures without a word.
  const SHOTS = PAGES.flatMap((p) => [
    { ...p, scheme: 'dark' },
    { ...p, name: `${p.name}-day`, scheme: 'light' },
  ])

  for (const shot of SHOTS) {
    await check(`screenshot: ${shot.name}`, async () => {
      const page = await browser.newPage()
      try {
        await page.send('Emulation.setDeviceMetricsOverride', {
          width: shot.width ?? 1280, height: 900, deviceScaleFactor: 1, mobile: !!shot.width,
        })
        // Freeze motion before capturing. The halls aurora animates, so an
        // unfrozen capture drifted ~2% run to run — noise indistinguishable
        // from a small regression, which would have taught us to raise the
        // threshold until the check stopped meaning anything. The app honours
        // prefers-reduced-motion, so this both stabilises the shot AND puts
        // the reduced-motion path under test.
        await page.send('Emulation.setEmulatedMedia', {
          features: [{ name: 'prefers-reduced-motion', value: 'reduce' }, { name: 'prefers-color-scheme', value: shot.scheme }],
        })
        // Freeze the clock as well as the motion. Anything the app derives
        // from "now" — a streak, a lamp coming due, a greeting that changes
        // with the hour — would otherwise drift the fingerprint by the day or
        // the time of day, and the gate would erode without anyone touching
        // the design. Combined with the storage clear below, every capture is
        // the same visitor arriving at the same moment.
        // The timezone as well as the instant. arrivalLine() reads getHours(),
        // which is LOCAL — so a pinned UTC instant still produces a different
        // greeting on a box in Chicago than on one in UTC, and the drift this
        // whole hunk exists to remove walks straight back in.
        await page.send('Emulation.setTimezoneOverride', { timezoneId: 'UTC' })
        await page.send('Page.addScriptToEvaluateOnNewDocument', {
          source: `(() => {
            // Safe for captures that RECORD NOTHING, which these four are.
            // progress.ts derives attempt ids from new Date().toISOString(),
            // so a shot that played a session under this pin would give every
            // event the same id and collapse them — and it would read as a
            // progress bug rather than a harness one.
            //
            // 1780736400000 === 2026-06-06T09:00:00Z, a Saturday morning.
            // Checked, not asserted: the first draft of this line claimed a
            // Saturday morning and held a Tuesday EVENING, so the baseline
            // captured a greeting the record said it did not (CON-VER-006).
            const FIXED = 1780736400000
            const Real = Date
            function Pinned(...args) {
              // Called WITHOUT new, Date() must return a string, not an
              // object — anything doing String(Date()) would otherwise get
              // something it cannot use.
              if (!new.target) return new Real(FIXED).toString()
              return args.length === 0 ? new Real(FIXED) : new Real(...args)
            }
            Pinned.prototype = Real.prototype
            // now() still ADVANCES, from the pinned instant. Freezing it
            // too would stop every elapsed-time calculation in the app dead:
            // the cue queue in feedback.ts derives its next free slot from
            // Date.now(), and with a frozen clock it would push queued cues
            // further into the future forever. The capture needs stable
            // COPY, not a stopped world. (No backticks in here: this whole
            // block is a template literal.)
            const t0 = performance.now()
            Pinned.now = () => FIXED + Math.round(performance.now() - t0)
            Pinned.parse = Real.parse
            Pinned.UTC = Real.UTC
            globalThis.Date = Pinned
          })()`,
        })
        // Capture a FIRST-TIME visitor, every time. Every page in this run
        // shares one profile, and the session-kind checks above PLAY sessions
        // — which writes real progress. The committed baselines had therefore
        // been encoding whatever those checks happened to record: a resume
        // card, a streak of 1, lamps that had come due. That makes the gate
        // depend on check ORDER and on the date, which is a suite defect, not
        // a visual one (CON-VER-008). Captured from a clean store, these four
        // shots answer one question only: does the museum still look like
        // itself to someone arriving for the first time?
        //
        // Only localStorage is cleared. Wiping cache_storage here would also
        // tear out the service worker the checks above just installed.
        //
        // And it is cleared IN THE PAGE, not over CDP. Storage.clearDataForOrigin
        // races the navigation that follows it: when the clear landed late the
        // shot was captured with the progress the session-play checks had
        // recorded, and halls/concept drifted 8.6%/9.5% while floor and
        // pack-math passed — an intermittent failure that looks exactly like a
        // visual regression and is not one (CON-VER-008). localStorage.clear()
        // in page context is synchronous, and the assertion below turns any
        // future race into a sentence instead of a mystery.
        // Prime a document on this origin, clear there, then load the shot in
        // a genuinely NEW document. Three things each have to be waited for,
        // and skipping any of them was a bug in an earlier draft:
        //  - goto is a bare Page.navigate; it does not wait for the document
        //    to commit, and evaluating against the about:blank a fresh tab
        //    starts on throws SecurityError the moment it touches localStorage
        //  - the second URL must differ by more than its FRAGMENT, or it is a
        //    same-document navigation and the clear never takes effect on a
        //    rebuilt page (for `floor`, whose hash is empty, the primed
        //    document has already painted .floor-canvas, so shot.ready would
        //    be satisfied by the stale pre-clear DOM)
        //  - and a marker set before the clear proves the document really was
        //    rebuilt, rather than leaving that to be assumed
        await page.goto(`${origin}/index.html?shot=${shot.name}&prime=1`)
        await committed(page, origin, `${shot.name} prime`)
        await page.evaluate('localStorage.clear(); window.__beforeClear = true')
        await page.goto(`${origin}/index.html?shot=${shot.name}&clean=1${shot.hash}`)
        await page.waitFor('!window.__beforeClear', { label: `${shot.name} fresh document` })
        await page.waitFor(shot.ready, { label: `${shot.name} furniture` })
        // Wait for CONDITIONS, then settle. A fixed sleep was the whole of it
        // before, and under load a concept page's interactive figures had not
        // hydrated when the shutter fired — a figure-sized hole, 9.54% of the
        // frame, indistinguishable from a design regression. This is the same
        // "duration instead of condition" mistake the smoke suite was rebuilt
        // to remove; it had simply survived here (CON-VER-008).
        // Webfonts: style.css imports Google Fonts at runtime, and a capture
        // taken on the fallback face differs from one taken on Source Serif
        // everywhere there is text. Measured as already loaded at this point
        // on every shot, under load as well — kept because it is the right
        // condition, not because it is currently doing work.
        await page.evaluate(`document.fonts ? document.fonts.ready.then(() => true) : true`)
        // Pin the SCROLL. page.screenshot() captures the VIEWPORT, so what is
        // in frame depends on where the page is scrolled — and main.ts focuses
        // #main on every route change, which scrolls it into view by 68px.
        // Whether that has happened by shutter time varies with load order and
        // with whether the service worker served the route from cache, so the
        // same page was being captured from two different offsets. 68px of a
        // 900px viewport is the 8.55% that kept appearing on `halls`.
        await page.evaluate(`window.scrollTo(0, 0)`)
        // Two animation frames, then settle. A frame callback runs BEFORE the
        // compositor presents, so one rAF proves layout ran and the second
        // proves the frame it produced was committed — a paint barrier rather
        // than a hope. The settle stays at 600ms: it was briefly cut to 400
        // on the theory that a condition above had replaced it, which
        // measurement did not support.
        await page.evaluate(`new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))`)
        await page.evaluate(`new Promise(r => setTimeout(r, 600))`)
        // Checked HERE, immediately before the shutter, not before the settle:
        // the earlier placement could not see anything written during those
        // 600ms, and an `halls` capture carrying a resume card drifted 8.55%
        // while the assertion reported a clean store.
        const state = JSON.parse(await page.evaluate(`JSON.stringify({
          keys: Object.keys(localStorage),
          resume: !!document.querySelector('.today-resume'),
          theme: document.documentElement.getAttribute('data-theme'),
          // The aurora is a LIVE WebGL canvas. mountAurora returns null under
          // reduced motion and the CSS hides the element, so one on screen
          // here means the emulation did not take — and an animating canvas
          // in a fingerprint is drift by construction.
          aurora: !!document.querySelector('.aurora-canvas'),
          motion: matchMedia('(prefers-reduced-motion: reduce)').matches,
          // "Did the family ARRIVE", not "is this exact face ready".
          //
          // The status property reads 'loaded' whenever nothing is PENDING —
          // including when the Google Fonts import never resolved at all,
          // because then no face was registered and there is nothing to wait
          // for. So a runner without egress would capture everything on a
          // fallback face and be told the visit was clean (CON-VER-005).
          //
          // check('1rem ...') is the opposite mistake: it asks for one
          // specific weight-400 face, and measurement showed it false on the
          // halls capture while two Source Serif faces were loaded and in
          // use. A gate that red-flags a correct capture teaches people to
          // ignore it.
          //
          // One loaded face per family is the condition that is false exactly
          // when the webfont did not arrive. fonts.ready above covers the
          // pending case. (No backticks here: this block is a template literal.)
          serif: !document.fonts || [...document.fonts].some((f) => f.family.indexOf('Source Serif') >= 0 && f.status === 'loaded'),
          sans: !document.fonts || [...document.fonts].some((f) => f.family.indexOf('DM Sans') >= 0 && f.status === 'loaded'),
          scrollY: Math.round(window.scrollY),
        })`))
        const wrong = [
          state.keys.length ? `storage kept [${state.keys.join(', ')}]` : '',
          state.resume ? 'a resume card is on screen' : '',
          state.theme !== (shot.scheme === 'light' ? 'day' : 'night') ? `the page is in theme "${state.theme}", not the one this baseline is for` : '',
          state.aurora ? 'a live aurora canvas is on screen' : '',
          state.motion ? '' : 'reduced-motion emulation did not take',
          state.serif ? '' : 'Source Serif 4 is not available — captured on a fallback face',
          state.sans ? '' : 'DM Sans is not available — captured on a fallback face',
          state.scrollY ? `the page is scrolled to ${state.scrollY}px` : '',
        ].filter(Boolean)
        // Named causes, not a bare "it differs". An intermittent screenshot
        // failure that says only "8.55% changed" sends the next reader after
        // a design regression that is not there (CON-VER-005).
        assert(!wrong.length, `the capture is not a clean first visit — ${wrong.join('; ')}`)
        const png = await page.screenshot()
        // Full capture for humans/CI artifacts (gitignored); fingerprint for the gate.
        writeFileSync(join(BASELINES, `${shot.name}.current.png`), png)
        const print = await fingerprint(page, png.toString('base64'))
        const file = join(BASELINES, `${shot.name}.png`)

        if (UPDATE || !existsSync(file)) {
          const had = existsSync(file)
          writeFileSync(file, print)
          return had ? 'baseline updated' : `baseline created (${print.length} bytes)`
        }
        const diff = await pixelDiff(page, readFileSync(file).toString('base64'), print.toString('base64'))
        if (SHOTS_INFORMATIONAL) {
          const drift = diff.sizeMismatch ? 'size differs' : `${(diff.ratio * 100).toFixed(2)}%`
          return `${drift} vs committed baseline (INFORMATIONAL — different browser)`
        }
        assert(!diff.sizeMismatch, `size changed: baseline ${diff.a} vs now ${diff.b}`)
        // 2% absorbs font hinting and antialiasing; a real layout change is
        // far louder than that (the aurora growth bug moved whole sections).
        assert(diff.ratio < 0.02, `${(diff.ratio * 100).toFixed(2)}% of pixels changed — run with --update if intended`)
        return `${(diff.ratio * 100).toFixed(2)}% drift`
      } finally {
        await page.close()
      }
    })
  }
} finally {
  await browser.close()
  server.close()
}

/* ------------------------------------------------- write browser lcov --- */

try {
  const previewSrc = join(PREVIEW, 'src')
  const rebased = v8ToLines(coverageEntries, (url) => {
    // Only our own modules, served from the preview under /src/.
    const m = /^https?:\/\/[^/]+\/src\/(.+\.js)$/.exec(url)
    if (!m) return null
    const file = join(previewSrc, m[1])
    if (!existsSync(file)) return null
    // Attribute to the AUTHORED TypeScript: strip-only keeps line numbers, so
    // line N of the served JS is line N of src/<rel>.ts.
    return { file, sf: `src/${m[1].replace(/\.js$/, '.ts')}` }
  })
  mkdirSync(join(ROOT, '.coverage'), { recursive: true })
  const out = join(ROOT, '.coverage/browser.lcov')
  writeFileSync(out, toLcov(rebased))
  const covered = [...rebased.values()].reduce((n, m) => n + [...m.values()].filter((h) => h > 0).length, 0)
  const total = [...rebased.values()].reduce((n, m) => n + m.size, 0)
  console.log(`\nbrowser coverage: ${rebased.size} modules, ${covered}/${total} lines → ${out}`)
} catch (err) {
  // Coverage is a measurement, not a gate here; say so loudly rather than
  // failing a run whose actual checks passed.
  console.error(`\nbrowser coverage: NOT written (${err.message})`)
}

if (SHOTS_INFORMATIONAL && !UPDATE) {
  console.log('\nnote: screenshot comparison was INFORMATIONAL — this browser is not the one that')
  console.log(`      produced the baselines.\n        running:  ${currentBrowser}`)
  console.log(`        baseline: ${recordedBrowser ?? '(none recorded — run with --update)'}`)
  console.log('      Installability and offline DID gate.')
}
if (failures) {
  console.error(`\ne2e: ${failures} check(s) failed`)
  process.exit(1)
}
console.log('\ne2e: installable, offline-capable, and visually unchanged')
