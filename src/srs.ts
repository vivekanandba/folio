import type { ConceptSrsState, Grade, ProgressStoreV2, SessionKind } from './types'

// --- tunables -------------------------------------------------------------
const EASE_START = 2.5
const EASE_FLOOR = 1.3
const EMA_ALPHA = 0.4 // recency bias for mastery
const MAX_QUEUE = 20
/**
 * Ten years. Each pass nearly triples the interval, so without a limit the 14th
 * in a row set a date no calendar here can write (and the concept came up as due
 * every day), and the 16th threw while saving, losing the result.
 */
const MAX_INTERVAL = 3650

/** Audit is self-report, so it's a weaker mastery signal than correctness-based kinds.
 *  Exported so tests can assert parity with the linter's KNOWN_KINDS (the
 *  missing-`lab` entry broke main once — tsc-only, invisible offline). */
export const KIND_WEIGHT: Record<SessionKind, number> = {
  quiz: 1,
  classify: 1,
  detective: 1,
  calculator: 1,
  decision: 0.9,
  audit: 0.5,
  sequence: 1,
  estimate: 1,
  hotspot: 1,
  explainer: 0.3, // teaching, not assessment — weak mastery signal
  lab: 1.1, // reaching + holding a goal state is strong evidence of understanding
  blueprint: 1.1, // constructing a valid topology is recall-by-doing
}

// --- date helpers ----------------------------------------------------------
/**
 * The calendar day of a moment, yyyy-mm-dd, on the learner's own clock. Moments
 * are stored in UTC, and are turned into a day only here: in India the UTC day
 * changes at 05:30 in the morning (specs/045). '' for what is no date.
 */
export function dayOf(at: Date | string): string {
  const d = new Date(at)
  if (Number.isNaN(d.getTime())) return ''
  const two = (n: number): string => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`
}

export function today(): string {
  return dayOf(new Date())
}

/** A day some days on. Reckoned in UTC, where every day has 24 hours. */
export function addDays(iso: string, days: number): string {
  const dt = new Date(iso + 'T00:00:00Z')
  dt.setUTCDate(dt.getUTCDate() + days)
  return dt.toISOString().slice(0, 10)
}

// --- scoring --------------------------------------------------------------
export function normalize(score: number, max: number): number {
  if (!max || max <= 0) return 0
  return Math.min(1, Math.max(0, score / max))
}

/** From here a performance is a pass; below it the scheduler asks again tomorrow. */
export const PASS_MARK = 0.6

/** Map a 0..1 performance to an SM-2 grade. 3 is the pass threshold. */
export function toGrade(n: number): Grade {
  if (n >= 0.95) return 5
  if (n >= 0.8) return 4
  if (n >= PASS_MARK) return 3
  if (n >= 0.4) return 2
  if (n >= 0.2) return 1
  return 0
}

export function freshState(packId: string, conceptId: string): ConceptSrsState {
  return {
    packId,
    conceptId,
    ease: EASE_START,
    intervalDays: 0,
    reps: 0,
    lapses: 0,
    lastReviewedAt: '',
    mastery: 0,
    reviewCount: 0,
  }
}

/**
 * Learned: marked so, or its walkthrough finished. Both set a recall date, and
 * so did everything before 2026-12-23, so the date is the whole answer: whoever
 * has a recall history has learned it.
 */
export function isLearned(s: ConceptSrsState | undefined): boolean {
  return !!s?.due
}

/** Is a recall due? The queue and every page that says "due" ask here. */
export function isDue(s: ConceptSrsState | undefined, t: string = today()): boolean {
  return !!s?.due && s.due <= t
}

/** Recall rounds so far. An import does not validate states, and a round of -1 or 0.5 has no cards. */
export function recallRounds(s: ConceptSrsState | undefined): number {
  const n = s?.recalls
  return typeof n === 'number' && Number.isInteger(n) && n > 0 ? n : 0
}

/** When the next recall is, in words. */
export function recallText(s: ConceptSrsState | undefined): string {
  return !s?.due ? 'not learned yet' : isDue(s) ? 'due now' : `next recall ${s.due}`
}

/**
 * Learned, with the first recall still to come tomorrow: learned today, or
 * never recalled at all. "Tomorrow" may be two days off: until 2026-12-24 dates
 * were set by the UTC day, which west of Greenwich is a day ahead in the evening.
 */
export function awaitsFirstRecall(s: ConceptSrsState): boolean {
  const t = today()
  return !!s.due && s.due > t && s.due <= addDays(t, 2) && (s.intervalDays === 0 || dayOf(s.learnedAt ?? '') === t)
}

/** Has a recall counted today? A day has room for one: a second is an answer just read (specs/047). */
export function recalledToday(s: ConceptSrsState): boolean {
  return dayOf(s.lastReviewedAt) === today()
}

/** Learned without being asked anything: the first recall is tomorrow. A date already set stays. */
export function learn(s: ConceptSrsState, at: string): ConceptSrsState {
  return { ...s, learnedAt: s.learnedAt ?? at, due: s.due ?? addDays(today(), 1) }
}

/**
 * One SM-2 step plus a mastery EMA. Pure — returns the next state, never mutates.
 * `normalized` is 0..1 performance; `kind` weights the mastery contribution.
 */
export function schedule(
  s: ConceptSrsState,
  normalized: number,
  kind?: SessionKind,
): ConceptSrsState {
  const q = toGrade(normalized)
  let { ease, intervalDays, reps, lapses } = s

  if (q >= 3) {
    intervalDays = reps === 0 ? 1 : reps === 1 ? 6 : Math.min(MAX_INTERVAL, Math.max(1, Math.round(intervalDays * ease) || 1)) // || 1: an import may hold no number
    reps += 1
  } else {
    reps = 0
    intervalDays = 1
    lapses += 1
  }
  ease = Math.max(EASE_FLOOR, ease + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)))

  const w = kind ? KIND_WEIGHT[kind] : 1
  const contribution = normalized * w
  const mastery =
    s.reviewCount === 0
      ? contribution
      : s.mastery * (1 - EMA_ALPHA) + contribution * EMA_ALPHA

  const t = today()
  return {
    ...s,
    ease,
    intervalDays,
    reps,
    lapses,
    due: addDays(t, intervalDays),
    lastReviewedAt: new Date().toISOString(),
    mastery: Math.min(1, Math.max(0, mastery)),
    reviewCount: s.reviewCount + 1,
  }
}

export function masteryBand(m: number): 'shaky' | 'developing' | 'solid' {
  return m < 0.5 ? 'shaky' : m < 0.8 ? 'developing' : 'solid'
}

// --- Today queue ----------------------------------------------------------
export interface ConceptRef {
  packId: string
  conceptId: string
}

export interface QueueItem {
  ref: ConceptRef
  state?: ConceptSrsState
  status: 'overdue' | 'due'
}

/** Round-robin by pack so consecutive items aren't all from one pack. */
function interleaveByPack(items: QueueItem[]): QueueItem[] {
  const buckets = new Map<string, QueueItem[]>()
  for (const it of items) {
    const list = buckets.get(it.ref.packId) ?? []
    list.push(it)
    buckets.set(it.ref.packId, list)
  }
  const lists = [...buckets.values()]
  const out: QueueItem[] = []
  let added = true
  while (added) {
    added = false
    for (const list of lists) {
      const next = list.shift()
      if (next) {
        out.push(next)
        added = true
      }
    }
  }
  return out
}

/**
 * Build the review queue: overdue and due-today concepts, interleaved by pack
 * and capped at MAX_QUEUE. A concept nobody has learned is not in it: a card
 * asks about something the learner has met (specs/041).
 */
export function buildToday(
  concepts: Record<string, ConceptSrsState>,
  allConcepts: ConceptRef[],
): QueueItem[] {
  const t = today()
  const due: QueueItem[] = []

  for (const ref of allConcepts) {
    const st = concepts[`${ref.packId}::${ref.conceptId}`]
    if (isDue(st, t)) due.push({ ref, state: st, status: st.due === t ? 'due' : 'overdue' })
  }

  due.sort((a, b) => a.state!.due!.localeCompare(b.state!.due!)) // most overdue first
  return interleaveByPack(due).slice(0, MAX_QUEUE)
}

/**
 * Count consecutive days with ≥1 review, ending today or yesterday (forgiving).
 * It may end tomorrow: an evening west of Greenwich was counted under the next
 * day until 2026-12-24, and a learner may since have flown west. `bridged` is
 * stepped over, not counted.
 */
export function computeStreak(daily: Record<string, number>, bridged = ''): number {
  const t = today()
  let cursor = daily[addDays(t, 1)] ? addDays(t, 1) : daily[t] ? t : addDays(t, -1)
  let streak = 0
  while (daily[cursor] || cursor === bridged) {
    if (daily[cursor]) streak += 1
    cursor = addDays(cursor, -1)
  }
  return streak
}

type StreakStore = Partial<Pick<ProgressStoreV2, 'daily' | 'attempts' | 'bridgedDay'>>

/**
 * The one day that is missing from the daily counts because of the change to
 * local days, or ''. In the early morning in India a day was counted under the
 * day before, so the last such morning before the change leaves a hole where
 * the next one is counted right. Only the LAST attempt is asked, and the answer
 * is stored with the first save after the change (progress.ts): any other hole
 * is a day that was missed.
 */
export function bridgedDayOf(store: StreakStore): string {
  if (typeof store.bridgedDay === 'string') return store.bridgedDay
  const last = (store.attempts ?? []).reduce((at, a) => (dayOf(a?.at ?? '') && a.at > at ? a.at : at), '')
  const counted = last.slice(0, 10) // the UTC day, as the counts had it
  const day = dayOf(last)
  return day > counted ? day : ''
}

/** The streak of a store, across the change to local days. */
export function streakOf(store: StreakStore): number {
  return computeStreak(store.daily ?? {}, bridgedDayOf(store))
}

/** Mean normalized performance over attempts within the last `days`. */
export function retentionRate(
  attempts: { normalized: number; at: string }[],
  days = 30,
): number | null {
  const cutoff = addDays(today(), -days)
  const recent = attempts.filter((a) => dayOf(a.at) >= cutoff)
  if (!recent.length) return null
  return recent.reduce((acc, a) => acc + a.normalized, 0) / recent.length
}
