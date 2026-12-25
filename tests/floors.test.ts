// Floors (specs/048): every hall stands on exactly one, no floor is too full,
// and a catalog from before floors still opens.

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { installModuleHooks } from './support/module-hooks.mjs'
import type { Catalog, FloorRef } from '../src/types.ts'

installModuleHooks()

const { floorLabel, floorOfHall, floorsOf } = await import('../src/floors.ts')
const { lintCatalog, lintPack } = await import('../tools/lint/referential.ts')
const { loadFloors } = await import('../src/content.ts')
const { keptPlace, registerPack } = await import('../tools/authoring/register.ts')

const shipped = JSON.parse(readFileSync(new URL('../public/content/catalog.json', import.meta.url), 'utf8')) as Catalog
const lint = (c: unknown) => lintCatalog(c, (c as Catalog).packs.map((p) => p.path))
const said = (c: unknown, level: string) => lint(c).filter((i) => i.level === level).map((i) => i.message)

/** Two good floors of three halls each, then changed. */
function catalog(change: (floors: FloorRef[], c: Catalog) => void = () => {}): Catalog {
  const packs = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => ({ id, path: `packs/${id}` }))
  const c: Catalog = {
    packs,
    floors: [
      { id: 'low', name: 'Low', about: 'Below.', halls: ['a', 'b', 'c'] },
      { id: 'high-up', name: 'High', about: 'Above.', halls: ['d', 'e', 'f'] },
    ],
  }
  change(c.floors!, c)
  return c
}

test('the floors that ship pass the check, without a warning, and a good small catalog does too', () => {
  assert.deepEqual(lint(shipped), [])
  assert.deepEqual(lint(catalog()), [])
})

const REFUSED: [string, (f: FloorRef[], c: Catalog) => void, RegExp][] = [
  ['a hall on no floor', (f) => f[0].halls.push(...f[1].halls.splice(0, 1)) && void f[0].halls.pop(), /^hall "d" is on no floor$/],
  ['a hall on two floors', (f) => void f[1].halls.push('a'), /^hall "a" is listed twice: on floor "low" and on floor "high-up"$/],
  ['a hall twice on one floor', (f) => void f[0].halls.push('a'), /^hall "a" is listed twice/],
  ['an unknown hall', (f) => void f[0].halls.push('zz'), /^floor "low" lists unknown hall "zz"$/],
  ['a repeated id', (f) => void (f[1].id = 'low'), /^duplicate floor id "low"$/],
  ...['High up', 'a/b', 'a b', '-a', ''].map((id): [string, (f: FloorRef[]) => void, RegExp] =>
    [`an id that is no address: "${id}"`, (f) => void (f[1].id = id), /must be lower-case words/]),
  ['a repeated name', (f) => void (f[1].name = 'Low'), /^duplicate floor name "Low"$/],
  ['a name that reads the same', (f) => void (f[1].name = ' lOW '), /^duplicate floor name/],
  ['a long name', (f) => void (f[1].name = 'x'.repeat(25)), /longer than 24/],
  ['no name', (f) => void (f[1].name = ' '), /^floors\[1\]\.name missing$/],
  ['no line about it', (f) => void delete (f[1] as Partial<FloorRef>).about, /^floors\[1\]\.about missing$/],
  ['an empty floor', (f) => void f.push({ id: 'new', name: 'New', about: 'Empty.', halls: [] }), /^floor "new" has no halls$/],
  ['a floor without a list of halls', (f) => void f.push({ id: 'new', name: 'New', about: 'None.' } as FloorRef), /^floor "new" has no halls$/],
  ['no floors at all', (_f, c) => void delete c.floors, /^catalog\.floors must be an array$/],
]
for (const [what, change, message] of REFUSED) {
  test(`refused: ${what}`, () => {
    const errors = said(catalog(change), 'error')
    assert.equal(errors.length, 1, errors.join('; '))
    assert.match(errors[0], message)
  })
}

test('twelve halls fit on a floor, a thirteenth does not; two are few, but allowed', () => {
  const grown = (n: number) => catalog((f, c) => {
    for (let i = 3; i < n; i++) {
      c.packs.push({ id: `n${i}`, path: `packs/n${i}` })
      f[0].halls.push(`n${i}`)
    }
  })
  assert.deepEqual(lint(grown(12)), [])
  assert.match(said(grown(13), 'error').join(), /^floor "low" has 13 halls, more than 12: split it/)
  const few = catalog((f, c) => { f[0].halls.pop(); c.packs.splice(2, 1) })
  assert.deepEqual(said(few, 'error'), [])
  assert.deepEqual(said(few, 'warn'), ['floor "low" has only 2 hall(s)'])
  assert.deepEqual(said(catalog((f) => void (f[1].name = 'x'.repeat(24))), 'error'), [])
})

test('floors are numbered from the bottom, and a hall knows its own', () => {
  const floors = floorsOf(shipped)
  assert.deepEqual(floors.map(floorLabel), [
    'Floor 1 · Money', 'Floor 2 · Numbers and chance', 'Floor 3 · Systems', 'Floor 4 · Inside the model',
    'Floor 5 · What the model knows', 'Floor 6 · Building agents', 'Floor 7 · Out in the world', 'Floor 8 · Making software',
  ])
  for (const f of floors) for (const hall of f.halls) assert.equal(floorOfHall(floors, hall), f)
  assert.equal(floorOfHall(floors, 'a-hall-since-removed'), undefined)
})

test('the app reads the floors from the catalog it loads', async () => {
  globalThis.fetch = (async (url: string) => {
    assert.match(url, /content\/catalog\.json$/)
    return { ok: true, json: async () => shipped } as Response
  }) as typeof fetch
  assert.deepEqual(await loadFloors(), floorsOf(shipped))
})

test('a hall has one id: the catalog\'s and its own file\'s are the same', () => {
  const errors = (id: string) => lintPack({ packId: 'a', meta: { id }, conceptSlugs: [], sessionFiles: [], sessions: [] }).map((i) => i.message)
  assert.ok(errors('b').includes('id "b" is not the id in the catalog, "a"'))
  assert.ok(!errors('a').some((m) => /not the id/.test(m)))
})

test('a catalog kept from before floors has none, and nothing breaks', () => {
  const floors = floorsOf({ packs: shipped.packs })
  assert.deepEqual(floors, [])
  assert.equal(floorOfHall(floors, 'ai-rag-2026'), undefined)
})

test('a new pack names its floor and stands last on it; the result passes the check', () => {
  const pack = { id: 'new', path: 'packs/new' }
  const before = catalog()
  const after = registerPack(before, pack, 'low')
  assert.deepEqual(after.floors![0].halls, ['a', 'b', 'c', 'new'])
  assert.deepEqual(after.packs.at(-1), pack)
  assert.deepEqual(lint(after), [])
  assert.equal(before.packs.length, 6, 'the catalog it was given is left alone')
  assert.equal(registerPack(after, pack), after, 'written again, it keeps its number and its place')
  assert.equal(registerPack(after, pack, 'attic'), after)
  assert.match(keptPlace(after, 'new', 'attic')!, /keeps its place on floor "low"\. --floor attic is ignored/)
  assert.equal(keptPlace(after, 'new'), undefined, 'no floor named: nothing to say')
  assert.equal(keptPlace(before, 'new', 'low'), undefined, 'a new pack')
})

test('no floor, an unknown floor or a full one: refused before anything is written', () => {
  const pack = { id: 'new', path: 'packs/new' }
  assert.throws(() => registerPack(catalog(), pack), /names its floor: --floor low \| high-up/)
  assert.throws(() => registerPack(catalog(), pack, 'attic'), /names its floor/)
  const full = catalog((f) => { f[0].halls = Array.from({ length: 12 }, (_, i) => `h${i}`) })
  assert.throws(() => registerPack(full, pack, 'low'), /is full \(12 halls\)/)
})
