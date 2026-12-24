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

test('the learner types while it loads, and gets the results of what was typed', async () => {
  const palette = initPalette()
  const dialog = document.querySelector('.cmdk') as unknown as El
  const input = dialog.querySelector('.cmdk-input')!
  const list = dialog.querySelector('.cmdk-list')!
  const type = (value: string) => {
    input.value = value
    input.dispatchEvent({ type: 'input', target: input })
  }

  const rows = () => list.querySelectorAll('.cmdk-item')
  const active = () => rows().find((r) => r.className.includes('active'))?.textContent

  const first = palette.open()
  assert.equal(document.activeElement, input, 'the input has the focus before anything has loaded')
  assert.equal(list.textContent, 'Loading…')
  type('kafka')
  assert.equal(list.textContent, 'Loading…', 'typing does not turn it into "No matches"')
  const spoken = dialog.querySelector('.sr-only')!
  await until(() => spoken.textContent === 'Loading…')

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

  // The titles are searched as soon as they are there; the notes come later.
  titlesArrive()
  await until(() => { type('matrix'); return rows().length > 0 })
  type('wibblefrotz')
  assert.equal(list.textContent, 'Loading…', 'a note may still have it')
  type('mtrx')
  assert.equal(list.textContent, 'Loading…', 'so no guess at a title yet')

  type('red')
  const before = rows().map((r) => r.textContent)
  assert.ok(before.length > 1, 'the titles have something for "red"')
  input.dispatchEvent({ type: 'keydown', key: 'End', preventDefault: () => {}, target: input })
  const chosen = active()
  assert.equal(chosen, before[before.length - 1])

  notesArrive()
  await Promise.all([first, second])
  assert.notDeepEqual(rows().map((r) => r.textContent), before, 'the notes changed the list')
  assert.equal(active(), chosen, 'and the learner is still on the same item')

  type('robots.txt')
  const hit = rows()[1]
  assert.equal(hit.querySelector('.cmdk-title')!.textContent, 'Being found, being read')
  assert.match(hit.querySelector('.cmdk-sub')!.textContent, /Agent-Ready Web/)
  assert.match(hit.querySelector('.cmdk-snippet')!.textContent, /robots\.txt/)
  type('wibblefrotz')
  assert.equal(list.textContent, 'No matches', 'and now a miss is a miss')
  dialog.dispatchEvent({ type: 'click', target: dialog })
})

test('it is read out: loading, a count, no matches, and not at every key', async () => {
  // The page's region is inert behind the dialog, so the dialog has its own.
  const page = document.createElement('div')
  setLiveRegion(page as unknown as HTMLElement)
  const palette = initPalette()
  const dialogs = document.querySelectorAll('.cmdk')
  const dialog = dialogs[dialogs.length - 1] as unknown as El
  const spoken = dialog.querySelector('.sr-only')!
  const input = dialog.querySelector('.cmdk-input')!
  const heard: string[] = []
  const listen = setInterval(() => {
    const said = spoken.textContent
    if (said && said !== heard[heard.length - 1]) heard.push(said)
  }, 5)
  listen.unref() // or a failure above leaves this file running
  const type = (value: string) => {
    input.value = value
    input.dispatchEvent({ type: 'input', target: input })
  }
  try {
    await palette.open()
    for (const typed of ['k', 'ka', 'kaf', 'kafk', 'kafka']) {
      type(typed)
      await new Promise((r) => setTimeout(r, 50))
    }
    await until(() => heard.length > 0)
    assert.deepEqual(heard, ['1 result'], 'once, after the last key')
    spoken.textContent = ''
    type('kafka')
    await new Promise((r) => setTimeout(r, 700))
    assert.equal(spoken.textContent, '', 'nothing new, so nothing said')
    type('kafkax')
    await until(() => heard.length > 1)
    type('a')
    await until(() => heard.length > 2)
    assert.deepEqual(heard, ['1 result', 'No matches', 'First 20 results'])
    assert.equal(page.textContent, '')
  } finally {
    clearInterval(listen)
  }
  dialog.dispatchEvent({ type: 'click', target: dialog })
  assert.equal(setLiveRegion(null), page as unknown as HTMLElement, 'closing gives the page its region back')

  // Escape closes a dialog without asking the palette.
  setLiveRegion(page as unknown as HTMLElement)
  await palette.open()
  ;(dialog as unknown as { close: () => void }).close()
  assert.equal(setLiveRegion(null), page as unknown as HTMLElement)
})
