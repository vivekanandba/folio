// main.ts, driven by its own routing (review of PR #127). The other tests call
// a page's renderer, and cannot see what happens when the learner goes on while
// a page still loads.

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, test } from 'node:test'
import { installDomStub } from './support/dom-stub.ts'
import { installModuleHooks } from './support/module-hooks.mjs'

installModuleHooks()
const { document } = installDomStub()
const PUBLIC = new URL('../public/', import.meta.url).pathname
/** Files whose answers wait, until let go. */
let slow: RegExp | null = null
let waiting: (() => void)[] = []
globalThis.fetch = (async (input: string | URL) => {
  const path = String(input).replace(/^\//, '')
  if (slow?.test(path)) await new Promise<void>((go) => { waiting.push(go) })
  const body = readFileSync(join(PUBLIC, path), 'utf8')
  return { ok: true, status: 200, json: async () => JSON.parse(body), text: async () => body } as Response
}) as typeof fetch
const letGo = (): void => {
  slow = null
  for (const go of waiting.splice(0)) go()
}

const app = document.createElement('div')
app.id = 'app'
document.body.append(app)
location.hash = '#/nowhere' // Today would load every hall, and then nothing could be slow
await import('../src/main.ts')

const settle = async (): Promise<void> => { for (let i = 0; i < 40; i++) await new Promise((r) => setTimeout(r, 2)) }
const main = () => document.querySelector('.main')!
const heading = (): string => main().querySelector('h1')?.textContent ?? '(none)'
const go = (hash: string): void => { location.hash = hash }
/** A finished walkthrough from an old store: main.ts then waits for its hall before any page. */
const UNSETTLED = JSON.stringify({
  version: 2, concepts: {}, attempts: [], daily: {},
  sessions: { 'ai-mcp-2026::mcp-explainer': { packId: 'ai-mcp-2026', sessionId: 'mcp-explainer', kind: 'explainer', score: 1, maxScore: 1, completedAt: '2026-07-01T10:00:00.000Z' } },
})

beforeEach(async () => {
  letGo()
  localStorage.clear()
  go('#/nowhere')
  await settle()
})

// First: the hall's file is asked for once a process, and only that once can be slow.
test('a floor that waited for an old store does not paint over the page the learner went on to', async () => {
  localStorage.setItem('folio-progress-v2', UNSETTLED)
  slow = /ai-mcp-2026\/folio\.json/
  go('#/floor/agents')
  await settle()
  assert.ok(waiting.length > 0, 'the page waits, or this proves nothing')
  go('#/nowhere')
  letGo()
  await settle()
  assert.equal(heading(), 'Page not found')
  assert.equal(main().querySelectorAll('.floor-canvas').length, 0)
  assert.match(document.title, /^Page not found/)
})

test('two floors one after the other: the last one asked for is the one shown', async () => {
  go('#/floor/agents')
  await settle()
  for (const [first, last, name] of [['#/floor/craft', '#/halls/money', 'Money'], ['#/halls/world', '#/floor/systems', 'Systems'], ['#/floor/agents', '#/report', 'Your museum, measured']]) {
    go(first)
    go(last)
    await settle()
    assert.equal(heading(), name, `${first}, then ${last}`)
    assert.equal(main().querySelectorAll('.floor-canvas').length, last.startsWith('#/floor') ? 1 : 0)
  }
})

test('no page paints over the next one, however late it is ready', async () => {
  const pages: [string, RegExp][] = [
    ['#/pack/ai-voice-2026/concept/voice-evals', /voice-evals\.md/],
    ['#/pack/ai-gen-ui-2026/session/gen-ui-explainer', /ai-gen-ui-2026\/sessions/],
    ['#/pack/ai-tabular-2026', /ai-tabular-2026\/sessions/],
    ['#/', /finance-mfi-2026-07\/sessions/],
  ]
  for (const [hash, files] of pages) {
    slow = files
    go(hash)
    await settle()
    assert.ok(waiting.length > 0, `${hash} waits, or this proves nothing`)
    go('#/nowhere')
    await settle()
    const link = main().querySelector('a')!
    link.focus()
    letGo()
    await settle()
    assert.equal(heading(), 'Page not found', hash)
    assert.equal(document.activeElement, link, `${hash}: and leaves the focus alone`)
    assert.match(document.title, /^Page not found/, hash)
  }
})

test('a page that fails after the learner left says nothing about it', async () => {
  slow = /a-hall-that-is-not-there/
  go('#/pack/a-hall-that-is-not-there')
  go('#/report')
  await settle()
  assert.equal(heading(), 'Your museum, measured')
})

test('while a hall loads the page before works; the last link tapped wins, and a lone one does not wait', async () => {
  go('#/halls/world')
  await settle()
  go('#/report')
  await settle()
  slow = /sysarch-streams-2026\/sessions/
  go('#/pack/sysarch-streams-2026')
  await settle()
  assert.ok(waiting.length > 0, 'the hall waits')
  assert.equal(heading(), 'Your museum, measured', 'the page before is still there, not a picture of it')
  const floors = document.querySelector('.tab-floors') as unknown as { getAttribute(k: string): string }
  go(floors.getAttribute('href'))
  await settle()
  assert.equal(heading(), 'Out in the world', 'opened while the hall still loads')
  go('#/report')
  await settle()
  letGo()
  await settle()
  assert.equal(heading(), 'Your museum, measured')
  assert.match(document.title, /^Your museum/)
})

test('a page that takes long says that it loads, and is then drawn where it stands', async () => {
  slow = /sysarch-cases-2026\/sessions/
  go('#/pack/sysarch-cases-2026')
  await new Promise((r) => setTimeout(r, 450))
  assert.equal(main().querySelectorAll('.muted').length, 1)
  assert.match(main().textContent, /Unlocking the hall/)
  const shown = main()
  letGo()
  await settle()
  assert.equal(main(), shown)
  assert.match(heading(), /^Architecture Case Studies/)
  assert.equal(document.activeElement, shown, 'and has the focus')
})
