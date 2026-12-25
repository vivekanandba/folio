// One recall a day (specs/047): the first result counts, what follows is practice.

import assert from 'node:assert/strict'
import { mock, test } from 'node:test'
import { installDomStub } from './support/dom-stub.ts'
import { installModuleHooks } from './support/module-hooks.mjs'

installModuleHooks()
installDomStub()
const progress = await import('../src/progress.ts')

const before = {
  packId: 'p', conceptId: 'c', ease: 2.5, intervalDays: 6, reps: 2, lapses: 0,
  due: '2027-01-10', lastReviewedAt: '2027-01-04T10:00:00.000Z', mastery: 0.5, reviewCount: 2, learnedAt: '2027-01-01T10:00:00.000Z',
}
const at = (utc: string, run: () => void, zone = 'UTC'): void => {
  const home = process.env.TZ
  process.env.TZ = zone
  mock.timers.enable({ apis: ['Date'], now: new Date(utc) })
  try { run() } finally {
    mock.timers.reset()
    if (home === undefined) delete process.env.TZ
    else process.env.TZ = home
  }
}
const start = (more: object = {}): void =>
  localStorage.setItem('folio-progress-v2', JSON.stringify({ version: 2, sessions: {}, attempts: [], daily: {}, concepts: { 'p::c': { ...before, ...more } } }))
const play = (score: number, id = 'quiz'): void => {
  progress.saveSessionResult({ packId: 'p', sessionId: id, kind: 'quiz', score, maxScore: 5, completedAt: new Date().toISOString() }, ['c'])
}
const state = () => progress.getConceptState('p', 'c')!

test('five passes in a day are one recall', () => {
  start()
  at('2027-01-10T10:00:00.000Z', () => {
    play(5)
    const once = state()
    assert.equal(once.due, '2027-01-25', 'six days times 2.5')
    for (const id of ['b', 'c', 'd', 'e']) play(4, id)
    const { due, intervalDays, ease, reps, lapses } = state()
    assert.deepEqual({ due, intervalDays, ease, reps, lapses }, { due: once.due, intervalDays: 15, ease: once.ease, reps: 3, lapses: 0 })
    assert.equal(state().reviewCount, 7, 'each is counted as done')
    assert.notEqual(state().mastery, once.mastery, 'and moves mastery')
    assert.equal(progress.loadProgress().attempts.length, 5)
  })
  at('2027-01-25T10:00:00.000Z', () => {
    play(5)
    assert.equal(state().reps, 4, 'the next time counts again')
    assert.ok(state().due! > '2027-02-25')
  })
})

test('a weak result and a good one after it: due tomorrow, one lapse', () => {
  start()
  at('2027-01-10T10:00:00.000Z', () => {
    play(1)
    play(1)
    play(5)
    play(5)
    assert.equal(state().due, '2027-01-11')
    assert.deepEqual([state().lapses, state().reps], [1, 0])
  })
  at('2027-01-11T10:00:00.000Z', () => {
    play(5)
    assert.equal(state().due, '2027-01-12', 'and it begins again from one day')
  })
})

test('cards after an exercise that day: the date stays, the next cards have their turn', () => {
  start()
  at('2027-01-10T10:00:00.000Z', () => {
    play(5)
    const { due } = state()
    progress.recordConceptReview('p', 'c', 0.2)
    assert.deepEqual([state().due, state().lapses, state().recalls], [due, 0, 1])
  })
})

test('what is due counts, though the clock was set forward since', () => {
  // Learned at half past seven in the evening in London, due the next day; then a flight to Delhi.
  start({ due: '2027-01-11', intervalDays: 1, reps: 1, lastReviewedAt: '2027-01-10T19:30:00.000Z', learnedAt: '2027-01-10T19:30:00.000Z' })
  at('2027-01-11T06:00:00.000Z', () => {
    progress.recordConceptReview('p', 'c', 1)
    assert.equal(state().due, '2027-01-17')
    progress.recordConceptReview('p', 'c', 1)
    assert.equal(state().due, '2027-01-17', 'and only once')
  }, 'Asia/Kolkata')
})

test('the day is the learner\'s own', () => {
  start()
  // Half past eleven in the evening in India, and half an hour after midnight.
  at('2027-01-10T18:00:00.000Z', () => play(5), 'Asia/Kolkata')
  assert.equal(state().reps, 3)
  at('2027-01-10T19:00:00.000Z', () => play(5), 'Asia/Kolkata')
  assert.equal(state().reps, 4)
  localStorage.clear()
})
