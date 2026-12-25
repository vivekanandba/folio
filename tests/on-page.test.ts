// What a page keeps running runs only while the page shows it (review of
// PR #127). A page left while it loads used to finish out of sight and start
// its loops there, for as long as the tab was open.

import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { installDomStub } from './support/dom-stub.ts'
import { installModuleHooks } from './support/module-hooks.mjs'

installModuleHooks()
const { document } = installDomStub()
const SRC = new URL('../src/', import.meta.url).pathname
const PUBLIC = new URL('../public/', import.meta.url).pathname

/* ------------------------------------------------------------- counted --- */

// Frames that run, unlike the stub's three: a loop is one that never stops asking.
let asked = 0
const frame = (fn: (t: number) => void): number => {
  asked += 1
  const id = setTimeout(() => fn(performance.now()), 1)
  id.unref()
  return id as unknown as number
}
Object.assign(globalThis, { requestAnimationFrame: frame, cancelAnimationFrame: clearTimeout })
/** GPU contexts that were made and not given up. */
let contexts = 0
type Proto = { getContext(kind: string): unknown }
const proto = (globalThis as unknown as { HTMLElement: { prototype: Proto } }).HTMLElement.prototype
const flat = proto.getContext
proto.getContext = function (this: object, kind: string): unknown {
  if (kind !== 'webgl') return flat.call(this, kind)
  contexts += 1
  const lose = { loseContext: () => { contexts -= 1 } }
  return new Proxy({}, { get: (_, name) => (name === 'getExtension' ? () => lose : typeof name === 'string' && /^[A-Z_]+$/.test(name) ? 1 : () => 1) })
}
const observers = { live: 0 }
for (const name of ['ResizeObserver', 'IntersectionObserver']) {
  ;(globalThis as Record<string, unknown>)[name] = class {
    on = false
    observe(): void { if (!this.on) { this.on = true; observers.live += 1 } }
    disconnect(): void { if (this.on) { this.on = false; observers.live -= 1 } }
  }
}
const running = async (): Promise<{ frames: boolean; listeners: number; contexts: number; observers: number }> => {
  await wait(20)
  const before = asked
  await wait(30)
  return { frames: asked > before, listeners: document.listenerCount('visibilitychange'), contexts, observers: observers.live }
}
const NOTHING = { frames: false, listeners: 0, contexts: 0, observers: 0 }

/* ---------------------------------------------------------- the network --- */

let slow: RegExp | null = null
let waiting: (() => void)[] = []
globalThis.fetch = (async (input: string | URL) => {
  const path = String(input).replace(/^\//, '')
  if (slow?.test(path)) await new Promise<void>((go) => { waiting.push(go) })
  const body = readFileSync(join(PUBLIC, path), 'utf8')
  return { ok: true, status: 200, json: async () => JSON.parse(body), text: async () => body } as Response
}) as typeof fetch
const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))
const letGo = (): void => {
  slow = null
  for (const go of waiting.splice(0)) go()
}
const app = document.createElement('div')
app.id = 'app'
document.body.append(app)
location.hash = '#/nowhere'
await import('../src/main.ts')
const { onPage } = await import('../src/on-page.ts')
const { renderSession } = await import('../src/pages/session.ts')
await wait(20)

/** A page for each route main.ts knows; where there is one, a file only it asks for. */
const PAGES: Record<string, [string, RegExp?][]> = {
  // First: every page after it finds the index loaded.
  map: [['#/floor/agents', /content\/index\.json/]],
  today: [['#/', /finance-mfi-2026-07\/sessions/]],
  halls: [['#/halls/agents']],
  review: [['#/review']],
  report: [['#/report']],
  pack: [['#/pack/ai-tabular-2026', /ai-tabular-2026\/sessions/]],
  concept: [['#/pack/sysarch-lss-2026/concept/quality-attributes', /quality-attributes\.md/], ['#/pack/ai-rag-2026/concept/better-retrieval', /ai-rag-2026\/sessions/]],
  session: [['#/pack/ai-vllm-inf-2026/session/batching-lab', /ai-vllm-inf-2026\/sessions/], ['#/pack/ai-gen-ui-2026/session/spectrum-explainer', /ai-gen-ui-2026\/sessions/]],
  notfound: [['#/nowhere']],
}

// First in this file: a file is asked for once a process, and only then can it be slow.
test('a page left while it waits for a file leaves nothing running', async () => {
  assert.deepEqual(await running(), NOTHING, 'to begin with')
  for (const [hash, file] of Object.values(PAGES).flat()) {
    if (!file) continue
    slow = file
    location.hash = hash
    await wait(60)
    const held = waiting.length
    location.hash = '#/nowhere'
    letGo()
    await wait(60)
    assert.ok(held > 0, `${hash} waits, or this proves nothing`)
    assert.deepEqual(await running(), NOTHING, `after ${hash}`)
  }
})

test('nor does any page main.ts knows, left at any moment of its loading', async () => {
  const known = [...readFileSync(join(SRC, 'main.ts'), 'utf8').matchAll(/^ +case '(\w+)':/gm)].map((m) => m[1])
  assert.deepEqual(known.sort(), Object.keys(PAGES).sort(), 'a new page is walked here too')
  for (const [hash] of Object.values(PAGES).flat()) {
    for (let steps = 0; steps < 60; steps += 3) {
      location.hash = hash
      for (let i = 0; i < steps; i++) await Promise.resolve()
      location.hash = '#/nowhere'
      await wait(4)
    }
    assert.deepEqual(await running(), NOTHING, `after ${hash}`)
  }
})

test('and one that was seen stops when it is left; while it is seen, it runs', async () => {
  let ran = 0
  for (const [hash] of Object.values(PAGES).flat()) {
    location.hash = hash
    await wait(80)
    const now = await running()
    ran += Number(now.frames)
    assert.ok(now.contexts <= 1, `${hash}: ${now.contexts} contexts`)
    location.hash = '#/nowhere'
    await wait(20)
    assert.deepEqual(await running(), NOTHING, `after ${hash}`)
  }
  assert.ok(ran >= 4, `only ${ran} pages ran a loop: this would not see one that stays`)
})

test('a stage replaced within a session gives up its context', async () => {
  const root = document.createElement('div') as unknown as HTMLElement
  app.append(root as never)
  await renderSession(root, 'ai-gen-ui-2026', 'spectrum-explainer')
  await wait(10)
  assert.equal(contexts, 1)
  const next = (root as unknown as { querySelectorAll(s: string): { textContent: string; click(): void }[] }).querySelectorAll('.primary')[0]
  next.click()
  await wait(10)
  assert.equal(contexts, 1, 'the next step has one, the last one none')
  ;(root as unknown as { remove(): void }).remove()
  assert.deepEqual(await running(), NOTHING)
})

/* ------------------------------------------------------------- the rule --- */

test('onPage: started when it comes, told when it goes, and not before', async () => {
  const told: string[] = []
  const node = document.createElement('div')
  onPage(node as never, (signal) => { told.push('here'); signal.addEventListener('abort', () => told.push('gone')) })
  await wait(1)
  assert.deepEqual(told, [])
  app.append(node)
  await wait(1)
  assert.deepEqual(told, ['here'])
  app.append(document.createElement('i'))
  await wait(1)
  assert.deepEqual(told, ['here'], 'once')
  node.remove()
  await wait(1)
  assert.deepEqual(told, ['here', 'gone'])
  app.append(node)
  onPage(node as never, () => told.push('there already'))
  assert.equal(told.at(-1), 'there already', 'no change to wait for')
})

test('onPage: a second start for a node that runs already ends with the first', async () => {
  const signals: AbortSignal[] = []
  const node = document.createElement('div')
  app.append(node)
  onPage(node as never, (signal) => signals.push(signal))
  onPage(node as never, (signal) => signals.push(signal))
  assert.equal(signals.length, 2, 'both run')
  node.remove()
  await wait(1)
  assert.deepEqual(signals.map((s) => s.aborted), [true, true], 'and neither is forgotten')
  // Put back in the same moment as it is asked for again: a new start, not the ended one.
  app.append(node)
  onPage(node as never, (signal) => signals.push(signal))
  node.remove()
  app.append(node)
  assert.equal(signals.length, 3)
  assert.equal(signals[2].aborted, false)
  node.remove()
  onPage(node as never, (signal) => signals.push(signal))
  assert.equal(signals[2].aborted, true, 'gone, and noticed at the next call')
  assert.equal(signals.length, 3, 'waiting until it comes back')
})

test('a loop, an observer or a page-wide listener is started through onPage', () => {
  // The shell lives as long as the tab, and these run a frame or a few and end by themselves.
  const FREE: Record<string, string> = {
    'on-page.ts': 'the one place',
    'main.ts': 'the shell',
    'router.ts': 'the shell',
    'fx.ts': 'counts up for 650 ms',
    'tilt.ts': 'one frame for a pointer that moved',
  }
  const RAW = /requestAnimationFrame\(|new \w+Observer\(|\b(?:document|window)\.addEventListener\(|setInterval\(|getContext\('webgl/
  const files = (readdirSync(SRC, { recursive: true }) as string[]).filter((f) => f.endsWith('.ts'))
  const using = files.filter((f) => RAW.test(readFileSync(join(SRC, f), 'utf8')))
  assert.ok(using.includes('shader.ts') && using.includes('sim/engine.ts'), 'the search finds what it looks for')
  for (const f of using.filter((name) => !(name in FREE))) {
    const text = readFileSync(join(SRC, f), 'utf8')
    assert.match(text, /\bonPage\(/, `${f} starts something by itself: put it in onPage(node, (signal) => …)`)
    for (const [call] of text.matchAll(/\b(?:document|window)\.addEventListener\(.*/g)) assert.match(call, /\{ signal \}/, `${f}: ${call}`)
    const made = text.match(/new \w+Observer\(/g)?.length ?? 0
    assert.equal(text.match(/disconnect\(\)/g)?.length ?? 0, made, `${f}: every observer is let go of`)
  }
  for (const f of Object.keys(FREE)) assert.ok(using.includes(f), `${f} needs no exception any more`)
})
