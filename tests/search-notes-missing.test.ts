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
let answer: () => Promise<unknown> = async () => { throw new Error('offline') }
globalThis.fetch = (async (input: string | URL) => {
  const file = String(input)
  if (file.endsWith('content/search.json')) {
    const data = await answer()
    return { ok: true, status: 200, json: async () => data } as Response
  }
  const body = readFileSync(join(PUBLIC, file), 'utf8')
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

  const NO_NOTES = 'No matches in titles. The notes could not be loaded.'
  const close = () => dialog.dispatchEvent({ type: 'click', target: dialog })

  await palette.open()
  type('message brokers')
  assert.ok(found()[0]?.startsWith('Message brokers'), 'titles are still searched')
  type('kafka')
  assert.equal(list.textContent, NO_NOTES)
  close()

  // JSON, but not the notes: no error, and not remembered either.
  for (const wrong of [null, {}, [], { notes: null }, { notes: 'text' }, { notes: { 'a::b': 1 } }]) {
    answer = async () => wrong
    await palette.open()
    type('kafka')
    assert.equal(list.textContent, NO_NOTES, JSON.stringify(wrong))
    type('message brokers')
    assert.ok(found()[0]?.startsWith('Message brokers'), JSON.stringify(wrong))
    close()
  }

  let arrive = () => {}
  const gate = new Promise<void>((resolve) => { arrive = resolve })
  answer = async () => {
    await gate
    return JSON.parse(readFileSync(join(PUBLIC, 'content/search.json'), 'utf8'))
  }
  const again = palette.open()
  type('kafka')
  assert.equal(list.textContent, 'Loading…', 'the text is asked for again')
  arrive()
  await again
  assert.ok(found()[0]?.startsWith('Message brokers'))
})
