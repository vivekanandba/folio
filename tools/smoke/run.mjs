// Boot smoke — the class of bug unit tests can't see.
//
// Builds the dependency-free preview, serves it, drives headless Chromium
// over the key routes, and asserts each page actually BOOTED with its key
// furniture present. This is the net for blank-page regressions: the halls
// aurora feedback loop, the dead preview module graph, the focus-ring bands —
// all shipped invisible to lint/tsc/unit tests.
//
// Runs identically on the offline dev box (playwright-cached chromium) and
// in CI (preinstalled google-chrome). Zero npm dependencies.
//
//   node tools/smoke/run.mjs        (or: npm run smoke)
//
// Readiness is a CONDITION, not a duration. This suite used to dump the DOM
// when `--virtual-time-budget` expired, but that budget runs on a virtual
// clock the app's own timers burn through, so Chrome sometimes dumped a
// half-loaded page and the run was reported as "page did not boot". Measured
// on 2026-09-20: the failing run finished in 1566ms having served 49 requests;
// the passing run took 2030ms and served 63. The faster run was the broken
// one. Each check now names the furniture it waits for, via CDP.

import { execFileSync, execSync } from 'node:child_process'
import { createReadStream, existsSync, globSync, mkdtempSync, rmSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { extname, join } from 'node:path'
import { launch } from '../e2e/cdp.mjs'
import { findChrome } from '../e2e/chrome.mjs'

const ROOT = new URL('../..', import.meta.url).pathname
// Private, for the reason tools/preview/build.mjs gives: a shared .preview/
// can be rebuilt under a server that is reading it.
const PREVIEW = mkdtempSync(join(tmpdir(), 'folio-preview-'))
process.on('exit', () => rmSync(PREVIEW, { recursive: true, force: true }))

/* ------------------------------------------------------------ browser --- */

/* ------------------------------------------------------------- server --- */

const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.md': 'text/markdown', '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json',
}

/**
 * What the server itself saw, by path: arrived, finished, aborted. specs/015
 * task 18d — under load some module requests come back status 0 in the
 * browser, and this is what tells "never reached us" from "reached us and was
 * dropped". Aborts are logged as they happen.
 */
const served = new Map()

function serve(dir, port) {
  const server = createServer((req, res) => {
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

/* -------------------------------------------------------------- checks --- */

/** Each route asserts the page BOOTED (not blank) + its key furniture. */
const CHECKS = [
  {
    name: 'today (home) boots, aurora canvas height is sane',
    ready: "!!document.querySelector('.today-due') && !!document.querySelector('.today-week')",
    hash: '#/',
    assert: (dom) => {
      mustMatch(dom, /class="primary today-start"/, 'the way in is offered')
      mustMatch(dom, /class="week-strip"/, 'the week is drawn')
      // The PR #29 bug class: an in-flow aurora canvas grows without bound.
      const m = dom.match(/class="aurora-canvas"[^>]*height="(\d+)"/)
      if (m && Number(m[1]) > 700) {
        throw new Error(`aurora canvas height ${m[1]}px — layout feedback loop is back`)
      }
    },
  },
  {
    name: 'floor boots with its map',
    ready: "!!document.querySelector('.floor-canvas')",
    hash: '#/floor',
    assert: (dom) => {
      mustMatch(dom, /class="floor-canvas"/, 'floor canvas present')
      mustMatch(dom, /Floor <span class="plaque-num">1<\/span> of \d/, 'the floor says which it is')
      mustMatch(dom, /class="building"/, 'the way to the other floors is present')
    },
  },
  {
    name: 'floor boots with its halls as tiles',
    ready: "document.querySelectorAll('.pack-card').length > 0",
    hash: '#/halls',
    assert: (dom) => {
      const tiles = dom.match(/class="pack-card hall-tile hall-/g)?.length ?? 0
      if (tiles < 3) throw new Error(`only ${tiles} hall tiles rendered`)
    },
  },
  {
    name: 'concept page boots with live machines',
    ready: "!!document.querySelector('.sim-machine') && !!document.querySelector('.learn-path')",
    hash: '#/pack/sysarch-lss-2026/concept/quality-attributes',
    assert: (dom) => {
      mustMatch(dom, /Exhibit/, 'plaque present')
      mustMatch(dom, /class="sim-machine"/, 'sim embeds mounted')
      mustMatch(dom, /class="learn-path"/, 'learn rail present')
    },
  },
  {
    name: 'storage concept boots with both of its machines',
    ready: "document.querySelectorAll('.sim-machine').length >= 2",
    hash: '#/pack/sysarch-data-2026/concept/replication-and-cap',
    assert: (dom) => {
      mustMatch(dom, /Leader and followers/, 'replication machine mounted')
      mustMatch(dom, /Turn the quorum knobs/, 'quorum machine mounted')
    },
  },
  {
    name: 'pack page draws its route',
    ready: "document.querySelectorAll('.route-stop').length >= 10",
    hash: '#/pack/finance-mfi-2026-07',
    assert: (dom) => {
      const stops = dom.match(/class="route-stop /g)?.length ?? 0
      if (stops < 10) throw new Error(`only ${stops} route stops rendered`)
      mustMatch(dom, /class="station/, 'stations present')
    },
  },
  {
    name: 'SDD pack concept page boots',
    ready: "!!document.querySelector('.learn-path') && document.body.textContent.includes('plan.md')",
    hash: '#/pack/ai-sdd-2026/concept/feature-cycle',
    assert: (dom) => {
      mustMatch(dom, /Exhibit/, 'plaque present')
      mustMatch(dom, /plan\.md/, 'concept content rendered')
      mustMatch(dom, /class="learn-path"/, 'learn rail present')
    },
  },
  {
    name: 'curator report boots',
    ready: "document.body.textContent.includes('The ledger')",
    hash: '#/report',
    assert: (dom) => {
      mustMatch(dom, /Your museum, measured|Curator/, 'report heading present')
      mustMatch(dom, /The ledger/, 'ledger present')
    },
  },
]

function mustMatch(dom, re, label) {
  if (!re.test(dom)) throw new Error(`missing: ${label} (${re})`)
}

/* ---------------------------------------------------------------- main --- */

console.log('building preview…')
execFileSync(process.execPath, ['--experimental-strip-types', join(ROOT, 'tools/preview/build.mjs'), '--out', PREVIEW], {
  stdio: 'inherit',
})

const chrome = findChrome()
if (!chrome) {
  console.error('smoke: no Chromium found (set CHROME_BIN)')
  process.exit(2)
}
console.log(`chromium: ${chrome}`)

// Port 0, as in the e2e: a fixed port collides when two runs share a box.
const server = await serve(PREVIEW, 0)
const PORT = server.address().port
const browser = await launch(chrome)
let failures = 0
try {
  for (const check of CHECKS) {
    const url = `http://127.0.0.1:${PORT}/index.html${check.hash}`
    const page = await browser.newPage()
    try {
      await page.goto(url)
      // Wait for the furniture this route is defined by — never for a clock.
      try {
        await page.waitFor(check.ready, { timeoutMs: 15000, label: `${check.name} furniture` })
      } catch (err) {
        // Say what WAS there. "Timed out" alone cannot tell a slow page from
        // one that threw and will never finish (CON-VER-005).
        const seen = await page.evaluate(`JSON.stringify({
          url: location.href,
          readyState: document.readyState,
          main: (document.querySelector('main')?.textContent ?? '').trim().slice(0, 160),
          // Whether the app ran at all, and how far the module graph got.
          appChildren: document.getElementById('app')?.childElementCount ?? -1,
          modules: performance.getEntriesByType('resource').filter((r) => r.name.includes('/src/')).length,
          lastModules: performance.getEntriesByType('resource').filter((r) => r.name.includes('/src/')).slice(-3).map((r) => r.name.replace(location.origin, '') + ' ' + Math.round(r.duration) + 'ms'),
          // A module that fails to LOAD fires its error on the script element,
          // which a window error collector never sees — but its status shows.
          notOk: performance.getEntriesByType('resource').filter((r) => r.responseStatus !== 200).map((r) => r.name.replace(location.origin, '') + ' ' + r.responseStatus + ' ' + r.transferSize + 'B'),
          errors: Array.isArray(window.__e2eErrors) ? window.__e2eErrors.slice(0, 3) : 'collector missing',
        })`).catch((e) => `(could not read the page: ${e.message})`)
        // And the server's side of every request the page saw fail.
        let server = ''
        try {
          const failed = JSON.parse(seen).notOk.filter((n) => n.startsWith('/')).map((n) => n.split(' ')[0])
          server = `; server saw ${JSON.stringify(Object.fromEntries(failed.map((f) => [f, served.get(f) ?? 'NEVER ARRIVED'])))}`
        } catch { /* the page could not be read; seen already says so */ }
        const chrome = `; chrome stderr ${browser.stderr.bytes}B, last: ${JSON.stringify(browser.stderr.tail.slice(-4))}`
        throw new Error(`${err.message}; saw ${seen}${server}${chrome}`)
      }
      check.assert(await page.content())
      console.log(`✓ ${check.name}`)
    } catch (e) {
      failures++
      console.error(`✗ ${check.name}: ${e.message}`)
    } finally {
      await page.close()
    }
  }
} finally {
  await browser.close()
  server.close()
}

if (failures) {
  console.error(`\nsmoke: ${failures} route(s) failed`)
  process.exit(1)
}
console.log('\nsmoke: all routes boot clean')
