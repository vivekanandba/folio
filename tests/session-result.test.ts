// What a finished session offers, by how it went. 2 of 8 used to be saved as
// done with only the way onward, and a first go was stamped "revisited".

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { installDomStub } from './support/dom-stub.ts'
import { installModuleHooks } from './support/module-hooks.mjs'

installModuleHooks()
const { document } = installDomStub()
const PUBLIC = new URL('../public/', import.meta.url).pathname
const HALL = 'math-xii-2026'
const QUIZ = 'math-xii-quiz'

// The shipped quiz, cut to five questions so that 60% is a score one can have,
// and with the right answer findable whatever order the choices are shown in.
const cut = (body: string): string => {
  const s = JSON.parse(body)
  if (s.id !== QUIZ) return body
  s.questions = s.questions.slice(0, 5).map((q: { choices: string[]; answerIndex: number }) => ({
    ...q, choices: q.choices.map((c, i) => (i === q.answerIndex ? `RIGHT ${c}` : c)),
  }))
  return JSON.stringify(s)
}
globalThis.fetch = (async (input: string | URL) => {
  const path = String(input).replace(/^https?:\/\/[^/]+/, '').replace(/^\//, '').split('?')[0]
  const raw = readFileSync(join(PUBLIC, path), 'utf8')
  const body = path.includes('/sessions/') ? cut(raw) : raw
  return { ok: true, status: 200, json: async () => JSON.parse(body), text: async () => body } as Response
}) as typeof fetch

const { renderSession } = await import('../src/pages/session.ts')
const { setLiveRegion } = await import('../src/a11y.ts')
const { getSessionResult } = await import('../src/progress.ts')

type Node = {
  textContent: string
  click: () => void
  getAttribute: (a: string) => string | null
  querySelector: (s: string) => Node | null
  querySelectorAll: (s: string) => Node[]
}
const storage = globalThis.localStorage as unknown as Storage
const settle = () => new Promise((r) => setTimeout(r, 30))

async function open(id: string, hall = HALL): Promise<HTMLElement & Node> {
  const el = document.createElement('div') as unknown as HTMLElement & Node
  document.body.append(el as never)
  await renderSession(el, hall, id)
  return el
}

/** Answer the quiz with this many right, and wait for the ways on. */
async function answer(el: Node, right: number): Promise<void> {
  for (let q = 0; q < 5; q++) {
    const buttons = el.querySelectorAll('.choice-btn')
    buttons.find((b) => b.textContent.includes('RIGHT') === q < right)!.click()
    el.querySelectorAll('.primary').at(-1)!.click()
  }
  await settle()
}

const ways = (el: Node) => el.querySelector('.saved-ways')!
const main = (el: Node): string[] => ways(el).querySelectorAll('.primary').map((n) => n.textContent)
const stamp = (el: Node): string => el.querySelector('.exhibit-stamp')!.textContent

test('below 60%: another go is the main action, onward and back are quieter', async () => {
  storage.clear()
  const el = await open(QUIZ)
  await answer(el, 2)
  assert.deepEqual(main(el), ['Try again'])
  const links = ways(el).querySelectorAll('a').map((a) => a.textContent)
  assert.match(links[0], /^Next: /)
  assert.equal(links[1], 'Back to the hall →')
  assert.equal(stamp(el), 'Exhibit finished')
  assert.equal(getSessionResult(HALL, QUIZ)?.score, 2, 'the stop counts as played')
})

test('another go starts over, and is saved as a replay', async () => {
  storage.clear()
  const el = await open(QUIZ)
  await answer(el, 1)
  const region = document.createElement('div')
  setLiveRegion(region as unknown as HTMLElement)
  let focused = 0
  el.focus = () => { focused++ }
  ways(el).querySelector('.primary')!.click()
  await settle()
  await settle()
  assert.equal(focused, 1, 'the pressed button is gone, so the page takes the focus')
  assert.match((region as unknown as Node).textContent, /from the start/)
  assert.equal(el.querySelector('.saved-note'), null, 'the old result is gone')
  assert.match(el.textContent, /Question 1 of 5/)
  await answer(el, 4)
  assert.equal(getSessionResult(HALL, QUIZ)?.score, 4)
  assert.equal(stamp(el), 'Exhibit revisited')
  assert.match(main(el).join(), /^Next: /)
})

test('exactly 60% is a pass: onward is the main action, with no other go offered', async () => {
  storage.clear()
  const el = await open(QUIZ)
  await answer(el, 3)
  assert.equal(main(el).length, 1)
  assert.match(main(el)[0], /^Next: /)
  assert.doesNotMatch(ways(el).textContent, /Try again/)
  assert.equal(stamp(el), 'Exhibit finished')
})

test('all right the first time is still mastered', async () => {
  storage.clear()
  const el = await open(QUIZ)
  await answer(el, 5)
  assert.equal(stamp(el), 'Exhibit mastered')
})

test('a walkthrough scores nothing, so it is neither weak nor revisited', async () => {
  storage.clear()
  for (const round of ['first', 'again']) {
    const el = await open('relations-explainer')
    for (let i = 0; i < 40 && !el.querySelector('.saved-note'); i++) el.querySelectorAll('.primary').at(-1)!.click()
    await settle()
    assert.doesNotMatch(ways(el).textContent, /Try again/, round)
    assert.match(main(el).join(), /^Next: /, round)
    assert.equal(stamp(el), 'Walkthrough finished', round)
  }
  storage.clear()
})

test('another go is a replay even where nothing can be stored', async () => {
  storage.clear()
  const setItem = storage.setItem
  storage.setItem = () => { throw new Error('QuotaExceededError') }
  try {
    const el = await open(QUIZ)
    await answer(el, 0)
    assert.equal(stamp(el), 'Exhibit finished')
    ways(el).querySelector('.primary')!.click()
    await settle()
    await answer(el, 3)
    assert.equal(stamp(el), 'Exhibit revisited')
  } finally {
    storage.setItem = setItem
  }
})

test('a low self-audit is honest, not weak', async () => {
  storage.clear()
  const el = await open('four-pillar-audit', 'finance-mfi-2026-07')
  const pillars = el.querySelectorAll('.pillar-tile').length
  for (let i = 0; i < pillars; i++) el.querySelectorAll('.pillar-tile')[i].querySelector('.score-btn')!.click() // 1 of 4
  el.querySelectorAll('.primary').at(-1)!.click()
  await settle()
  const saved = getSessionResult('finance-mfi-2026-07', 'four-pillar-audit')!
  assert.ok(saved.score / saved.maxScore < 0.6, 'fixture: a low score')
  assert.match(main(el).join(), /^Next: /)
  assert.doesNotMatch(ways(el).textContent, /Try again/)
  storage.clear()
})
