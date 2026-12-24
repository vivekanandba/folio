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

const { cardsFromQuiz, deriveFlashcards } = await import('../src/flashcards.ts')
const { quizModule } = await import('../src/sessions/quiz.ts')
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
      packId: 'p', meta: { concepts: ['a', 'b', 'c'], sessions: ['q.json'] }, conceptSlugs: ['a', 'b', 'c'],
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
