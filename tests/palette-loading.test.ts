// What the palette does between opening and having an index to search.
// Its own file: the index is built once per process (see search-retry.test.ts).

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { installDomStub } from './support/dom-stub.ts'
import { installModuleHooks } from './support/module-hooks.mjs'

installModuleHooks()
const { document } = installDomStub()

const PUBLIC = new URL('../public/', import.meta.url).pathname
let arrive = () => {}
const network = new Promise<void>((resolve) => { arrive = resolve })
globalThis.fetch = (async (input: string | URL) => {
  await network
  const body = readFileSync(join(PUBLIC, String(input)), 'utf8')
  return { ok: true, status: 200, json: async () => JSON.parse(body), text: async () => body } as Response
}) as typeof fetch

const { initPalette } = await import('../src/palette.ts')

type El = {
  textContent: string
  value: string
  open: boolean
  querySelector: (s: string) => El | null
  querySelectorAll: (s: string) => El[]
  dispatchEvent: (e: unknown) => void
}

test('the learner types while it loads, and gets the results of what was typed', async () => {
  const palette = initPalette()
  const dialog = document.querySelector('.cmdk') as unknown as El
  const input = dialog.querySelector('.cmdk-input')!
  const list = dialog.querySelector('.cmdk-list')!
  const type = (value: string) => {
    input.value = value
    input.dispatchEvent({ type: 'input', target: input })
  }

  const first = palette.open()
  assert.equal(document.activeElement, input, 'the input has the focus before anything has loaded')
  assert.equal(list.textContent, 'Loading…')
  type('kafka')
  assert.equal(list.textContent, 'Loading…', 'typing does not turn it into "No matches"')

  const where = location.hash
  input.dispatchEvent({ type: 'keydown', key: 'Enter', preventDefault: () => {}, target: input })
  assert.equal(dialog.open, true, 'Enter has nothing to open yet')
  assert.equal(location.hash, where)

  // Closed and opened again before the index is there.
  dialog.dispatchEvent({ type: 'click', target: dialog })
  assert.equal(dialog.open, false)
  const second = palette.open()
  assert.equal(input.value, '', 'a new search starts empty')
  assert.equal(list.textContent, 'Loading…')
  type('robots.txt')

  arrive()
  await Promise.all([first, second])
  assert.equal(input.value, 'robots.txt', 'what was typed is still there')
  assert.deepEqual(list.querySelectorAll('.cmdk-title').map((t) => t.textContent), ['Being found, being read'])

  type('wibblefrotz')
  assert.equal(list.textContent, 'No matches', 'and now a miss is a miss')
})
