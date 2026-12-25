// Every page renders, against the real content, with fetch served from disk.
//
// Pages were the largest untested surface in the app (~1,500 lines across
// seven modules) and the one the user actually looks at. Nothing checked that
// a page assembles: a throw inside renderFloors would have left a blank museum
// with lint, tsc and the unit suite all green.
//
// `fetch` is backed by public/ on disk, so these are the real 13 packs, the
// real catalog and the real concept markdown — not fixtures that drift from
// what ships.

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { installDomStub } from './support/dom-stub.ts'
import { installModuleHooks } from './support/module-hooks.mjs'

installModuleHooks()
const { document } = installDomStub()

const PUBLIC = new URL('../public/', import.meta.url).pathname

/** Serve content out of public/ so pages see exactly what ships. */
globalThis.fetch = (async (input: string | URL) => {
  const url = String(input)
  const path = url.replace(/^https?:\/\/[^/]+/, '').replace(/^\//, '').split('?')[0]
  try {
    const body = readFileSync(join(PUBLIC, path), 'utf8')
    return {
      ok: true,
      status: 200,
      json: async () => JSON.parse(body),
      text: async () => body,
    } as Response
  } catch {
    return { ok: false, status: 404, json: async () => ({}), text: async () => '' } as Response
  }
}) as typeof fetch

const pages = {
  floors: await import('../src/pages/floors.ts'),
  tiles: await import('../src/pages/tiles.ts'),
  pack: await import('../src/pages/pack.ts'),
  concept: await import('../src/pages/concept.ts'),
  session: await import('../src/pages/session.ts'),
  report: await import('../src/pages/report.ts'),
  review: await import('../src/pages/review.ts'),
}
const content = await import('../src/content.ts')
const search = await import('../src/search.ts')
const flashcards = await import('../src/flashcards.ts')

const root = () => document.createElement('div') as unknown as HTMLElement
const rendered = (node: { textContent: string; childNodes: unknown[] }, label: string): void => {
  assert.ok(node.childNodes.length > 0, `${label} produced no DOM`)
  assert.ok(node.textContent.trim().length > 0, `${label} produced no text`)
}

/* ---------------------------------------------------------------- content --- */

test('contentUrl joins parts without doubling slashes', () => {
  assert.equal(content.contentUrl('content', 'catalog.json'), '/content/catalog.json')
  assert.equal(content.contentUrl('/content/', '/packs/'), '/content/packs/')
})

test('the catalog and a pack load from disk', async () => {
  const catalog = await content.loadCatalog()
  assert.ok(Array.isArray(catalog.packs) && catalog.packs.length >= 13, 'catalog has the packs')
  const meta = await content.loadPackMeta(catalog.packs[0].path)
  assert.ok(meta.title, 'pack meta has a title')
  assert.ok(Array.isArray(meta.sessions) && meta.sessions.length > 0)
})

test('a missing file rejects rather than resolving empty', async () => {
  await assert.rejects(() => content.loadPackMeta('packs/does-not-exist'))
})

test('a failed load is not cached, so a retry can succeed', async () => {
  // The cache exists to dedupe; caching a failure would make one flaky
  // network blip permanent for the session.
  await assert.rejects(() => content.loadConcept('packs/nope', 'nope'))
  await assert.rejects(() => content.loadConcept('packs/nope', 'nope'))
})

/* ------------------------------------------------------------------ pages --- */

test('the floor renders the museum', async () => {
  const el = root()
  await pages.floors.renderFloors(el, { name: 'map' })
  rendered(el as never, 'floor')
})

test('a floor renders its halls', async () => {
  const el = root()
  await pages.floors.renderFloors(el, { name: 'halls' })
  rendered(el as never, 'halls')
  const catalog = await content.loadCatalog()
  const meta = await content.loadPackMeta(catalog.packs[0].path)
  assert.ok((el as never as { textContent: string }).textContent.includes(meta.title), 'a pack title appears')
})

test('a pack page lists its sessions', async () => {
  const el = root()
  await pages.pack.renderPack(el, 'math-xii-2026')
  rendered(el as never, 'pack')
  const text = (el as never as { textContent: string }).textContent
  assert.ok(text.includes('Class XII'), 'the pack title appears')
})

test('a concept page renders its markdown', async () => {
  const el = root()
  await pages.concept.renderConcept(el, 'math-xii-2026', 'matrices')
  rendered(el as never, 'concept')
  const text = (el as never as { textContent: string }).textContent
  assert.ok(text.includes('operator'), 'concept prose is on the page')
})

test('a concept page links to its neighbours in the hall, and not past either end (specs/016)', async () => {
  const meta = await content.loadPackMeta((await content.loadCatalog()).packs.find((p) => p.id === 'math-xii-2026')!.path)
  const pagerOf = async (cid: string) => {
    const el = root()
    await pages.concept.renderConcept(el, 'math-xii-2026', cid)
    const pager = (el as never as { querySelector(s: string): { querySelector(s: string): { getAttribute(k: string): string | null } | null } | null }).querySelector('.concept-pager')
    assert.ok(pager, `${cid}: the page has a pager`)
    return {
      prev: pager.querySelector('a[rel="prev"]')?.getAttribute('href') ?? null,
      next: pager.querySelector('a[rel="next"]')?.getAttribute('href') ?? null,
    }
  }
  const [first, second] = meta.concepts
  const last = meta.concepts[meta.concepts.length - 1]
  const atFirst = await pagerOf(first)
  assert.equal(atFirst.prev, null, 'nothing before the first concept')
  assert.equal(atFirst.next, `#/pack/math-xii-2026/concept/${second}`)
  const atSecond = await pagerOf(second)
  assert.equal(atSecond.prev, `#/pack/math-xii-2026/concept/${first}`)
  const atLast = await pagerOf(last)
  assert.equal(atLast.next, null, 'nothing after the last concept')
})

test('a hall with one concept has no pager at all, not an empty landmark', async () => {
  const meta = await content.loadPackMeta((await content.loadCatalog()).packs.find((p) => p.id === 'equity-wi-2026-07')!.path)
  assert.equal(meta.concepts.length, 1, 'precondition: this hall has exactly one concept')
  const el = root()
  await pages.concept.renderConcept(el, 'equity-wi-2026-07', meta.concepts[0])
  assert.equal((el as never as { querySelector(s: string): unknown }).querySelector('.concept-pager'), null)
})

test('a session page mounts its session', async () => {
  const el = root()
  await pages.session.renderSession(el, 'math-xii-2026', 'triad-classify')
  rendered(el as never, 'session')
})

test('the report and review pages render', async () => {
  const r = root()
  await pages.report.renderReport(r)
  rendered(r as never, 'report')
  const v = root()
  await pages.review.renderReview(v)
  rendered(v as never, 'review')
})

const HALL_PACK = 'equity-wi-2026-07'

/**
 * The smallest hall in the museum with six of its seven exhibits already
 * behind us, so finishing the seventh WOULD complete it — the finish that
 * earns plaques in both waves.
 */
function sixOfSeven(storage: Storage): void {
  // Everything but the detective, which is the one of the seven this driver
  // can actually finish by clicking — blueprint needs wires dragged.
  const DONE = [
    'anatomy-explainer', 'lifecycle-sequence', 'moat-or-hype-classify',
    'compounding-estimate', 'runway-lab', 'compounder-blueprint',
  ]
  const sessions: Record<string, unknown> = {}
  for (const id of DONE) {
    sessions[`${HALL_PACK}::${id}`] = {
      packId: HALL_PACK, sessionId: id, kind: 'quiz', score: 1, maxScore: 1,
      completedAt: '2026-09-01T00:00:00.000Z',
    }
  }
  storage.setItem('folio-progress-v2', JSON.stringify({
    version: 2, sessions, concepts: {}, attempts: [], daily: {},
  }))
}

/** Render the seventh exhibit into `el`, play it to the end, and let the halls land. */
async function finishTheSeventh(el: HTMLElement) {
  await pages.session.renderSession(el, HALL_PACK, 'spot-the-compounder')
  type Btn = { click: () => void; getAttribute: (a: string) => string | null }
  const node = el as unknown as { textContent: string; querySelectorAll: (s: string) => Btn[] }
  // Priority, not document order. A single comma-selector picks the
  // "Make your diagnosis" button — which sits before the choice tiles and is
  // never disabled — so the loop clicked it forever and the case never closed.
  const pick = (sel: string): Btn | undefined =>
    node.querySelectorAll(sel).find((b) => !b.getAttribute('disabled'))
  for (let i = 0; i < 80; i++) {
    const live = pick('.choice-tile') ?? pick('.choice-btn') ?? pick('.clue-card') ?? pick('.primary')
    if (!live) break
    live.click()
  }
  // Wait on the EVENT, not on a duration. content.ts memoises every fetch, so
  // awaiting loadHalls() awaits the very promise the page is waiting on; a
  // macrotask later, its .then has run.
  const { loadHalls } = await import('../src/content.ts')
  const halls = await loadHalls()
  await new Promise((r) => setTimeout(r, 20))
  return halls
}

test('plaques earned on the spot are shown; hall plaques wait, and are not spent', async () => {
  // Two halves with different timing. What saveSessionResult already recorded
  // is shown SYNCHRONOUSLY — deferring it behind a network round-trip risked
  // spending a plaque the learner never saw, since detect() never offers a
  // recorded one again. The hall-shaped plaques need the whole catalog, so
  // they are awarded afterwards and only if the learner is still here.
  //
  // That is what makes the guard observable: with it, nothing is granted into
  // the detached page; without it, the hall plaque is spent on an empty room.
  const storage = globalThis.localStorage as unknown as Storage
  storage.clear()
  const progress = await import('../src/progress.ts')
  sixOfSeven(storage)

  // root() is detached from the document, which is the "has left" condition.
  const halls = await finishTheSeventh(root())

  const hall = halls.find((h) => h.packId === HALL_PACK)!
  assert.equal(hall.sessionIds.length, 7, 'fixture: the smallest hall still has seven exhibits')
  assert.ok(
    progress.awardMilestones({ halls }).some((m) => m.id === `hall-complete:${HALL_PACK}`),
    'the hall plaque was NOT spent on a page the learner had left',
  )
  storage.clear()
})

test('one finish hangs ONE card, even when its plaques arrive in two waves (task 13c)', async () => {
  // The same finish with the learner still on the page. The plaques known at
  // save time go up at once; the hall plaque follows when the catalog lands.
  // It used to hang a second card under the first, with a second fanfare.
  const storage = globalThis.localStorage as unknown as Storage
  storage.clear()
  sixOfSeven(storage)
  ;(globalThis as unknown as { __resetVibrate: () => void }).__resetVibrate()
  const el = root()
  ;(document.body as unknown as { append: (n: unknown) => void }).append(el)
  try {
    await finishTheSeventh(el)
    type N = { textContent: string; querySelector: (s: string) => N | null }
    const node = el as unknown as { querySelectorAll: (s: string) => N[] }
    const cards = node.querySelectorAll('.acquisitions')
    assert.equal(cards.length, 1, 'both waves share one card')
    // One class at a time: the stub refuses descendant selectors outright.
    const titles = node.querySelectorAll('.acquisition').map((p) => p.querySelector('h3')?.textContent ?? '')
    assert.ok(titles.length >= 2, `a first-wave plaque and the hall plaque (got ${titles.join(' | ')})`)
    assert.ok(titles.some((t) => /complete/i.test(t)), `the hall plaque joined the card (got ${titles.join(' | ')})`)
    const eyebrow = cards[0].querySelector('.eyebrow')?.textContent
    assert.equal(eyebrow, `The curator adds ${titles.length} plaques`, 'the count covers both waves')

    // And one fanfare. The plaque cue is queued behind the finishing chord,
    // so wait for the first to land, then for longer than a second one would
    // take to follow it. Under load a late timer can only HIDE a second
    // fanfare, never invent one, so this cannot go red on a slow box.
    const vib = (globalThis as unknown as { __vibrateLog: (number | number[])[] }).__vibrateLog
    const shimmers = () => vib.filter((v) => Array.isArray(v) && v.length === 7).length
    const deadline = Date.now() + 8000
    while (shimmers() < 1 && Date.now() < deadline) await new Promise((r) => setTimeout(r, 20))
    assert.equal(shimmers(), 1, 'the first wave sounds its shimmer')
    await new Promise((r) => setTimeout(r, 1500))
    assert.equal(shimmers(), 1, 'the second wave joins silently rather than sounding again')
  } finally {
    ;(el as unknown as { remove: () => void }).remove()
    storage.clear()
  }
})

test('the Acquisitions shelf shows the plaques that were actually earned', async () => {
  const storage = globalThis.localStorage as unknown as Storage
  storage.clear()

  // A store with history but nothing yet earned — reachable by reviewing
  // flashcards without finishing a session. The shelf explains itself rather
  // than rendering a bare heading. (With NO history at all the report returns
  // early on its own "nothing to tally" branch, before any section.)
  storage.setItem(
    'folio-progress-v2',
    JSON.stringify({
      version: 2,
      sessions: {},
      concepts: {},
      attempts: [{ id: 'a', packId: 'math-xii-2026', conceptIds: [], source: 'flashcard', ref: 'x', normalized: 1, grade: 5, at: new Date().toISOString() }],
      daily: {},
    }),
  )
  const empty = root()
  await pages.report.renderReport(empty)
  const emptyText = (empty as unknown as { textContent: string }).textContent
  assert.match(emptyText, /Acquisitions/, 'the shelf is present once there is history')
  assert.match(emptyText, /Nothing on the wall yet/, 'and says so when it is empty')

  // Earn one for real, through the same path the app uses.
  const progress = await import('../src/progress.ts')
  progress.saveSessionResult(
    {
      packId: 'math-xii-2026',
      sessionId: 'triad-classify',
      kind: 'classify',
      score: 3,
      maxScore: 3,
      completedAt: new Date().toISOString(),
    } as never,
    ['matrices'],
    { halls: [{ packId: 'math-xii-2026', title: 'Class XII Mathematics', sessionIds: ['triad-classify'] }] },
  )

  const filled = root()
  await pages.report.renderReport(filled)
  const node = filled as unknown as {
    textContent: string
    querySelectorAll: (s: string) => unknown[]
  }
  assert.ok(node.querySelectorAll('.acquisition').length > 0, 'a plaque should be on the wall')
  assert.match(node.textContent, /First exhibit/, 'with its inscription')
  assert.ok(
    !/Nothing on the wall yet/.test(node.textContent),
    'and the empty-state copy is gone',
  )
  storage.clear()
})

test('an unknown pack rejects with a message a human can act on', async () => {
  // The contract is deliberate: pages throw, and main.ts catches to render the
  // "Something broke" panel with err.message. So the message IS user-facing —
  // it has to name what was not found.
  await assert.rejects(
    () => pages.pack.renderPack(root(), 'no-such-pack'),
    (err: Error) => {
      assert.match(err.message, /no-such-pack/, 'the message must name the missing pack')
      return true
    },
  )
})

test('an unknown concept rejects, naming the concept', async () => {
  await assert.rejects(
    () => pages.concept.renderConcept(root(), 'math-xii-2026', 'no-such-concept'),
    (err: Error) => {
      assert.match(err.message, /no-such-concept/, 'the message must name the missing concept')
      return true
    },
  )
})

test('museum numbering is stable and formatted', () => {
  const a = pages.tiles.museumNum(0)
  const b = pages.tiles.museumNum(12)
  assert.ok(a.length > 0 && b.length > 0)
  assert.equal(pages.tiles.museumNum(0), a, 'same input, same label')
})

/* ----------------------------------------------------------------- search --- */

test('the search index covers packs, concepts and sessions', async () => {
  const index = await search.buildIndex()
  assert.ok(index.length > 100, `expected a full index, got ${index.length}`)
  const types = new Set(index.map((d) => d.type))
  for (const type of ['pack', 'concept', 'session']) {
    assert.ok(types.has(type as never), `index should contain ${type} docs`)
  }
})

test('search finds a known concept and ranks the exact title first', async () => {
  const index = await search.buildIndex()
  const hits = search.query(index, 'determinants')
  assert.ok(hits.length > 0, 'determinants should be findable')
  assert.match(hits[0].title.toLowerCase(), /determinant/)
})

test('search returns nothing for gibberish', async () => {
  const index = await search.buildIndex()
  assert.equal(search.query(index, 'zzzzqqqxx').length, 0)
})

test('an empty query browses rather than emptying the palette', async () => {
  // Deliberate: opening the palette with no input shows a bounded starting
  // list instead of a blank panel.
  const index = await search.buildIndex()
  const hits = search.query(index, '')
  assert.ok(hits.length > 0, 'an empty query should offer somewhere to start')
  assert.ok(hits.length <= 20, `the browse list must stay bounded, got ${hits.length}`)
})

/* ------------------------------------------------------------- flashcards --- */

test('flashcards are derived from concept notes', () => {
  const md = readFileSync(
    join(PUBLIC, 'content/packs/math-xii-2026/concepts/determinants.md'),
    'utf8',
  )
  const cards = flashcards.cardsFromNotes(md, 'math-xii-2026', 'determinants')
  assert.ok(cards.length > 0, 'a concept page should yield cards')
  for (const card of cards) {
    assert.ok(card.front.length > 0 && card.back.length > 0, 'cards need both sides')
  }
})

test('flashcards are derived from a quiz', () => {
  const quiz = JSON.parse(
    readFileSync(
      join(PUBLIC, 'content/packs/math-xii-2026/sessions/20-math-xii-quiz.json'),
      'utf8',
    ),
  )
  const cards = quiz.conceptIds.flatMap((id: string) => flashcards.cardsFromQuiz(quiz, 'math-xii-2026', id, () => true))
  assert.equal(new Set(cards.map((c: { id: string }) => c.id)).size, quiz.questions.length, 'every question is a card once all is learned')
})

test('an empty report draws its outline from real values, and invents nothing (specs/016)', async () => {
  ;(globalThis as unknown as { localStorage: Storage }).localStorage.clear()
  const el = root()
  await pages.report.renderReport(el)
  const node = el as never as { textContent: string; querySelector(s: string): { querySelectorAll(s: string): { textContent: string }[] } | null; querySelectorAll(s: string): { textContent: string; getAttribute(k: string): string | null }[] }
  const curve = node.querySelector('.report-curve')
  assert.ok(curve, 'the forgetting curve is drawn, empty')
  const notes = curve.querySelectorAll('.report-bar-note').map((n) => n.textContent)
  assert.equal(notes.length, 6, 'one row per gap')
  assert.ok(notes.every((n) => n === 'no data yet'), `no figure invented: ${notes}`)
  const catalog = await content.loadCatalog()
  const hallBars = node.querySelectorAll('.report-hall') as unknown as { querySelector(s: string): { textContent: string } | null }[]
  assert.equal(hallBars.length, catalog.packs.length, 'every hall has its bar')
  const hallNotes = hallBars.map((b) => b.querySelector('.report-bar-note')!.textContent)
  assert.ok(hallNotes.every((n) => /^0\/\d+ sessions · 0\/\d+ concepts solid$/.test(n)), `each at zero, from the ledger: ${hallNotes.join(' | ')}`)
})

test('each hall bar wears its colour and says sessions played and concepts solid', async () => {
  const storage = (globalThis as unknown as { localStorage: Storage }).localStorage
  storage.clear()
  const t = new Date().toISOString()
  storage.setItem('folio-progress-v2', JSON.stringify({
    version: 2, daily: {},
    attempts: [{ id: 'a1', packId: 'math-xii-2026', sessionId: 'relations-explainer', conceptIds: ['matrices'], normalized: 1, at: t }],
    sessions: { 'math-xii-2026::relations-explainer': { packId: 'math-xii-2026', sessionId: 'relations-explainer', score: 1, maxScore: 1, completedAt: t } },
    concepts: {
      'math-xii-2026::matrices': { packId: 'math-xii-2026', conceptId: 'matrices', ease: 2.5, intervalDays: 6, reps: 3, lapses: 0, due: '2099-01-01', lastReviewedAt: t, mastery: 0.95, reviewCount: 3 },
      // Seen but shaky: counted as visited, not as solid.
      'math-xii-2026::determinants': { packId: 'math-xii-2026', conceptId: 'determinants', ease: 2.1, intervalDays: 1, reps: 1, lapses: 1, due: '2099-01-01', lastReviewedAt: t, mastery: 0.3, reviewCount: 1 },
    },
  }))
  const el = root()
  await pages.report.renderReport(el)
  const bar = (el as never as { querySelectorAll(s: string): { textContent: string; getAttribute(k: string): string | null }[] })
    .querySelectorAll('.report-hall').find((b) => b.textContent.includes('Class XII Maths — the Engineering Lens'))!
  assert.match(bar.getAttribute('class') ?? '', /\bhall-math\b/)
  assert.equal((bar as unknown as { querySelector(s: string): { textContent: string } }).querySelector('.report-bar-note').textContent, '1/20 sessions · 1/5 concepts solid')
  storage.clear()
})

test('a walkthrough clicked to its end is done, and is no flawless run', async () => {
  const storage = globalThis.localStorage as unknown as Storage
  storage.clear()
  const progress = await import('../src/progress.ts')
  const id = 'relations-explainer'
  const el = root()
  await pages.session.renderSession(el, 'math-xii-2026', id)
  const node = el as unknown as { textContent: string; querySelector: (s: string) => { click: () => void } | null }
  for (let i = 0; i < 30 && !progress.getSessionResult('math-xii-2026', id); i++) node.querySelector('.primary')!.click()

  const saved = progress.getSessionResult('math-xii-2026', id)
  assert.ok(saved, 'finishing it is recorded')
  assert.deepEqual([saved.score, saved.maxScore], [0, 0])
  const plaques = progress.loadProgress().milestones ?? {}
  assert.ok('first-exhibit' in plaques, 'it is still a first exhibit')
  assert.ok(!('first-flawless' in plaques), 'nothing was answered, so nothing was flawless')
  assert.match(node.textContent, /Walkthrough finished/)
  assert.doesNotMatch(node.textContent, /Exhibit mastered/)

  const hall = root()
  await pages.pack.renderPack(hall, 'math-xii-2026')
  const stops = (hall as unknown as { querySelectorAll: (s: string) => { textContent: string; getAttribute: (a: string) => string | null }[] })
    .querySelectorAll('.route-stop')
  const stop = stops.find((s) => s.getAttribute('href')!.endsWith(`/${id}`))!
  assert.match(stop.getAttribute('class')!, /\bdone\b/)
  assert.match(stop.textContent, / · done/)
  assert.doesNotMatch(stop.textContent, /0\/0/)
  storage.clear()
})

test('a plaque earned while the learner is already leaving is left for the next save, where it is seen', async () => {
  const storage = globalThis.localStorage as unknown as Storage
  storage.clear()
  const progress = await import('../src/progress.ts')
  type N = { click: () => void; querySelector: (s: string) => N | null }
  const finish = async (id: string, leaving: boolean): Promise<N> => {
    const el = root() as unknown as N
    document.body.append(el as never) // the page is still to be seen for a moment
    const page = new AbortController()
    await pages.session.renderSession(el as never, 'math-xii-2026', id, false, page.signal)
    if (leaving) page.abort()
    for (let i = 0; i < 30 && !progress.getSessionResult('math-xii-2026', id); i++) el.querySelector('.primary')!.click()
    await new Promise((r) => setTimeout(r, 60))
    return el
  }
  const left = await finish('relations-explainer', true)
  assert.ok(progress.getSessionResult('math-xii-2026', 'relations-explainer'), 'the session counts')
  assert.deepEqual(progress.loadProgress().milestones ?? {}, {}, 'but no plaque is spent unseen')
  assert.equal(left.querySelector('.acquisition'), null)
  const stayed = await finish('matrices-explainer', false)
  assert.ok('first-exhibit' in (progress.loadProgress().milestones ?? {}))
  assert.ok(stayed.querySelector('.acquisition'), 'and here it is shown')
  storage.clear()
})

test('a finished walkthrough links to the full note, one link for each concept', async () => {
  const storage = globalThis.localStorage as unknown as Storage
  type N = { textContent: string; click: () => void; getAttribute: (a: string) => string | null; querySelector: (s: string) => N | null; querySelectorAll: (s: string) => N[] }
  const finish = async (hall: string, id: string): Promise<N> => {
    storage.clear()
    const el = root() as unknown as N
    await pages.session.renderSession(el as never, hall, id)
    for (let i = 0; i < 30 && !el.querySelector('.saved-note'); i++) el.querySelectorAll('.primary').at(-1)!.click()
    await new Promise((r) => setTimeout(r, 40))
    return el
  }
  const notes = (el: N) => el.querySelector('.result-card')!.querySelector('.full-notes')!.querySelectorAll('a').map((a) => [a.textContent, a.getAttribute('href')])

  const one = await finish('math-xii-2026', 'relations-explainer')
  assert.deepEqual(notes(one), [
    ['Read the full note: Relations & functions — the structure that makes a system reversible', '#/pack/math-xii-2026/concept/relations-functions'],
  ])
  assert.deepEqual(one.querySelector('.saved-ways')!.querySelectorAll('.primary').length, 1, 'Next stays the main action')
  assert.equal(one.querySelector('.full-notes')!.querySelectorAll('.primary').length, 0)
  assert.doesNotMatch(one.textContent, /Now practise it/)

  const two = await finish('finance-mfi-2026-09', 'weighting-explainer')
  assert.deepEqual(notes(two).map(([, to]) => to), [
    '#/pack/finance-mfi-2026-09/concept/portfolio-checkups',
    '#/pack/finance-mfi-2026-09/concept/market-cycles-2026',
  ])
  assert.equal(new Set(notes(two).map(([text]) => text)).size, 2, 'each names its own note')

  // Any other kind is an exercise, not a telling: its result is left alone.
  const quiz = root() as unknown as N
  await pages.session.renderSession(quiz as never, 'math-xii-2026', 'math-xii-quiz')
  for (let i = 0; i < 60 && !quiz.querySelector('.saved-note'); i++) (quiz.querySelectorAll('.primary').at(-1) ?? quiz.querySelectorAll('.choice-btn')[0]).click()
  assert.ok(quiz.querySelector('.saved-note'))
  assert.equal(quiz.querySelector('.full-notes'), null)
  storage.clear()
})
