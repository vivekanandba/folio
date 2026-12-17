// The front door (specs/016): what is due tonight and from which halls, where
// the learner stopped, and the nights of this week they came. One button
// starts the review. Every number is read from the progress store — there is
// no "minutes left", because nothing records how long a card takes.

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

export interface WeekDay {
  date: string
  label: string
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
    return { date, label, lit: (daily[date] ?? 0) > 0, isToday: date === todayIso }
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
  const allConcepts: ConceptRef[] = []
  for (const meta of metas) {
    const category = hallCategory(meta)
    toneOf.set(meta.id, { tone: hallTone(category), category })
    for (const conceptId of meta.concepts) allConcepts.push({ packId: meta.id, conceptId })
  }

  const queue = buildToday(store.concepts, allConcepts)
  const due = queue.filter((q) => q.status !== 'new')
  const fresh = queue.length - due.length
  const reviewedTonight = store.daily[t] ?? 0

  // --- what is due, and from where -------------------------------------------
  const byCategory = new Map<string, { tone: HallTone; n: number }>()
  for (const q of due) {
    const h = toneOf.get(q.ref.packId)!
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
      ? `${plural(due.length, 'concept')} ${due.length === 1 ? 'is' : 'are'} due tonight`
      : fresh > 0
        ? 'Nothing is due tonight'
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

  const dueCard = el('section', { class: 'today-card today-due', 'aria-label': 'Due tonight' }, [
    el('div', { class: 'today-due-row' }, [
      // "0/0" counts nothing, so the ring appears only when there is something to count.
      ...(reviewedTonight + due.length > 0
        ? [ring(reviewedTonight, reviewedTonight + due.length, `${reviewedTonight} of ${reviewedTonight + due.length} reviewed tonight`)]
        : []),
      split.length
        ? el('ul', { class: 'today-split' }, split.map(([category, { tone, n }]) =>
            el('li', { class: `hall-${tone}` }, [`${n} from ${category}`])))
        : el('p', { class: 'muted today-sub' }, [sub]),
    ]),
    start,
  ])

  // --- where you stopped ----------------------------------------------------
  let resumeCard: HTMLElement | null = null
  const resume = getResume()
  const meta: FolioPackMeta | undefined = resume ? metas.find((m) => m.id === resume.packId) : undefined
  if (meta) {
    const ids = meta.sessions.map(sessionIdOf)
    const done = ids.filter((id) => store.sessions[`${meta.id}::${id}`]).length
    const nextIdx = ids.findIndex((id) => !store.sessions[`${meta.id}::${id}`])
    const ref = catalog.packs.find((p) => p.id === meta.id)!
    let nextTitle: string | null = null
    if (nextIdx >= 0) {
      nextTitle = await loadSession(ref.path, meta.sessions[nextIdx]).then((s) => s.title, () => null)
    }
    const { tone } = toneOf.get(meta.id)!
    resumeCard = el('section', { class: `today-card today-resume hall-${tone}`, 'aria-label': 'Where you stopped' }, [
      el('p', { class: 'eyebrow' }, ['Where you stopped']),
      el('div', { class: 'today-resume-row' }, [
        hallEmblem(tone),
        el('div', {}, [
          el('h2', {}, [meta.title]),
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
  // Three nights is the first rung the museum hands out a plaque for, so it is
  // the point at which the number stops being a count and becomes a thing you
  // have (the same rung the halls' streak tile used to light at).
  const weekCard = el('section', { class: `today-card today-week${streak >= 3 ? ' week-alight' : ''}`, 'aria-label': 'This week' }, [
    el('p', { class: 'eyebrow' }, [streak > 0 ? `This week · ${plural(streak, 'night')} running` : 'This week']),
    el('ol', { class: 'week-strip' }, week.map((d) =>
      el('li', {
        class: `week-day${d.lit ? ' lit' : ''}${d.isToday ? ' is-today' : ''}`,
        title: d.date,
        'aria-label': `${d.date}${d.lit ? ', reviewed' : ''}${d.isToday ? ', today' : ''}`,
      }, [el('span', { 'aria-hidden': 'true' }, [d.label]), el('i', { 'aria-hidden': 'true' })]),
    )),
  ])

  const hero = el('header', { class: 'page-header today-hero' }, [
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
