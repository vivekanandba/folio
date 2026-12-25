// Progress persistence and routing — the two modules that decide what a
// returning visitor sees, neither of which had ever executed under test.
//
// Progress is the one place in folio holding data the user cannot recreate:
// a lost or corrupted store silently erases months of revision history. The
// migration path (v1 → v2) and the import/export round-trip are therefore
// tested for what they PRESERVE, not just for not throwing.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { installDomStub } from './support/dom-stub.ts'
import { installModuleHooks } from './support/module-hooks.mjs'

installModuleHooks()
installDomStub()

const progress = await import('../src/progress.ts')
const router = await import('../src/router.ts')
const { addDays, dayOf, today } = await import('../src/srs.ts')
const { el, clear, prettyId } = await import('../src/dom.ts')

const store = () => globalThis.localStorage as unknown as Storage
const reset = (): void => store().clear()

const result = (over: Record<string, unknown> = {}) => ({
  packId: 'p1',
  sessionId: 's1',
  kind: 'quiz',
  score: 4,
  maxScore: 5,
  completedAt: new Date().toISOString(),
  ...over,
})

/* -------------------------------------------------------------- progress --- */

test('an empty store loads as a valid v2 shape', () => {
  reset()
  const s = progress.loadProgress()
  assert.equal(s.version, 2)
  assert.deepEqual(s.sessions, {})
  assert.deepEqual(s.concepts, {})
  assert.ok(Array.isArray(s.attempts))
})

test('a saved session result round-trips', () => {
  reset()
  progress.saveSessionResult(result() as never, ['c1'])
  const got = progress.getSessionResult('p1', 's1')
  assert.ok(got, 'the result should be retrievable')
  assert.equal(got.score, 4)
  assert.equal(got.maxScore, 5)
})

test('a walkthrough is finished, not failed', () => {
  reset()
  progress.saveSessionResult(result({ kind: 'explainer', score: 0, maxScore: 0 }) as never, ['c1'])
  const s = progress.loadProgress()
  const c = s.concepts['p1::c1']
  assert.equal(c.lapses, 0, 'reading something is not a lapse')
  assert.equal(c.reps, 1)
  assert.equal(c.ease, 2.6, 'the ease a finished walkthrough always gave')
  assert.ok(Math.abs(c.mastery - 0.3) < 1e-9, 'only the kind weight')
  assert.equal(s.attempts[0].normalized, 1)
  assert.equal(progress.resultText(progress.getSessionResult('p1', 's1')!), 'done')
  assert.equal(progress.resultText(result() as never), '4/5')
  assert.equal(progress.resultText(result({ kind: 'explainer', score: 1, maxScore: 1 }) as never), 'done', 'as stored before')
  // A scored session on something learned that went to nothing is still a miss.
  progress.recordConceptReview('p1', 'c2', 1)
  const later = progress.loadProgress() // on another day: one recall counts per day (specs/047)
  later.concepts['p1::c2'].lastReviewedAt = '2026-01-01T10:00:00.000Z'
  later.concepts['p1::c2'].due = today()
  store().setItem('folio-progress-v2', JSON.stringify(later))
  progress.saveSessionResult(result({ sessionId: 's2', score: 0, maxScore: 5 }) as never, ['c2'])
  assert.equal(progress.loadProgress().concepts['p1::c2'].lapses, 1)
})

test('a v1 walkthrough migrates as finished', () => {
  reset()
  store().setItem('folio-progress-v1', JSON.stringify({
    version: 1, sessions: { 'p1::s1': result({ kind: 'explainer', score: 0, maxScore: 0 }) },
  }))
  assert.equal(progress.loadProgress().attempts[0].normalized, 1)
})

test('saving a result records an attempt and a daily count', () => {
  reset()
  progress.saveSessionResult(result() as never, ['c1'])
  const s = progress.loadProgress()
  assert.equal(s.attempts.length, 1, 'one attempt recorded')
  assert.equal(Object.values(s.daily).reduce((a, b) => a + b, 0), 1)
})

test('pack completion counts only sessions actually done', () => {
  reset()
  progress.saveSessionResult(result({ sessionId: 's1' }) as never, [])
  progress.saveSessionResult(result({ sessionId: 's3' }) as never, [])
  const c = progress.packCompletion('p1', ['s1', 's2', 's3', 's4'])
  assert.deepEqual(c, { done: 2, total: 4 })
})

test('completion never counts another pack\'s work', () => {
  reset()
  progress.saveSessionResult(result({ packId: 'other', sessionId: 's1' }) as never, [])
  assert.deepEqual(progress.packCompletion('p1', ['s1']), { done: 0, total: 1 })
})

test('resume points at the most recent session of the last pack', () => {
  reset()
  progress.saveSessionResult(result({ sessionId: 'old', completedAt: '2026-01-01T00:00:00.000Z' }) as never, [])
  progress.saveSessionResult(result({ sessionId: 'new', completedAt: '2026-06-01T00:00:00.000Z' }) as never, [])
  const r = progress.getResume()
  assert.equal(r?.packId, 'p1')
  assert.equal(r?.last?.sessionId, 'new')
})

test('resume is null before anything has been done', () => {
  reset()
  assert.equal(progress.getResume(), null)
})

test('marking a concept learned is idempotent about its timestamp', () => {
  reset()
  progress.markConceptLearned('p1', 'c1')
  const first = progress.getConceptState('p1', 'c1')?.learnedAt
  assert.ok(first, 'learnedAt should be set')
  progress.markConceptLearned('p1', 'c1')
  assert.equal(progress.getConceptState('p1', 'c1')?.learnedAt, first, 'must not be overwritten')
})

const concept = (id: string) => progress.getConceptState('p1', id)!
const walk = (sessionId = 'w1') => result({ sessionId, kind: 'explainer', score: 0, maxScore: 0 }) as never

test('both ways of learning put the first recall on the next day', () => {
  reset()
  progress.saveSessionResult(walk(), ['walked'])
  progress.markConceptLearned('p1', 'marked')
  for (const c of ['walked', 'marked']) {
    assert.equal(concept(c).due, addDays(today(), 1), c)
    assert.ok(concept(c).learnedAt, c)
    assert.equal(concept(c).lapses, 0, c)
  }
})

test('learning again, either way, never moves a date already set', () => {
  for (const due of [addDays(today(), 12), addDays(today(), -3)]) {
    reset()
    const st = { packId: 'p1', conceptId: 'c1', ease: 2.2, intervalDays: 14, reps: 3, lapses: 1, due, lastReviewedAt: '2026-12-01T00:00:00.000Z', mastery: 0.8, reviewCount: 4 }
    store().setItem('folio-progress-v2', JSON.stringify({ version: 2, sessions: {}, concepts: { 'p1::c1': st }, attempts: [], daily: {} }))
    progress.saveSessionResult(walk(), ['c1'])
    progress.markConceptLearned('p1', 'c1')
    const { ease, intervalDays, reps, lapses, due: now, lastReviewedAt } = concept('c1')
    assert.deepEqual({ ease, intervalDays, reps, lapses, due: now, lastReviewedAt },
      { ease: 2.2, intervalDays: 14, reps: 3, lapses: 1, due, lastReviewedAt: '2026-12-01T00:00:00.000Z' })
  }
})

test('a concept with an older history, walked through for the first time today, is still recalled by an exercise', () => {
  reset()
  const st = { packId: 'p1', conceptId: 'c1', ease: 2.5, intervalDays: 6, reps: 2, lapses: 0, due: addDays(today(), -1), lastReviewedAt: '2026-12-01T00:00:00.000Z', mastery: 0.8, reviewCount: 2 }
  store().setItem('folio-progress-v2', JSON.stringify({ version: 2, sessions: {}, concepts: { 'p1::c1': st }, attempts: [], daily: {} }))
  progress.saveSessionResult(walk(), ['c1'])
  progress.saveSessionResult(result({ score: 5 }) as never, ['c1'])
  assert.equal(concept('c1').due, addDays(today(), 15))
})

test('an exercise alone counts as played and moves mastery, but starts no recall', () => {
  reset()
  store().setItem('folio-progress-v2', JSON.stringify({ version: 2, sessions: {}, attempts: [], daily: {},
    concepts: { 'p1::known': { packId: 'p1', conceptId: 'known', ease: 2.5, intervalDays: 1, reps: 1, lapses: 0, due: today(), lastReviewedAt: '', mastery: 0.3, reviewCount: 1, learnedAt: `${addDays(today(), -1)}T08:00:00.000Z` } } }))
  progress.saveSessionResult(result({ score: 1, maxScore: 5 }) as never, ['known', 'unread'])
  assert.ok(progress.getSessionResult('p1', 's1'))
  const c = concept('unread')
  assert.equal(c.due, undefined)
  assert.deepEqual([c.lapses, c.reps, c.reviewCount], [0, 0, 1], 'no lapse for something nobody taught')
  assert.ok(Math.abs(c.mastery - 0.2) < 1e-9)
  assert.equal(concept('known').lapses, 1, 'the learned one is graded as ever')
  // Reading it afterwards opens the way in.
  progress.markConceptLearned('p1', 'unread')
  assert.equal(concept('unread').due, addDays(today(), 1))
  assert.equal(concept('unread').reviewCount, 1)
})

test('a concept review records SRS state', () => {
  reset()
  // (packId, conceptId, normalized) — this used to be called with seven
  // arguments from an older signature and still passed, because the extras
  // were simply ignored. It was asserting against a call the app never makes.
  progress.recordConceptReview('p1', 'c1', 1)
  const st = progress.getConceptState('p1', 'c1')
  assert.ok(st, 'concept state should exist after a review')
})

test('export → import round-trips the whole store', () => {
  reset()
  progress.saveSessionResult(result() as never, ['c1'])
  progress.markConceptLearned('p1', 'c2')
  const exported = progress.exportProgress()

  reset()
  assert.equal(progress.getSessionResult('p1', 's1'), undefined, 'store really was cleared')

  const res = progress.importProgress(exported)
  assert.equal(res.ok, true, `import should succeed: ${res.error ?? ''}`)
  assert.equal(progress.getSessionResult('p1', 's1')?.score, 4, 'session survived the round-trip')
  assert.ok(progress.getConceptState('p1', 'c2')?.learnedAt, 'concept survived the round-trip')
})

test('a backup exported before milestones existed still imports', () => {
  // The milestones map was added WITHOUT bumping the store version, precisely
  // so this keeps working: importProgress refuses anything whose version is
  // not 2, and every ledger a learner already exported says 2.
  reset()
  const preFeature = JSON.stringify({
    version: 2,
    sessions: { 'p1::s1': { packId: 'p1', sessionId: 's1', kind: 'quiz', score: 4, maxScore: 5, completedAt: '2026-09-01T00:00:00.000Z' } },
    concepts: {},
    attempts: [],
    daily: { '2026-09-01': 1 },
  })
  const res = progress.importProgress(preFeature)
  assert.equal(res.ok, true, `a pre-milestone backup must import: ${res.error ?? ''}`)
  assert.equal(progress.getSessionResult('p1', 's1')?.score, 4)
  assert.deepEqual(
    progress.earnedMilestones({ halls: [] }),
    [],
    'and starts with an empty wall rather than a crash',
  )
})

test('a plaque is awarded once, recorded, and never awarded again', () => {
  reset()
  const halls = [{ packId: 'p1', title: 'Hall One', sessionIds: ['s1'] }]
  const first = progress.saveSessionResult(result() as never, ['c1'], { halls })
  assert.ok(first.length > 0, 'finishing the only session in a hall should earn something')
  assert.ok(first.some((m) => m.id === 'first-exhibit'), 'including the first exhibit')
  assert.ok(first.some((m) => m.id === 'hall-complete:p1'), 'and the hall being complete')

  const again = progress.saveSessionResult(result({ sessionId: 's2' }) as never, ['c1'], { halls })
  assert.ok(
    !again.some((m) => m.id === 'first-exhibit'),
    'the first exhibit cannot be first a second time',
  )

  // And it is on the wall, with a date, readable later.
  const wall = progress.earnedMilestones({ halls })
  assert.ok(wall.some((row) => row.milestone.id === 'first-exhibit'), 'the plaque is kept')
  assert.match(wall[0].at, /^\d{4}-\d{2}-\d{2}T/, 'and carries when it was earned')
})

test('a plaque survives a reload, because it lives in the store', () => {
  reset()
  const halls = [{ packId: 'p1', title: 'Hall One', sessionIds: ['s1'] }]
  progress.saveSessionResult(result() as never, ['c1'], { halls })
  const exported = progress.exportProgress()
  assert.match(exported, /"milestones"/, 'the ledger carries the wall')

  reset()
  assert.deepEqual(progress.earnedMilestones({ halls }), [], 'cleared')
  progress.importProgress(exported)
  assert.ok(
    progress.earnedMilestones({ halls }).some((r) => r.milestone.id === 'first-exhibit'),
    'and comes back with the ledger',
  )
})

test('a plaque stays on the wall after the thing it records has lapsed', () => {
  // The whole permanence promise, and the one way it was quietly broken: the
  // shelf used to read its inscriptions off the CURRENTLY-satisfied set, so a
  // streak plaque disappeared the day the streak did — and detect() refuses to
  // re-award what is already recorded, so it was gone for good.
  reset()
  const storage = globalThis.localStorage as unknown as Storage
  const day = (back: number): string =>
    addDays(today(), -back)

  // Three days running, ending today: streak-3 is live and gets awarded.
  storage.setItem('folio-progress-v2', JSON.stringify({
    version: 2, sessions: {}, concepts: {}, attempts: [],
    daily: { [day(0)]: 1, [day(1)]: 1, [day(2)]: 1 },
  }))
  const earned = progress.recordConceptReview('p1', 'c1', 1)
  assert.ok(earned.some((m) => m.id === 'streak-3'), 'precondition: the streak plaque was earned')

  // Now let it lapse — the same ledger, but the visits are old.
  const lapsed = JSON.parse(progress.exportProgress()) as { daily: Record<string, number> }
  lapsed.daily = { [day(4)]: 1, [day(5)]: 1, [day(6)]: 1 }
  storage.setItem('folio-progress-v2', JSON.stringify(lapsed))

  const wall = progress.earnedMilestones({ halls: [] })
  assert.ok(
    wall.some((row) => row.milestone.id === 'streak-3'),
    'a plaque records what WAS earned; a broken streak cannot unearn it',
  )
  assert.equal(
    wall.find((row) => row.milestone.id === 'streak-3')?.milestone.title,
    'Three nights running',
    'and it still reads correctly',
  )
})

test('a hall that has left the catalog keeps its plaque, named as best it can', () => {
  reset()
  const halls = [{ packId: 'p1', title: 'Hall One', sessionIds: ['s1'] }]
  progress.saveSessionResult(result() as never, [], { halls })
  assert.ok(
    progress.earnedMilestones({ halls }).some((r) => r.milestone.title === 'Hall One — complete'),
  )
  // The pack is gone from the catalog — retired, renamed, whatever. The plaque
  // is not: it falls back to the id rather than vanishing off the wall.
  const orphaned = progress.earnedMilestones({ halls: [] })
  assert.ok(
    orphaned.some((r) => r.milestone.id === 'hall-complete:p1'),
    'an orphaned hall plaque must survive',
  )
})

test('a hall plaque earned by a save is still awarded when the halls arrive late', () => {
  // The session page saves progress the instant the learner finishes, before
  // the catalog has necessarily loaded, and awards the hall-shaped plaques
  // afterwards. The plaque must not be lost by being judged too early.
  reset()
  const halls = [{ packId: 'p1', title: 'Hall One', sessionIds: ['s1'] }]

  const immediate = progress.saveSessionResult(result() as never, ['c1'])
  assert.ok(immediate.some((m) => m.id === 'first-exhibit'), 'the non-hall plaques land at once')
  assert.ok(
    !immediate.some((m) => m.id === 'hall-complete:p1'),
    'the hall is not judged without hall knowledge',
  )

  const late = progress.awardMilestones({ halls })
  assert.ok(
    late.some((m) => m.id === 'hall-complete:p1'),
    'and is awarded as soon as the halls are known',
  )
  assert.deepEqual(progress.awardMilestones({ halls }), [], 'once, not every time it is asked')
  assert.ok(
    progress.earnedMilestones({ halls }).some((r) => r.milestone.id === 'hall-complete:p1'),
    'and it is on the wall',
  )
})

test('a hand-edited ledger date is dropped rather than rendered', () => {
  reset()
  const storage = globalThis.localStorage as unknown as Storage
  storage.setItem('folio-progress-v2', JSON.stringify({
    version: 2, sessions: {}, concepts: {}, attempts: [], daily: {},
    milestones: {
      'first-exhibit': '2026-10-01T00:00:00.000Z',
      'first-flawless': '<script>alert(1)',
      'streak-3': 42,
    },
  }))
  const wall = progress.earnedMilestones({ halls: [] })
  assert.deepEqual(
    wall.map((r) => r.milestone.id),
    ['first-exhibit'],
    'only the plaque with a real timestamp is shown',
  )
})

test('a review can record progress without spending the plaque', () => {
  // The daily round shows its plaques once at the end, so it must not AWARD
  // them per concept: awarding records, and a recorded plaque is never
  // offered again — a learner who closed the tab mid-round would have spent
  // the moment without seeing it.
  reset()
  const none = progress.recordConceptReview('p1', 'c1', 1, null)
  assert.deepEqual(none, [], 'nothing is awarded when the caller opts out')
  assert.ok(progress.getConceptState('p1', 'c1'), 'but the review itself is recorded')
  assert.deepEqual(progress.earnedMilestones({ halls: [] }), [], 'and the wall is still bare')

  // ...and it is still there to be earned when the summary asks for it.
  assert.ok(
    progress.awardMilestones({ halls: [] }).some((m) => m.id === 'visits-10') === false,
    'one review is not ten',
  )
  for (let i = 0; i < 12; i++) progress.recordConceptReview('p1', `c${i}`, 1, null)
  assert.ok(
    progress.awardMilestones({ halls: [] }).some((m) => m.id === 'visits-10'),
    'the plaque the round earned is awarded when the round ends',
  )
})

test('a backup with a malformed plaque record is refused', () => {
  reset()
  progress.saveSessionResult(result() as never, [])
  for (const bad of ['"abc"', '["x"]', '42']) {
    const res = progress.importProgress(
      `{"version":2,"sessions":{},"concepts":{},"attempts":[],"daily":{},"milestones":${bad}}`,
    )
    assert.equal(res.ok, false, `milestones: ${bad} must be refused`)
    assert.match(res.error ?? '', /plaque/, 'and say what is wrong')
  }
  assert.equal(progress.getSessionResult('p1', 's1')?.score, 4, 'existing progress survived')
})

test('importing rubbish is refused and leaves the store intact', () => {
  reset()
  progress.saveSessionResult(result() as never, [])
  for (const bad of ['not json at all', '{"version":"nope"}', '[]', 'null']) {
    const res = progress.importProgress(bad)
    assert.equal(res.ok, false, `"${bad}" must be refused`)
    assert.ok(res.error, 'a refusal must say why')
  }
  assert.equal(progress.getSessionResult('p1', 's1')?.score, 4, 'existing progress survived')
})

test('a corrupted localStorage blob degrades to empty, not a crash', () => {
  reset()
  store().setItem('folio-progress-v2', '{ this is not json')
  const s = progress.loadProgress()
  assert.equal(s.version, 2, 'a corrupt store must not take the app down')
})

test('a v1 store migrates without losing sessions', () => {
  reset()
  store().setItem(
    'folio-progress-v1',
    JSON.stringify({
      version: 1,
      lastPackId: 'p1',
      sessions: { 'p1::s1': result({ completedAt: '2026-02-02T10:00:00.000Z' }) },
    }),
  )
  const s = progress.loadProgress()
  assert.equal(s.version, 2, 'migrated to v2')
  assert.equal(s.sessions['p1::s1']?.score, 4, 'the v1 session survived migration')
  assert.equal(s.attempts.length, 1, 'history was seeded from completedAt')
  assert.equal(s.daily[dayOf('2026-02-02T10:00:00.000Z')], 1, 'the daily count was seeded on the right day')
})

/* ---------------------------------------------------------------- router --- */

test('parseHash maps every route shape', () => {
  const cases: [string, Record<string, string>][] = [
    // Today is the front door (specs/016); the floor has its own address.
    ['', { name: 'today' }],
    ['#/', { name: 'today' }],
    // Older than floors, and bookmarked: both stay (specs/048).
    ['#/floor', { name: 'map' }],
    ['#/halls', { name: 'halls' }],
    ['#/floor/agents', { name: 'map', floorId: 'agents' }],
    ['#/halls/agents', { name: 'halls', floorId: 'agents' }],
    ['#/review', { name: 'review' }],
    // The old address of the review, kept: an installed PWA's shortcut and
    // any bookmark still point at it.
    ['#/today', { name: 'review' }],
    ['#/report', { name: 'report' }],
    ['#/pack/p1', { name: 'pack', packId: 'p1' }],
    ['#/pack/p1/concept/c1', { name: 'concept', packId: 'p1', conceptId: 'c1' }],
    ['#/pack/p1/session/s1', { name: 'session', packId: 'p1', sessionId: 's1' }],
    ['#/nonsense', { name: 'notfound' }],
  ]
  for (const [hash, expected] of cases) {
    location.hash = hash
    assert.deepEqual(router.parseHash(), expected, `for hash "${hash}"`)
  }
})

test('href and parseHash are inverses', () => {
  const routes = [
    { name: 'halls' },
    { name: 'today' },
    { name: 'review' },
    { name: 'map' },
    { name: 'halls', floorId: 'agents' },
    { name: 'map', floorId: 'agents' },
    { name: 'report' },
    { name: 'pack', packId: 'p1' },
    { name: 'concept', packId: 'p1', conceptId: 'c1' },
    { name: 'session', packId: 'p1', sessionId: 's1' },
  ]
  for (const route of routes) {
    location.hash = router.href(route as never)
    assert.deepEqual(router.parseHash(), route, `round-trip for ${route.name}`)
  }
})

test('navigate changes the route, and onRoute is told', () => {
  location.hash = '#/'
  const seen: string[] = []
  const stop = router.onRoute((r) => seen.push(r.name))
  assert.deepEqual(seen, ['today'], 'the handler fires immediately with the current route')

  router.navigate({ name: 'pack', packId: 'p1' } as never)
  assert.deepEqual(seen, ['today', 'pack'], 'and again on navigation')

  stop()
  router.navigate({ name: 'report' } as never)
  assert.deepEqual(seen, ['today', 'pack'], 'unsubscribing actually stops the handler')
})

/* ------------------------------------------------------------------- dom --- */

test('el builds elements with classes, attributes and children', () => {
  const node = el('div', { class: 'card', 'data-id': '7' }, ['hello'])
  assert.equal(node.className, 'card')
  assert.equal(node.getAttribute('data-id'), '7')
  assert.equal(node.textContent, 'hello')
})

test('el nests element children', () => {
  const child = el('span', {}, ['inner'])
  const parent = el('div', {}, [child])
  assert.equal(parent.textContent, 'inner')
})

test('clear empties a node', () => {
  const node = el('div', {}, ['a', el('b', {}, ['c'])])
  clear(node as never)
  assert.equal(node.textContent, '')
})

test('prettyId turns kebab-case into a title', () => {
  assert.equal(prettyId('relations-functions'), 'Relations Functions')
  assert.equal(prettyId('single'), 'Single')
})

test('importing a structurally wrong backup is refused with a specific reason', () => {
  // Each branch names what is missing. A single generic "invalid backup" would
  // leave someone holding a file they cannot fix.
  reset()
  const base = { version: 2, sessions: {}, concepts: {}, attempts: [], daily: {} }
  const cases: [string, Record<string, unknown>, RegExp][] = [
    ['no sessions', { ...base, sessions: undefined }, /session/i],
    ['sessions is an array', { ...base, sessions: [] }, /session/i],
    ['no concepts', { ...base, concepts: undefined }, /concept/i],
    ['concepts is an array', { ...base, concepts: [] }, /concept/i],
    ['no attempts', { ...base, attempts: undefined }, /attempt/i],
    ['attempts is an object', { ...base, attempts: {} }, /attempt/i],
    ['no daily log', { ...base, daily: undefined }, /daily/i],
    ['wrong version', { ...base, version: 7 }, /version/i],
  ]
  for (const [name, payload, expected] of cases) {
    const res = progress.importProgress(JSON.stringify(payload))
    assert.equal(res.ok, false, `${name} must be refused`)
    assert.match(res.error ?? '', expected, `${name} should say which part is wrong`)
  }
})

test('a structurally valid backup is accepted', () => {
  reset()
  const ok = progress.importProgress(
    JSON.stringify({ version: 2, sessions: {}, concepts: {}, attempts: [], daily: {} }),
  )
  assert.equal(ok.ok, true, `a well-formed empty backup should import: ${ok.error ?? ''}`)
})

test('a page opened by a link or the palette is told from one returned to', () => {
  const doc = globalThis.document as unknown as Document
  const real = doc.addEventListener
  let onClick: ((e: unknown) => void) | undefined
  doc.addEventListener = ((type: string, f: (e: unknown) => void) => { if (type === 'click') onClick = f }) as never
  location.hash = '#/'
  const stop = router.onRoute(() => {})
  doc.addEventListener = real
  router.takeOpened()

  router.navigate({ name: 'report' } as never)
  assert.equal(router.takeOpened(), true, 'the palette')
  assert.equal(router.takeOpened(), false, 'told once: the next change may be Back')
  router.navigate({ name: 'report' } as never)
  assert.equal(router.takeOpened(), false, 'already there, so nothing opens')

  const click = (href: string, over: object = {}, attrs: Record<string, string> = {}): boolean => {
    const link = { getAttribute: (a: string) => ({ href, ...attrs })[a] ?? null }
    onClick!({ button: 0, target: { closest: () => (href.startsWith('#/') ? link : null) }, ...over })
    return router.takeOpened()
  }
  assert.equal(click('#/halls'), true)
  assert.equal(click('#/report'), false, 'a link to the page it is on')
  assert.equal(click('#/halls', { ctrlKey: true }), false, 'opens another tab')
  assert.equal(click('#/halls', { button: 1 }), false)
  assert.equal(click('#/halls', {}, { target: '_blank' }), false)
  assert.equal(click('https://example.com'), false)
  stop()
})
