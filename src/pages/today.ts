// The front door (specs/016): what is due and from which halls, where the
// learner stopped, and the days of this week they came. One button starts the
// review. Every number is read from the progress store — there is no "minutes
// left", because nothing records how long a card takes.
//
// Days are UTC calendar days, as everywhere in srs.ts and the ledger, so the
// copy says "today" and never claims a local time of day ("tonight") that the
// arithmetic does not know.

import { loadCatalog, loadPackMeta, loadSession, sessionIdOf } from '../content'
import { arrivalLine, loadingLine } from '../curator'
import { el } from '../dom'
import { hallCategory, hallEmblem, hallTone, HALL_TONES, type HallTone } from '../halls'
import { getResume, loadProgress } from '../progress'
import { href } from '../router'
import { mountAurora } from '../shader'
import { addDays, buildToday, computeStreak, today, type ConceptRef } from '../srs'
import type { FolioPackMeta } from '../types'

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
  // getUTCDay: Sunday 0 … Saturday 6. Dates here are UTC yyyy-mm-dd, like srs.today().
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

  const toneOf = new Map<string, { tone: HallTone; category: string }>()
  const pathOf = new Map<string, string>()
  const allConcepts: ConceptRef[] = []
  for (const [i, meta] of metas.entries()) {
    pathOf.set(meta.id, catalog.packs[i].path)
    const category = hallCategory(meta)
    toneOf.set(meta.id, { tone: hallTone(category), category })
    for (const conceptId of meta.concepts) allConcepts.push({ packId: meta.id, conceptId })
  }

  // The review queue is capped (srs.ts MAX_QUEUE) and interleaves new
  // concepts, so it is what TONIGHT'S REVIEW takes — not how much is due. The
  // heading and the split count the ledger; the queue only decides the button.
  const queue = buildToday(store.concepts, allConcepts)
  const inReview = queue.filter((q) => q.status !== 'new').length
  const fresh = queue.length - inReview
  const known = new Set(allConcepts.map((c) => `${c.packId}::${c.conceptId}`))
  // The hall is read from the KEY the app wrote, not from the state's own
  // packId: imports do not validate states, and one that disagrees must not
  // take the front door down.
  const states = Object.entries(store.concepts)
    .filter(([k]) => known.has(k))
    .map(([k, st]) => ({ ...st, packId: k.slice(0, k.indexOf('::')) }))
  const due = states.filter((st) => st.due <= t)
  // Same unit as `due`: concepts. daily[] counts sessions and cards (new ones
  // too), so it would put sessions over concepts.
  const reviewedToday = states.filter((st) => st.lastReviewedAt?.slice(0, 10) === t).length

  // --- what is due, and from where -------------------------------------------
  const byCategory = new Map<string, { tone: HallTone; n: number }>()
  for (const st of due) {
    const h = toneOf.get(st.packId)!
    const row = byCategory.get(h.category) ?? { tone: h.tone, n: 0 }
    row.n += 1
    byCategory.set(h.category, row)
  }
  // A stable order a learner can learn: the tones' own order, then by name.
  const split = [...byCategory.entries()].sort(
    ([a, x], [b, y]) => HALL_TONES.indexOf(x.tone) - HALL_TONES.indexOf(y.tone) || a.localeCompare(b),
  )

  const heading =
    due.length > 0
      ? `${plural(due.length, 'concept')} ${due.length === 1 ? 'is' : 'are'} due`
      : fresh > 0
        ? 'Nothing is due today'
        : 'You are all caught up'
  const sub =
    due.length > 0
      ? 'A short recall pass keeps them from fading.'
      : fresh > 0
        ? `${plural(fresh, 'new concept')} ready to learn.`
        : 'Every lamp is lit and none is due. Wander a hall, or come back tomorrow.'
  const start = queue.length > 0
    ? el('a', { class: 'primary today-start', href: href({ name: 'review' }) }, [due.length > 0 ? 'Start the review' : 'Learn something new'])
    : el('a', { class: 'primary today-start', href: href({ name: 'hub' }) }, ['Browse the halls'])

  const dueCard = el('section', { class: 'today-card today-due', 'aria-labelledby': 'today-due-h' }, [
    el('h2', { class: 'sr-only', id: 'today-due-h' }, ['Due today']),
    el('div', { class: 'today-due-row' }, [
      // "0/0" counts nothing, so the ring appears only when there is something to count.
      ...(reviewedToday + due.length > 0
        ? [ring(reviewedToday, reviewedToday + due.length, `${reviewedToday} of ${reviewedToday + due.length} reviewed today`)]
        : []),
      split.length
        ? el('ul', { class: 'today-split' }, split.map(([category, { tone, n }]) =>
            el('li', { class: `hall-${tone}` }, [`${n} from ${category}`])))
        : el('p', { class: 'muted today-sub' }, [sub]),
    ]),
    ...(inReview < due.length && inReview > 0
      ? [el('p', { class: 'muted small today-cap' }, [`${inReview} of them in today’s review`])]
      : []),
    start,
  ])

  // --- where you stopped ----------------------------------------------------
  // The hall of the last SESSION played. lastPackId is also moved by review
  // cards, so after a mixed review it names whichever hall the last card
  // came from; it is only the fallback when no session has been played.
  let resumeCard: HTMLElement | null = null
  // Only sessions in halls that still exist, with a real timestamp: a hall
  // removed since, or a corrupt import, must not hide a live place to resume.
  const live = new Set(metas.map((m) => m.id))
  const lastSession = Object.values(store.sessions)
    .filter((r) => live.has(r.packId) && typeof r.completedAt === 'string')
    .reduce<(typeof store.sessions)[string] | undefined>(
      (best, r) => (!best || r.completedAt > best.completedAt ? r : best), undefined)
  const resumePackId = lastSession?.packId ?? getResume()?.packId
  const meta: FolioPackMeta | undefined = resumePackId ? metas.find((m) => m.id === resumePackId) : undefined
  if (meta) {
    const ids = meta.sessions.map(sessionIdOf)
    const done = ids.filter((id) => store.sessions[`${meta.id}::${id}`]).length
    const nextIdx = ids.findIndex((id) => !store.sessions[`${meta.id}::${id}`])
    let nextTitle: string | null = null
    if (nextIdx >= 0) {
      nextTitle = await loadSession(pathOf.get(meta.id)!, meta.sessions[nextIdx]).then((s) => s.title, () => null)
    }
    const { tone } = toneOf.get(meta.id)!
    resumeCard = el('section', { class: `today-card today-resume hall-${tone}`, 'aria-labelledby': 'today-resume-h' }, [
      el('h2', { class: 'eyebrow', id: 'today-resume-h' }, ['Where you stopped']),
      el('div', { class: 'today-resume-row' }, [
        hallEmblem(tone),
        el('div', {}, [
          el('h3', {}, [meta.title]),
          el('p', { class: 'muted small' }, [`${done} of ${ids.length} done`]),
        ]),
      ]),
      nextIdx >= 0
        ? el('a', { class: 'today-next', href: href({ name: 'session', packId: meta.id, sessionId: ids[nextIdx] }) }, [
            nextTitle ? `Next: ${nextTitle}` : 'Next session',
          ])
        : el('a', { class: 'today-next', href: href({ name: 'pack', packId: meta.id }) }, ['Every session played — revisit the hall']),
    ])
  }

  // --- this week ------------------------------------------------------------
  const streak = computeStreak(store.daily)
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
