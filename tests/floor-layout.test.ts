// The floor's layout (specs/017 behaviour 1): halls packed so that no hall's
// footprint — circle, plaque, concept names — reaches into another's, and
// plaques wrapped to fit their hall.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { nameBetween, packHalls, wrapWords, type Footprint } from '../src/floor-layout.ts'

function rect(f: Footprint, p: { x: number; y: number }) {
  return { x0: p.x - f.left, x1: p.x + f.right, y0: p.y - f.top, y1: p.y + f.bottom }
}

function assertClear(feet: Footprint[], placed: { x: number; y: number }[], gap: number): void {
  for (let i = 0; i < feet.length; i++) {
    for (let j = i + 1; j < feet.length; j++) {
      const a = rect(feet[i], placed[i])
      const b = rect(feet[j], placed[j])
      const apart = a.x1 + gap <= b.x0 || b.x1 + gap <= a.x0 || a.y1 + gap <= b.y0 || b.y1 + gap <= a.y0
      assert.ok(apart, `halls ${i} and ${j} overlap: ${JSON.stringify(a)} vs ${JSON.stringify(b)}`)
    }
  }
}

// Shapes like the real floor's: wide plaques, lopsided (plaque on top).
const REAL_LIKE: Footprint[] = [
  { left: 260, right: 250, top: 270, bottom: 230 },
  { left: 150, right: 150, top: 160, bottom: 130 },
  { left: 200, right: 210, top: 230, bottom: 190 },
  { left: 120, right: 120, top: 140, bottom: 110 },
  ...Array.from({ length: 11 }, (_, i) => ({ left: 130 + i * 9, right: 140 + i * 7, top: 170 + i * 5, bottom: 120 + i * 6 })),
]

test('packed halls never overlap, with the gap between them', () => {
  for (const gap of [0, 24]) {
    const placed = packHalls(REAL_LIKE, gap)
    assert.equal(placed.length, REAL_LIKE.length)
    assertClear(REAL_LIKE, placed, gap)
  }
})

test('identical halls pack without overlap too (the ring layout failed exactly this)', () => {
  const same = Array.from({ length: 15 }, () => ({ left: 200, right: 200, top: 200, bottom: 200 }))
  assertClear(same, packHalls(same, 24), 24)
})

test('the first hall stands at the centre, and the packing is compact', () => {
  const placed = packHalls(REAL_LIKE, 24)
  assert.deepEqual(placed[0], { x: 0, y: 0 })
  // Compact: the second hall is placed beside the first, not flung outward.
  const a = rect(REAL_LIKE[0], placed[0])
  const b = rect(REAL_LIKE[1], placed[1])
  const gapX = Math.max(b.x0 - a.x1, a.x0 - b.x1)
  const gapY = Math.max(b.y0 - a.y1, a.y0 - b.y1)
  assert.ok(Math.max(gapX, gapY) < 24 + 40, `second hall is ${Math.max(gapX, gapY)} away, not beside the first`)
})

test('the packing is deterministic', () => {
  assert.deepEqual(packHalls(REAL_LIKE, 24), packHalls(REAL_LIKE, 24))
})

test('no halls, no positions; one hall, the centre', () => {
  assert.deepEqual(packHalls([], 24), [])
  assert.deepEqual(packHalls([{ left: 10, right: 10, top: 10, bottom: 10 }], 24), [{ x: 0, y: 0 }])
})

test('wrapWords keeps every line within the width unless the line is one word', () => {
  const width = (s: string): number => s.length * 8
  const text = 'HALL 15 — VECTORS, SPACE & UNCERTAINTY — CLASS XII, CHAPTERS 10–13'
  const lines = wrapWords(text, 200, width)
  assert.ok(lines.length > 1, 'a 66-character plaque in 200 units should wrap')
  for (const l of lines) assert.ok(width(l) <= 200 || !l.includes(' '), `"${l}" is ${width(l)} wide`)
  assert.equal(lines.join(' '), text, 'wrapping must not lose or reorder words')
  assert.deepEqual(wrapWords('HALL 01', 200, width), ['HALL 01'])
  assert.deepEqual(wrapWords('SUPERCALIFRAGILISTIC', 40, width), ['SUPERCALIFRAGILISTIC'])
})

test('a footprint that can never clear is refused, not searched for forever', () => {
  assert.throws(() => packHalls([{ left: 1, right: 1, top: 1, bottom: 1 }, { left: Number.NaN, right: 1, top: 1, bottom: 1 }], 24), /extent of NaN/)
  assert.throws(() => packHalls([{ left: 1, right: Infinity, top: 1, bottom: 1 }], 24), /extent of Infinity/)
  assert.throws(() => packHalls([{ left: 1, right: 1, top: 1, bottom: 1 }], Number.NaN), /gap/)
})

test('a hall\'s name stands inside its ring, clear of the lamps, on as few lines as it can', () => {
  const width = (s: string): number => s.length * 6
  const name = (text: string, radius: number, dots: { x: number; y: number; r: number }[] = [], most?: number) =>
    nameBetween(text, radius, dots, 12, 6, width, most)
  assert.deepEqual(name('Agent Skills', 45), ['Agent Skills'])
  assert.deepEqual(name('Agent Skills', 30), ['Agent', 'Skills'], 'two lines where one is too wide')
  assert.equal(name('Agent Skills', 15), null)
  assert.deepEqual(name('Agent Skills', 45, [{ x: 33, y: 6, r: 5 }]), ['Agent', 'Skills'], 'a lamp in the way of the wide line')
  assert.deepEqual(name('Agent Skills', 45, [{ x: 33, y: 30, r: 5 }]), ['Agent Skills'], 'one below it is not')
  assert.equal(name('Agent Skills', 45, [{ x: 0, y: 6, r: 5 }]), null, 'a lamp in the middle leaves no room')
  assert.equal(name('one two three four', 28, [], 2), null, 'nor do more lines than allowed')
  assert.equal(name('Reconnaissance', 40), null, 'a word is never cut')
})
