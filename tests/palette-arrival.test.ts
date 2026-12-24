// What more loading may not do: move the highlight, or speak from a closed palette.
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
let titlesArrive = () => {}
let notesArrive = () => {}
const titles = new Promise<void>((resolve) => { titlesArrive = resolve })
const notes = new Promise<void>((resolve) => { notesArrive = resolve })
globalThis.fetch = (async (input: string | URL) => {
  await (String(input).endsWith('content/search.json') ? notes : titles)
  const body = readFileSync(join(PUBLIC, String(input)), 'utf8')
  return { ok: true, status: 200, json: async () => JSON.parse(body), text: async () => body } as Response
}) as typeof fetch

const { setLiveRegion } = await import('../src/a11y.ts')
const { initPalette } = await import('../src/palette.ts')

type El = {
  textContent: string
  value: string
  open: boolean
  querySelector: (s: string) => El | null
  querySelectorAll: (s: string) => El[]
  className: string
  dispatchEvent: (e: unknown) => void
}

const until = async (ready: () => boolean) => {
  for (let i = 0; i < 2000 && !ready(); i += 1) await new Promise((r) => setTimeout(r, 5))
  assert.ok(ready(), 'waited long enough')
}

test('the highlight stays at the top until the learner moves it, and a closed palette is silent', async () => {
  const page = document.createElement('div')
  setLiveRegion(page as unknown as HTMLElement)
  const palette = initPalette()
  const dialog = document.querySelector('.cmdk') as unknown as El
  const input = dialog.querySelector('.cmdk-input')!
  const type = (value: string) => {
    input.value = value
    input.dispatchEvent({ type: 'input', target: input })
  }
  const rows = () => dialog.querySelectorAll('.cmdk-item')
  const opened = palette.open()
  titlesArrive()
  await until(() => { type('red'); return rows().length > 0 })
  const before = rows()[0].textContent
  notesArrive()
  await until(() => rows()[0].textContent !== before)
  assert.match(rows()[0].className, /active/, 'the best result is the one Enter opens')
  await opened

  // The browser reports a close after the fact: here the palette is open again by then.
  dialog.dispatchEvent({ type: 'close', target: dialog })
  type('kafka')
  const spoken = dialog.querySelector('.sr-only')!
  await until(() => spoken.textContent === '1 result')
  assert.equal(page.textContent, '')
  dialog.dispatchEvent({ type: 'click', target: dialog })
})

test('closed while it was still loading, it says nothing over the page', async () => {
  const page = document.createElement('div')
  setLiveRegion(page as unknown as HTMLElement)
  const palette = initPalette()
  const dialog = document.querySelectorAll('.cmdk').at(-1) as unknown as El
  const input = dialog.querySelector('.cmdk-input')!
  const loading = palette.open()
  input.value = 'matrix'
  input.dispatchEvent({ type: 'input', target: input })
  dialog.dispatchEvent({ type: 'click', target: dialog })
  assert.equal(dialog.open, false)
  await loading
  assert.ok(dialog.querySelectorAll('.cmdk-item').length > 0, 'fixture: it finished loading after it was closed')
  page.textContent = 'Matrices loaded'
  await new Promise((r) => setTimeout(r, 700))
  assert.equal(page.textContent, 'Matrices loaded')
})
