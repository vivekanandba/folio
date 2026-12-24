import assert from 'node:assert/strict'
import { test } from 'node:test'
import { KNOWN_KINDS } from '../tools/lint/referential.ts'
import {
  KIND_WEIGHT,
  addDays,
  buildToday,
  computeStreak,
  freshState,
  isDue,
  isLearned,
  learn,
  normalize,
  recallText,
  schedule,
  toGrade,
  today,
} from '../src/srs.ts'
import type { ConceptSrsState } from '../src/types.ts'

/* The guard that would have caught PR #18's broken main before any commit:
   every kind the linter accepts must have a mastery weight, and vice versa. */
test('KIND_WEIGHT ↔ KNOWN_KINDS parity', () => {
  for (const kind of KNOWN_KINDS) {
    assert.ok(kind in KIND_WEIGHT, `KIND_WEIGHT is missing "${kind}" — this breaks CI's tsc`)
  }
  for (const kind of Object.keys(KIND_WEIGHT)) {
    assert.ok(KNOWN_KINDS.has(kind), `linter KNOWN_KINDS is missing "${kind}"`)
  }
})

test('normalize clamps, toGrade thresholds', () => {
  assert.equal(normalize(5, 10), 0.5)
  assert.equal(normalize(20, 10), 1)
  assert.equal(normalize(1, 0), 0)
  assert.equal(toGrade(1), 5)
  assert.equal(toGrade(0.8), 4)
  assert.equal(toGrade(0.6), 3)
  assert.equal(toGrade(0.59), 2)
  assert.equal(toGrade(0), 0)
})

test('scheduler: SM-2 interval ladder on success, reset on lapse', () => {
  let s = freshState('p', 'c')
  assert.equal(s.due, undefined, 'nothing to recall yet')

  s = schedule(s, 1) // first success
  assert.equal(s.intervalDays, 1)
  assert.equal(s.reps, 1)

  s = schedule(s, 1) // second success
  assert.equal(s.intervalDays, 6)

  const third = schedule(s, 1) // third grows by ease
  assert.ok(third.intervalDays > 6, 'interval expands with ease')
  assert.equal(third.due, addDays(today(), third.intervalDays))

  const lapsed = schedule(third, 0.1) // failure
  assert.equal(lapsed.reps, 0)
  assert.equal(lapsed.intervalDays, 1)
  assert.equal(lapsed.lapses, third.lapses + 1)
})

test('scheduler: ease never falls below the floor; mastery stays in [0,1]', () => {
  let s = freshState('p', 'c')
  for (let i = 0; i < 20; i++) s = schedule(s, 0)
  assert.ok(s.ease >= 1.3, `ease floored (got ${s.ease})`)
  assert.ok(s.mastery >= 0 && s.mastery <= 1)
  for (let i = 0; i < 20; i++) s = schedule(s, 1, 'quiz')
  assert.ok(s.mastery <= 1)
})

test('buildToday: what is due and nothing else, interleaved across packs', () => {
  const t = today()
  const mk = (packId: string, conceptId: string, due: string): ConceptSrsState => ({
    ...freshState(packId, conceptId),
    due,
    reviewCount: 1,
  })
  const concepts: Record<string, ConceptSrsState> = {
    'a::1': mk('a', '1', addDays(t, -3)),
    'b::1': mk('b', '1', addDays(t, -1)),
    'a::2': mk('a', '2', t),
  }
  const refs = [
    { packId: 'a', conceptId: '1' }, { packId: 'a', conceptId: '2' },
    { packId: 'b', conceptId: '1' },
    // Never opened: a card must not ask about them.
    ...Array.from({ length: 6 }, (_, i) => ({ packId: 'c', conceptId: `n${i}` })),
  ]
  const queue = buildToday(concepts, refs)
  assert.ok(queue.some((q) => q.status === 'overdue') && queue.some((q) => q.status === 'due'))
  assert.deepEqual(queue.map((q) => `${q.ref.packId}::${q.ref.conceptId}`), ['a::1', 'b::1', 'a::2'])
})

test('the queue holds no concept that was not learned, and agrees with isDue', () => {
  const t = today()
  const st = (over: Partial<ConceptSrsState>): ConceptSrsState => ({ ...freshState('a', 'x'), ...over })
  const cases: [string, ConceptSrsState | undefined, boolean][] = [
    ['never opened', undefined, false],
    ['an exercise only', st({ reviewCount: 3, mastery: 0.4 }), false],
    ['learned today', learn(st({}), '2026-12-23T00:00:00.000Z'), false],
    ['due today', st({ due: t }), true],
    ['overdue', st({ due: addDays(t, -9) }), true],
    ['due tomorrow', st({ due: addDays(t, 1) }), false],
  ]
  for (const [name, state, want] of cases) {
    const queue = buildToday(state ? { 'a::x': state } : {}, [{ packId: 'a', conceptId: 'x' }])
    assert.equal(queue.length === 1, want, name)
    assert.equal(isDue(state), want, name)
    assert.equal(/^due now$/.test(recallText(state)), want, `${name}: ${recallText(state)}`)
  }
})

test('a store from before "learned" was the way in keeps its queue, on the same dates', () => {
  // As main wrote them before specs/041: every state has a due date, also one
  // that only an exercise made, and one only marked as learned.
  const t = today()
  const old = JSON.parse(JSON.stringify({
    'p::exercise': { packId: 'p', conceptId: 'exercise', ease: 1.96, intervalDays: 1, reps: 0, lapses: 1, due: addDays(t, -1), lastReviewedAt: `${addDays(t, -2)}T08:00:00.000Z`, mastery: 0.2, reviewCount: 1 },
    'p::marked': { packId: 'p', conceptId: 'marked', ease: 2.5, intervalDays: 0, reps: 0, lapses: 0, due: addDays(t, -4), lastReviewedAt: '', mastery: 0, reviewCount: 0, learnedAt: `${addDays(t, -4)}T08:00:00.000Z` },
    'p::today': { packId: 'p', conceptId: 'today', ease: 2.6, intervalDays: 6, reps: 2, lapses: 0, due: t, lastReviewedAt: `${addDays(t, -6)}T08:00:00.000Z`, mastery: 0.8, reviewCount: 2 },
    'p::later': { packId: 'p', conceptId: 'later', ease: 2.7, intervalDays: 16, reps: 3, lapses: 0, due: addDays(t, 9), lastReviewedAt: `${addDays(t, -7)}T08:00:00.000Z`, mastery: 0.9, reviewCount: 3 },
  })) as Record<string, ConceptSrsState>
  const refs = Object.values(old).map(({ packId, conceptId }) => ({ packId, conceptId }))
  const queue = buildToday(old, refs)
  assert.deepEqual(queue.map((q) => [q.ref.conceptId, q.state!.due]), [
    ['marked', addDays(t, -4)], ['exercise', addDays(t, -1)], ['today', t],
  ])
  for (const s of Object.values(old)) assert.ok(isLearned(s), `${s.conceptId} is not sent back to the start`)
})

test('computeStreak: consecutive days, forgiving about today', () => {
  const t = today()
  assert.equal(computeStreak({}), 0)
  assert.equal(computeStreak({ [t]: 1 }), 1)
  assert.equal(computeStreak({ [addDays(t, -1)]: 2, [addDays(t, -2)]: 1 }), 2, 'yesterday still counts')
  assert.equal(computeStreak({ [t]: 1, [addDays(t, -1)]: 1, [addDays(t, -3)]: 1 }), 2, 'gap breaks the streak')
})

test('passing again and again never sets a date that cannot be written', () => {
  let s = freshState('p', 'c')
  for (let i = 0; i < 60; i++) {
    s = schedule(s, 1)
    assert.match(s.due!, /^\d{4}-\d{2}-\d{2}$/, `pass ${i + 1}: ${s.due}`)
    assert.ok(!isDue(s), `pass ${i + 1}: not due at once`)
  }
  assert.equal(s.intervalDays, 3650)
  // One that a store already holds comes back in range at its next pass.
  assert.equal(schedule({ ...s, intervalDays: 9e9 }, 1).intervalDays, 3650)
  for (const broken of [NaN, -9e9, 'x' as never, undefined as never]) assert.equal(schedule({ ...s, intervalDays: broken }, 1).intervalDays, 1)
})
