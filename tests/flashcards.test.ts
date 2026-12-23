// What a recall card says on its back. The learner grades themselves against
// it, so half a sentence, or markup where words should be, is a wrong answer.
//
// The fixtures are the two shipped notes in which the audit of 2026-12-23 saw
// the faults, read from disk; the rules are then held over every note there is.

import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { test } from 'node:test'
import { installModuleHooks } from './support/module-hooks.mjs'

installModuleHooks()
const { cardsFromNotes, cardsFromQuiz } = await import('../src/flashcards.ts')

const PACKS = new URL('../public/content/packs/', import.meta.url)
const note = (pack: string, id: string): string => readFileSync(new URL(`${pack}/concepts/${id}.md`, PACKS), 'utf8')
const backs = (pack: string, id: string): Map<string, string> =>
  new Map(cardsFromNotes(note(pack, id), pack, id).map((c) => [c.id.slice(id.length + 2), c.back]))
const section = (body: string): string => cardsFromNotes(`# T\n\n## S\n\n${body}\n`, 'p', 'c').find((c) => c.id === 'c::S')?.back ?? ''

const FLEXI = backs('finance-mfi-2026-07', 'flexi-cap-vs-multi-cap')
const DRIFT = backs('finance-mfi-2026-07', 'style-drift-flexi-tax')

test('a callout that does not fit is dropped, marker and all', () => {
  assert.equal(
    FLEXI.get('Why it matters'),
    'If you buy "go anywhere" and get "mostly large caps forever," you may be paying active fees for something close to a large-cap fund — with a different return path than genuine all-cap exposure.',
  )
  const move = DRIFT.get('Investor move')!
  assert.match(move, /^• Know what your fund owns today/)
  assert.doesNotMatch(move, /Selling to/, 'the warning would not have fitted')
})

test('a callout that fits is kept as plain words', () => {
  assert.equal(section('Buy one.\n\n> [!warn] Then **wait**.'), 'Buy one. Then wait.')
  assert.equal(section('Buy one.\n\n> [!more] Why wait\n> Prices [move](#/x).'), 'Buy one. Why wait: Prices move.')
  // Alone in its section it is the card, shortened if need be.
  assert.equal(section(`> [!key] Short and first. ${'Long '.repeat(80)}end.`), 'Short and first.')
})

test('an answer ends where a sentence ends', () => {
  assert.equal(
    FLEXI.get('Big idea'),
    'Both are diversified equity categories, but built under different SEBI rules. Multi-caps must keep floors across all three market-cap buckets.',
  )
  const tail = ` Word ${'word '.repeat(60)}end.`
  assert.equal(section(`One is 3.5 wide. Two, e.g. Paris, is not.${tail}`), 'One is 3.5 wide. Two, e.g. Paris, is not.')
  assert.equal(section(`1. Ask why.\n2. Then${tail}`), '1. Ask why.', 'the "2." of a list ends nothing')
  assert.equal(section(`- first thing\n- second${tail}`), '• first thing', 'an item is a place to stop')
  assert.equal(section(`| A | B |\n|---|---|\n| one | two |\n| three |${tail} |`), 'A — B one — two')
  // Nothing to stop at: cut at a word, and say so.
  const cut = section(`word ${'word '.repeat(80)}end.`)
  assert.match(cut, /word…$/)
  assert.ok(cut.length <= 280)
})

test('a sentence that only introduced a figure goes with the figure', () => {
  assert.equal(
    FLEXI.get('What a "go-anywhere" fund can actually look like'),
    'A true multi-cap cannot look like that: it must hold at least 25% mid and 25% small.',
  )
  assert.equal(section('Kept. Look at this:\n\n```viz\n{}\n```'), 'Kept.')
  assert.equal(section('Three things:\n\n- one\n- two'), 'Three things: • one • two', 'a list is still there to point at')
  assert.ok(!DRIFT.has('How the story started'), 'a section that was only a figure makes no card')
})

test('no card in the museum shows markup or runs on past the limit', () => {
  let cards = 0
  for (const pack of readdirSync(PACKS)) {
    for (const file of readdirSync(new URL(`${pack}/concepts/`, PACKS))) {
      const id = file.replace(/\.md$/, '')
      for (const c of cardsFromNotes(note(pack, id), pack, id)) {
        cards++
        const where = `${pack}/${c.id}: ${c.back}`
        assert.doesNotMatch(c.back, /\[!/, where)
        assert.doesNotMatch(c.back, /^\s*>/, where)
        assert.doesNotMatch(c.back, /\*\*|\]\(|```|\u001f/, where)
        assert.doesNotMatch(c.back, /:$/, where)
        assert.ok(c.back.length > 0 && c.back.length <= 280, where)
      }
    }
    for (const file of readdirSync(new URL(`${pack}/sessions/`, PACKS))) {
      const s = JSON.parse(readFileSync(new URL(`${pack}/sessions/${file}`, PACKS), 'utf8'))
      if (s.kind !== 'quiz') continue
      for (const c of cardsFromQuiz(s, pack, 'x')) {
        assert.doesNotMatch(c.back, /\*\*|\]\(|\u001f/, `${pack}/${c.id}: ${c.back}`)
        assert.ok(c.back.length <= 280)
      }
    }
  }
  assert.ok(cards > 600, `${cards} cards read`)
})
