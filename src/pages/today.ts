// The front door (specs/016): what is due and on which floors (specs/048), where the
// learner stopped, and the days of this week they came. One button starts the
// review. Every number is read from the progress store — there is no "minutes
// left", because nothing records how long a card takes.
//
// Days are the learner's own calendar days, as everywhere (srs.ts, dayOf).

import { loadCatalog, loadPackMeta, sessionIdOf } from '../content'
import { arrivalLine, loadingLine } from '../curator'
import { el } from '../dom'
import { byFloor, floorLabel, floorOfHall, floorRoute, floorsOf } from '../floors'
import { hallCategory, hallEmblem, hallTone } from '../halls'
import { lastHall, learnOffer } from '../learn'
import { loadProgress } from '../progress'
import { href } from '../router'
import { mountAurora } from '../shader'
import { addDays, buildToday, dayOf, isDue, isLearned, streakOf, today, type ConceptRef } from '../srs'

const DAY_LABELS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']
const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

export interface WeekDay {
  date: string
  label: string
  name: string
  lit: boolean
  isToday: boolean
}

/** Monday to Sunday of the week holding `todayIso`, lit where the ledger has reviews. */
export function weekStrip(daily: Record<string, number>, todayIso: string): WeekDay[] {
  // getUTCDay: Sunday 0 … Saturday 6. The date is a calendar day already, so it is read as one.
  const dow = new Date(todayIso + 'T00:00:00Z').getUTCDay()
  const monday = addDays(todayIso, -((dow + 6) % 7))
  return DAY_LABELS.map((label, i) => {
    const date = addDays(monday, i)
    return { date, label, name: DAY_NAMES[i], lit: (daily[date] ?? 0) > 0, isToday: date === todayIso }
  })
}

const RING_R = 26
const RING_C = 2 * Math.PI * RING_R

/** A progress ring: `done` of `total`, its meaning in the label. */
function ring(done: number, total: number, label: string): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('class', 'today-ring')
  svg.setAttribute('viewBox', '0 0 64 64')
  svg.setAttribute('role', 'img')
  svg.setAttribute('aria-label', label)
  const filled = total > 0 ? (done / total) * RING_C : 0
  svg.innerHTML =
    `<circle class="ring-track" cx="32" cy="32" r="${RING_R}"/>` +
    // No arc at zero: a zero-length stroke with round caps renders as a dot.
    (done > 0 ? `<circle class="ring-value" cx="32" cy="32" r="${RING_R}" stroke-dasharray="${filled.toFixed(1)} ${RING_C.toFixed(1)}"/>` : '') +
    `<text x="32" y="37" text-anchor="middle">${done}/${total}</text>`
  return svg
}

const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`

export async function renderToday(root: HTMLElement): Promise<void> {
  root.replaceChildren(el('p', { class: 'muted' }, [loadingLine('today')]))
  const catalog = await loadCatalog()
  const metas = await Promise.all(catalog.packs.map((ref) => loadPackMeta(ref.path)))
  const store = loadProgress()
  const t = today()

  const allConcepts: ConceptRef[] = []
  for (const meta of metas) {
    for (const conceptId of meta.concepts) allConcepts.push({ packId: meta.id, conceptId })
  }

  // The review queue is capped (srs.ts MAX_QUEUE), so it is what TODAY'S
  // REVIEW takes, not how much is due. The heading and the split count the ledger.
  const inReview = buildToday(store.concepts, allConcepts).length
  const unlearned = allConcepts.filter((c) => !isLearned(store.concepts[`${c.packId}::${c.conceptId}`])).length
  const known = new Set(allConcepts.map((c) => `${c.packId}::${c.conceptId}`))
  // The hall is read from the KEY the app wrote, not from the state's own
  // packId: imports do not validate states, and one that disagrees must not
  // take the front door down.
  const states = Object.entries(store.concepts)
    .filter(([k]) => known.has(k))
    .map(([k, st]) => ({ ...st, packId: k.slice(0, k.indexOf('::')) }))
  const due = states.filter((st) => isDue(st, t))
  // Same unit as `due`: concepts. daily[] counts sessions and cards (new ones
  // too), so it would put sessions over concepts.
  const reviewedToday = states.filter((st) => dayOf(st.lastReviewedAt) === t).length

  // --- what is due, and from where -------------------------------------------
  const floors = floorsOf(catalog)
  const split = byFloor(floors, due, (st) => st.packId)

  const heading =
    due.length > 0
      ? `${plural(due.length, 'concept')} ${due.length === 1 ? 'is' : 'are'} due`
      : unlearned > 0
        ? 'Nothing is due today'
        : 'You are all caught up'
  // Learning goes on in the last hall worked in, by name, with every other hall
  // one tap away. A finished hall has nothing new, so the choice comes first.
  const { hall, step } = await learnOffer(metas.map((m, i) => ({ path: catalog.packs[i].path, meta: m })))
  const sub =
    due.length > 0
      ? 'A short recall pass keeps them from fading.'
      : step
        ? step.route.name === 'pack' ? 'Pick up where the hall goes on.' : `Up next: ${step.title}`
        : `${hall.title} is finished.`
  // Its own floor first: the halls beside it are the likeliest next ones.
  const anotherHall = floorRoute(floorOfHall(floors, hall.id))
  const quiet = due.length > 0
  const learn = step
    ? el('a', { class: quiet ? 'today-learn' : 'primary today-start', href: href(step.route) }, [`Learn something new in ${hall.title}`])
    : el('a', { class: quiet ? 'today-learn' : 'primary today-start', href: href(anotherHall) }, [unlearned > 0 ? 'Choose another hall' : 'Browse the halls'])
  const other = step
    ? el('a', { class: 'today-other', href: href(anotherHall) }, ['Choose another hall'])
    : el('a', { class: 'today-other', href: href({ name: 'pack', packId: hall.id }) }, [`Revisit ${hall.title}`])
  const start = el('a', { class: 'primary today-start', href: href({ name: 'review' }) }, ['Start the review'])

  // The button comes before the floors: with all of them due their list is
  // longer than a phone's first screen, and the review is what the page is for.
  const floorList = el('ul', { class: 'today-split' }, split.map(({ floor, name, items }) =>
    el('li', {}, [
      // The spaces are for a screen reader: the layout has its own.
      el('a', { href: href(floorRoute(floor)) }, [
        ...(floor ? [el('span', { class: 'floor-no' }, [el('span', { class: 'sr-only' }, ['Floor ']), String(floor.no)]), ' '] : []),
        el('span', { class: 'today-floor' }, [name]),
        ' ',
        el('span', { class: 'due-pill' }, [`${items.length} due`]),
      ]),
    ])))

  const dueCard = el('section', { class: 'today-card today-due', 'aria-labelledby': 'today-due-h' }, [
    el('h2', { class: 'sr-only', id: 'today-due-h' }, ['Due today']),
    el('div', { class: 'today-due-row' }, [
      // "0/0" counts nothing, so the ring appears only when there is something to count.
      ...(reviewedToday + due.length > 0
        ? [ring(reviewedToday, reviewedToday + due.length, `${reviewedToday} of ${reviewedToday + due.length} reviewed today`)]
        : []),
      quiet ? start : el('p', { class: 'muted today-sub' }, [sub]),
    ]),
    ...(inReview < due.length && inReview > 0
      ? [el('p', { class: 'muted small today-cap' }, [`${inReview} of them in today’s review`])]
      : []),
    learn,
    other,
    ...(quiet ? [floorList] : []),
  ])

  // --- where you stopped ----------------------------------------------------
  // The hall last worked in, by the same rule the learning button follows.
  let resumeCard: HTMLElement | null = null
  const meta = lastHall(metas)
  if (meta) {
    const ids = meta.sessions.map(sessionIdOf)
    const done = ids.filter((id) => store.sessions[`${meta.id}::${id}`]).length
    const tone = hallTone(hallCategory(meta))
    const floor = floorOfHall(floors, meta.id)
    resumeCard = el('section', { class: `today-card today-resume hall-${tone}`, 'aria-labelledby': 'today-resume-h' }, [
      el('h2', { class: 'eyebrow', id: 'today-resume-h' }, ['Where you stopped']),
      el('div', { class: 'today-resume-row' }, [
        hallEmblem(tone),
        el('div', {}, [
          el('h3', {}, [meta.title]),
          ...(floor ? [el('p', { class: 'small' }, [el('a', { href: href(floorRoute(floor)) }, [floorLabel(floor)])])] : []),
          el('p', { class: 'muted small' }, [`${done} of ${ids.length} done`]),
        ]),
      ]),
      // `hall` is this same hall: both come from lastHall.
      step
        ? el('a', { class: 'today-next', href: href(step.route) }, [step.route.name === 'pack' ? 'Go on in the hall' : `Next: ${step.title}`])
        : el('a', { class: 'today-next', href: href({ name: 'pack', packId: meta.id }) }, ['Hall finished — revisit it']),
    ])
  }

  // --- this week ------------------------------------------------------------
  const streak = streakOf(store)
  const week = weekStrip(store.daily, t)
  // Three days is the first rung the museum hands out a plaque for, so it is
  // the point at which the number stops being a count and becomes a thing you
  // have (the same rung the halls' streak tile used to light at).
  const weekCard = el('section', { class: `today-card today-week${streak >= 3 ? ' week-alight' : ''}`, 'aria-labelledby': 'today-week-h' }, [
    el('h2', { class: 'eyebrow', id: 'today-week-h' }, [streak > 0 ? `This week · ${plural(streak, 'day')} running` : 'This week']),
    el('ol', { class: 'week-strip' }, week.map((d) =>
      el('li', { class: `week-day${d.lit ? ' lit' : ''}${d.isToday ? ' is-today' : ''}`, title: d.date }, [
        el('span', { 'aria-hidden': 'true' }, [d.label]),
        el('i', { 'aria-hidden': 'true' }),
        // Said in words inside the item: an aria-label on a list item is often
        // not read at all.
        el('span', { class: 'sr-only' }, [`${d.name}${d.isToday ? ', today' : ''}${d.lit ? ', reviewed' : ''}`]),
      ]),
    )),
  ])

  const hero = el('header', { class: 'page-header today-hero cinematic-hero' }, [
    el('p', { class: 'eyebrow today-arrival' }, [arrivalLine(new Date())]),
    el('h1', {}, [heading]),
    // When the card has a split to show, the line belongs up here; otherwise
    // the card carries it, and saying it twice would be noise.
    ...(split.length ? [el('p', { class: 'lead' }, [sub])] : []),
  ])
  // The aurora that used to stand behind the halls' hero now greets the
  // learner at the front door (degrades to the CSS gradient).
  mountAurora(hero, { colors: ['#1f4f49', '#233052', '#3b2412'], intensity: 0.55, speed: 0.8 })

  root.replaceChildren(...[hero, dueCard, resumeCard, weekCard].filter((n): n is HTMLElement => !!n))
}
