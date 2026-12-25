// Which quiz questions a review may ask (specs/043). A quiz covers several
// concepts, and a review of one of them must not ask about the others before
// they are learned.

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { lintPack } from '../tools/lint/referential.ts'
import { installDomStub } from './support/dom-stub.ts'
import { installModuleHooks } from './support/module-hooks.mjs'

installModuleHooks()
const { document } = installDomStub()
const PUBLIC = new URL('../public/', import.meta.url).pathname
globalThis.fetch = (async (input: string | URL) => {
  const path = String(input).replace(/^https?:\/\/[^/]+/, '').replace(/^\//, '').split('?')[0]
  const body = readFileSync(join(PUBLIC, path), 'utf8')
  return { ok: true, status: 200, json: async () => JSON.parse(body), text: async () => body } as Response
}) as typeof fetch

const { cardsForRound, cardsFromQuiz, deriveFlashcards } = await import('../src/flashcards.ts')
const { quizModule } = await import('../src/sessions/quiz.ts')
const { getConceptState, recordConceptReview, saveSessionResult } = await import('../src/progress.ts')
const { recallRounds } = await import('../src/srs.ts')
const { renderReview } = await import('../src/pages/review.ts')

const question = (prompt: string, conceptIds?: string[]) => ({
  prompt, choices: ['right', 'wrong'], answerIndex: 0, explanation: 'Because.', ...(conceptIds ? { conceptIds } : {}),
})
const quiz = (conceptIds: string[], ...questions: ReturnType<typeof question>[]) =>
  ({ id: 'q', kind: 'quiz' as const, title: 'Q', conceptIds, questions })
const asked = (s: ReturnType<typeof quiz>, concept: string, ...learned: string[]): string[] =>
  cardsFromQuiz(s, 'p', concept, (id) => learned.includes(id)).map((c) => c.front)

test('a tagged question is asked for its own concepts, once all of them are learned', () => {
  const s = quiz(['a', 'b', 'c'], question('of a', ['a']), question('of a and b', ['a', 'b']), question('of c', ['c']))
  assert.deepEqual(asked(s, 'a', 'a'), ['of a'], 'b is not learned, so the shared question waits')
  assert.deepEqual(asked(s, 'a', 'a', 'b', 'c'), ['of a', 'of a and b'], 'and c\'s question is never a\'s')
  assert.deepEqual(asked(s, 'b', 'a', 'b'), ['of a and b'])
})

test('an untagged question waits until everything in its quiz is learned', () => {
  const s = quiz(['a', 'b'], question('of either'), question('of a', ['a']))
  assert.deepEqual(asked(s, 'a', 'a'), ['of a'])
  assert.deepEqual(asked(s, 'a', 'a', 'b'), ['of either', 'of a'])
})

test('a quiz about one concept needs no tags', () => {
  const s = quiz(['a'], question('one'), question('two'))
  assert.deepEqual(asked(s, 'a', 'a'), ['one', 'two'])
  assert.deepEqual(asked(s, 'other', 'a', 'other'), [], 'and is no card for a concept it does not list')
})

test('a card keeps the number of its question, whichever others are left out', () => {
  const s = quiz(['a', 'b'], question('of b', ['b']), question('of a', ['a']))
  assert.deepEqual(cardsFromQuiz(s, 'p', 'a', () => true).map((c) => c.id), ['q::q1'])
})

const PACK = 'ai-agent-ready-web-2026'
const meta = JSON.parse(readFileSync(join(PUBLIC, `content/packs/${PACK}/folio.json`), 'utf8')) as { concepts: string[]; sessions: string[] }

test('shipped: with one concept learned, the review asks nothing about the others', async () => {
  const [first, ...rest] = meta.concepts
  const cards = (learned: string[]) =>
    deriveFlashcards(`packs/${PACK}`, PACK, first, meta.sessions, (id) => learned.includes(id))
  const alone = await cards([first])
  assert.ok(alone.length > 0, 'the note gives cards from the first day')
  assert.ok(!alone.some((c) => /robots\.txt/i.test(c.front)), 'and robots.txt is not among them')
  assert.ok((await cards([first, ...rest])).some((c) => c.origin === 'quiz'), 'quiz cards come once the hall is learned')
})

/** Work the review through to its end and return the text of every screen. The first concept is due. */
async function reviewed(learnedToo: string[]): Promise<string[]> {
  const states: Record<string, unknown> = {}
  meta.concepts.forEach((conceptId, i) => {
    // The first is learned and due. The others were only practised: a state, and no recall date.
    states[`${PACK}::${conceptId}`] = {
      packId: PACK, conceptId, ease: 2.5, intervalDays: 0, reps: 0, lapses: 0, lastReviewedAt: '', mastery: 0.4, reviewCount: 1,
      ...(i === 0 ? { due: '2026-01-01' } : learnedToo.includes(conceptId) ? { due: '2099-01-01' } : {}),
    }
  })
  localStorage.setItem('folio-progress-v2', JSON.stringify({ version: 2, sessions: {}, concepts: states, attempts: [], daily: {} }))
  const root = document.createElement('div') as unknown as HTMLElement
  document.body.append(root as never)
  await renderReview(root)
  const screens: string[] = []
  for (let i = 0; i < 60 && !root.querySelector('.review-summary'); i++) {
    screens.push(root.textContent ?? '')
    const button = root.querySelectorAll<HTMLElement>('.grade-btn')[0] ?? root.querySelectorAll<HTMLElement>('.primary')[0]
    button?.click()
    await new Promise((r) => setTimeout(r, 5))
  }
  assert.ok(root.querySelector('.review-summary'), 'the round was worked to its end')
  localStorage.clear()
  return screens
}

test('the review page passes on what is learned, not merely what it has seen', async () => {
  const quizzes = meta.sessions.map((f) => JSON.parse(readFileSync(join(PUBLIC, `content/packs/${PACK}/sessions/${f}`), 'utf8')))
    .filter((s) => s.kind === 'quiz' && s.conceptIds.length > 1)
  assert.ok(quizzes.length > 0)
  const questions = quizzes.flatMap((s) => s.questions)
  const alone = await reviewed([])
  for (const q of questions) {
    if (q.conceptIds && q.conceptIds.every((id: string) => id === meta.concepts[0])) continue
    assert.ok(!alone.some((t) => t.includes(q.prompt)), `asked: ${q.prompt}`)
  }
  const all = await reviewed(meta.concepts)
  assert.ok(questions.some((q) => all.some((t) => t.includes(q.prompt))), 'with the hall learned, its quiz is asked')
})

test('a tag must be one of the quiz\'s own concepts', () => {
  const messages = (conceptIds: unknown): string[] => {
    const data = quiz(['a', 'b'], { ...question('?'), conceptIds } as never)
    return lintPack({
      packId: 'p', meta: { id: 'p', concepts: ['a', 'b', 'c'], sessions: ['q.json'] }, conceptSlugs: ['a', 'b', 'c'],
      sessionFiles: ['q.json'], sessions: [{ file: 'q.json', data }],
    }).map((i) => `${i.level}: ${i.message}`)
  }
  assert.deepEqual(messages(['a', 'b']), [])
  assert.deepEqual(messages(undefined), [])
  assert.match(messages(['c']).join(), /error: questions\[0\]\.conceptIds: "c" is not one of the quiz's own/, 'in the hall, but not in the quiz')
  assert.match(messages(['a', 'a']).join(), /error: .*listed twice/)
  assert.match(messages([]).join(), /error: .*at least one/)
  assert.match(messages('a').join(), /error: .*at least one/)
  const ctx = {} as never
  assert.deepEqual(quizModule.validate!(quiz(['a'], question('?', ['a'])), ctx), [])
  assert.equal(quizModule.validate!(quiz(['a'], question('?', ['b'])), ctx).length, 1)
})

/* ------------------------------------------ which cards, and whose turn ---- */

const card = (origin: 'note' | 'quiz', n: number) => ({ id: `${origin}${n}`, packId: 'p', conceptId: 'c', front: '', back: '', origin })
const deck = (notes: number, quizzes: number) =>
  [...Array.from({ length: notes }, (_, n) => card('note', n)), ...Array.from({ length: quizzes }, (_, n) => card('quiz', n))]
const ids = (cards: { id: string }[]): string[] => cards.map((c) => c.id)

test('a review goes on where the last one stopped, notes and quiz together', () => {
  const d = deck(5, 2)
  assert.deepEqual([0, 1, 2, 3].map((r) => ids(cardsForRound(d, r, 3))), [
    ['note0', 'note1', 'quiz0'],
    ['note2', 'note3', 'quiz1'],
    ['note0', 'note4', 'quiz0'],
    ['note1', 'note2', 'quiz1'],
  ])
  assert.deepEqual(ids(cardsForRound(d, 1, 3)), ids(cardsForRound(d, 1, 3)), 'the same round asks the same')
  assert.deepEqual(ids(cardsForRound(deck(2, 6), 1, 3)), ['note1', 'quiz2', 'quiz3'], 'the larger kind takes the place left over')
  assert.deepEqual(ids(cardsForRound(deck(4, 0), 1, 3)), ['note0', 'note1', 'note3'], 'one kind alone takes them all')
  assert.deepEqual(ids(cardsForRound(deck(1, 1), 7, 3)), ['note0', 'quiz0'], 'never the same card twice')
  assert.deepEqual(cardsForRound([], 3, 3), [])
})

test('every card of every shipped concept is asked, within the rounds it takes', async () => {
  const packs = JSON.parse(readFileSync(join(PUBLIC, 'content/catalog.json'), 'utf8')).packs as { id: string; path: string }[]
  let concepts = 0
  for (const { id, path } of packs) {
    const m = JSON.parse(readFileSync(join(PUBLIC, `content/${path}/folio.json`), 'utf8')) as typeof meta
    for (const conceptId of m.concepts) {
      const all = await deriveFlashcards(path, id, conceptId, m.sessions, () => true)
      const both = new Set(all.map((c) => c.origin)).size === 2
      concepts++
      for (const size of [2, 3]) {
        const left = new Set(ids(all))
        for (let round = 0; round < all.length; round++) {
          const cards = cardsForRound(all, round, size)
          assert.ok(cards.length <= size && new Set(cards).size === cards.length)
          if (both) assert.equal(new Set(cards.map((c) => c.origin)).size, 2, `${id}/${conceptId}: one of each`)
          cards.forEach((c) => left.delete(c.id))
        }
        assert.deepEqual([...left], [], `${id}/${conceptId}, ${size} at a time`)
      }
    }
  }
  assert.ok(concepts > 150, `${concepts} concepts`)
})

test('the review page asks three cards, or two before a drill, and others the next time', async () => {
  const { dailyDrill } = await import('../src/gauntlet/generators.ts')
  const run = async (pack: string, concept: string): Promise<string[][]> => {
    const state = { packId: pack, conceptId: concept, ease: 2.5, intervalDays: 6, reps: 2, lapses: 0, lastReviewedAt: '', mastery: 0.6, reviewCount: 9 }
    let store = { version: 2, sessions: {}, concepts: { [`${pack}::${concept}`]: { ...state, due: '2026-01-01' } as Record<string, unknown> }, attempts: [], daily: {} }
    const rounds: string[][] = []
    for (let round = 0; round < 2; round++) {
      localStorage.setItem('folio-progress-v2', JSON.stringify(store))
      const root = document.createElement('div') as unknown as HTMLElement
      document.body.append(root as never)
      await renderReview(root)
      const fronts: string[] = []
      for (let i = 0; i < 40 && !root.querySelector('.review-summary'); i++) {
        const face = root.querySelector('.flashcard')
        const grade = root.querySelectorAll<HTMLElement>('.grade-btn')[0]
        if (face && !grade) fronts.push(face.textContent ?? '')
        ;(grade ?? root.querySelectorAll<HTMLElement>('.primary').at(-1))?.click() // the last: a drill keeps its lock button
        await new Promise((r) => setTimeout(r, 5))
      }
      rounds.push(fronts)
      const after = getConceptState(pack, concept)!
      assert.equal(after.recalls, round + 1, 'the round is counted')
      store = { ...store, concepts: { [`${pack}::${concept}`]: { ...after, due: '2026-01-01' } } }
    }
    localStorage.clear()
    return rounds
  }
  assert.equal(dailyDrill('sysarch-lss-2026', 'what-is-architecture', '2026-12-24'), null, 'fixture: no drill here')
  const [first, second] = await run('sysarch-lss-2026', 'what-is-architecture')
  assert.equal(first.length, 3)
  const all = await deriveFlashcards('packs/sysarch-lss-2026', 'sysarch-lss-2026', 'what-is-architecture', [], () => true)
  assert.deepEqual(first, cardsForRound(all, 0, 3).map((c) => c.front), 'the first recall starts at the first cards, after nine sessions too')
  assert.notDeepEqual(second, first)
  assert.ok(dailyDrill('sysarch-lss-2026', 'quality-attributes', '2026-12-24'), 'fixture: a drill here')
  const [a, b] = await run('sysarch-lss-2026', 'quality-attributes')
  assert.deepEqual([a.length, b.length], [2, 2])
  assert.deepEqual(a.filter((f) => b.includes(f)), [], 'nothing asked twice running')
})

test('only a recall counts as a round, and a broken count starts over', () => {
  const put = (recalls: unknown): void => localStorage.setItem('folio-progress-v2', JSON.stringify({
    version: 2, sessions: {}, attempts: [], daily: {},
    concepts: { 'p::c': { packId: 'p', conceptId: 'c', ease: 2.5, intervalDays: 6, reps: 2, lapses: 0, due: '2026-01-01', lastReviewedAt: '', mastery: 0.6, reviewCount: 9, recalls } },
  }))
  put(4)
  saveSessionResult({ packId: 'p', sessionId: 's', kind: 'quiz', score: 1, maxScore: 1, completedAt: new Date().toISOString() }, ['c'])
  assert.equal(getConceptState('p', 'c')!.recalls, 4, 'an exercise is no recall round')
  recordConceptReview('p', 'c', 1)
  assert.equal(getConceptState('p', 'c')!.recalls, 5)
  for (const broken of [-1, 0.5, 'x', '1', null]) {
    put(broken)
    assert.equal(recallRounds(getConceptState('p', 'c')), 0, String(broken))
    recordConceptReview('p', 'c', 1)
    assert.equal(getConceptState('p', 'c')!.recalls, 1, String(broken))
  }
  localStorage.clear()
})
