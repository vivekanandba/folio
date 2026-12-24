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

test('steps with a code block each keep their words', () => {
  const code = '\n\n```sh\nx\n```\n\n'
  assert.equal(section(`- First thing.\n- Second thing.\n- Look here:${code}`), '• First thing. • Second thing.')
  assert.equal(section(`1. Ask why.\n2. Then run:${code}3. Done.`), '1. Ask why. 3. Done.')
  assert.equal(section(`1. Install it:${code}2. Run it:${code}`), '', 'nothing but pointers is no card')
  assert.equal(section(`Kept, e.g. Paris is here. See this:${code}`), 'Kept, e.g. Paris is here.')
})

test('what is not the end of a sentence', () => {
  const long = 'word '.repeat(60)
  // A paragraph's end is a stop, so that the "1." after it need not be one.
  assert.equal(section(`No full stop here\n\n1. ${long}`), 'No full stop here')
  assert.match(backs('math-xii-2026', 'continuity-differentiability').get('Continuity is not enough')!, /\|x\| at 0 is continuous.*RHD = \+1\.$/)
  // A capital or a number before the full stop does end one.
  assert.match(backs('math-xii-space-2026', 'linear-programming').get('The sign-inversion trap')!, /recover max Z\.$/)
  assert.equal(section(`It holds for xy < 1. Then ${long}.`), 'It holds for xy < 1.')
  assert.equal(section(`One. "A bubble. It is ${long}."`), 'One.', 'not half a quotation')
  for (const abbr of ['vs', 'cf', 'approx', 'Dr', 'St', 'i.e']) assert.equal(section(`One. It is ${abbr}. Two ${long}`), 'One.')
  assert.match(section(`Three things:\n- ${long}`), /…$/, 'an introduction is no answer')
})

test('callouts next to each other, and what is inside them', () => {
  const at = (n: number): string => 'w'.repeat(n)
  assert.equal(section(`${at(100)}.\n\n> [!key] ${at(90)}.\n> [!warn] ${at(100)}.`), `${at(100)}. ${at(90)}.`, 'each is weighed against the room left')
  const row = 'r'.repeat(260)
  assert.match(section(`| Head | er |\n|---|---|\n| ${row} | ${row} |`), /^Head — er r+/, 'a header is no answer without its first row')
  assert.equal(section(`> [!key] Two:\n> - one\n> - two ${row}${row}`), 'Two: • one')
  assert.equal(section('A.\n\n> [!foo-bar] B.\n> - one\n> - two'), 'A. B. • one • two')
  assert.equal(section('Use `f(*a, *b)` and **`x[i](y)`**.'), 'Use f(*a, *b) and x[i](y).')
  const idea = cardsFromNotes('# T\n\n> First line\n> second line.\n', 'p', 'c')[0].back
  assert.equal(idea, 'First line second line.')
})

test('the note\'s closing line about its source is on no card', () => {
  assert.equal(section('- One.\n\n*(Personal study notes; not investment advice.)*'), '• One.')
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
        assert.doesNotMatch(c.back, /\*\*|\]\(|```|[\u0001\u001f]/, where)
        assert.doesNotMatch(c.back, /:$/, where)
        assert.doesNotMatch(c.back, /Personal study notes/, where)
        assert.ok(c.back.length > 0 && c.back.length <= 280, where)
      }
    }
    for (const file of readdirSync(new URL(`${pack}/sessions/`, PACKS))) {
      const s = JSON.parse(readFileSync(new URL(`${pack}/sessions/${file}`, PACKS), 'utf8'))
      if (s.kind !== 'quiz') continue
      for (const c of cardsFromQuiz(s, pack, s.conceptIds[0], () => true)) {
        assert.doesNotMatch(c.back, /\*\*|\]\(|\u001f/, `${pack}/${c.id}: ${c.back}`)
        assert.ok(c.back.length <= 280)
      }
    }
  }
  assert.ok(cards > 600, `${cards} cards read`)
})
