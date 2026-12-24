// The text of the notes is one more file that can fail to arrive. Search then
// still finds titles, and asks for the text again the next time it is opened.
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
let notes: Promise<void> = Promise.reject(new Error('offline'))
notes.catch(() => {})
globalThis.fetch = (async (input: string | URL) => {
  if (String(input).endsWith('content/search.json')) await notes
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

test('without the notes, search finds titles; the next open finds the notes', async () => {
  const palette = initPalette()
  const dialog = document.querySelector('.cmdk') as unknown as El
  const input = dialog.querySelector('.cmdk-input')!
  const list = dialog.querySelector('.cmdk-list')!
  const type = (value: string) => {
    input.value = value
    input.dispatchEvent({ type: 'input', target: input })
  }
  const found = () => list.querySelectorAll('.cmdk-title').map((t) => t.textContent)

  await palette.open()
  type('message brokers')
  assert.ok(found()[0]?.startsWith('Message brokers'), 'titles are still searched')
  type('kafka')
  assert.equal(list.textContent, 'No matches')
  type('message brokers')
  dialog.dispatchEvent({ type: 'click', target: dialog })

  let arrive = () => {}
  notes = new Promise<void>((resolve) => { arrive = resolve })
  const again = palette.open()
  assert.equal(list.textContent, 'Loading…')
  const where = location.hash
  input.dispatchEvent({ type: 'keydown', key: 'Enter', preventDefault: () => {}, target: input })
  assert.equal(location.hash, where, 'Enter does not open a result of the last search')
  assert.equal(dialog.open, true)
  type('kafka')
  arrive()
  await again
  assert.ok(found()[0]?.startsWith('Message brokers'), 'the text was asked for again')
})
