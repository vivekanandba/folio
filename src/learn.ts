// Learning something new (specs/041): which hall, and which page of it. The
// hall's route decides the order; the one thing added here is that nobody is
// tested on a concept they have not met.

import { loadCatalog, loadPackMeta, loadSession, sessionIdOf } from './content'
import { loadHallRoute, nextStopOf } from './hall-route'
import { getConceptState, getResume, loadProgress, settleWalkthroughs } from './progress'
import type { Route } from './router'
import { isLearned } from './srs'
import { conceptTitle } from './titles'
import type { FolioPackMeta, Session } from './types'

export interface LearnStep {
  route: Route
  /** What waits there, by its own name. */
  title: string
}

/**
 * Where learning goes on in a hall, or null when the hall is finished: every
 * stop played and every concept learned.
 *
 * It is the hall's next stop, unless that is an exercise on something not
 * learned yet. Then it is the page of the first such concept, in hall order.
 * With every stop played, it is the first concept still not learned.
 */
export function nextStep(meta: FolioPackMeta, nextStop: Session | undefined): LearnStep | null {
  const needs = !nextStop ? meta.concepts : nextStop.kind === 'explainer' ? [] : nextStop.conceptIds
  const unread = meta.concepts.find((c) => needs.includes(c) && !isLearned(getConceptState(meta.id, c)))
  if (unread) return { route: { name: 'concept', packId: meta.id, conceptId: unread }, title: conceptTitle(meta.id, unread) }
  if (nextStop) return { route: { name: 'session', packId: meta.id, sessionId: nextStop.id }, title: nextStop.title }
  return null
}

/** The same, for a page that has already read all of the hall's sessions. */
export const nextStepIn = (meta: FolioPackMeta, sessions: Session[]): LearnStep | null =>
  nextStep(meta, nextStopOf(meta, sessions).nextStop)

/**
 * The hall the learner last worked in: played a session, or learned a concept.
 * Not lastPackId, which review cards also move, so that after a mixed review
 * it names whichever hall the last card came from; it is only the fallback.
 * Halls since removed, and records without a real time, are passed over.
 */
export function lastHall(metas: FolioPackMeta[]): FolioPackMeta | undefined {
  const store = loadProgress()
  const byId = new Map(metas.map((m) => [m.id, m]))
  let best: { hall: FolioPackMeta; at: string } | undefined
  const worked = (packId: string, at: unknown): void => {
    const hall = byId.get(packId)
    if (hall && typeof at === 'string' && (!best || at > best.at)) best = { hall, at }
  }
  for (const r of Object.values(store.sessions)) worked(r.packId, r.completedAt)
  // The hall comes from the key the app wrote: an import does not validate states.
  for (const [k, st] of Object.entries(store.concepts)) worked(k.slice(0, k.indexOf('::')), st?.learnedAt)
  return best?.hall ?? byId.get(getResume()?.packId ?? '')
}

export interface LearnOffer {
  hall: FolioPackMeta
  /** Null when the hall is finished. */
  step: LearnStep | null
}

/** What "Learn something new" opens: the last hall worked in, or the first one. */
export async function learnOffer(halls: { path: string; meta: FolioPackMeta }[]): Promise<LearnOffer> {
  const hall = lastHall(halls.map((h) => h.meta)) ?? halls[0].meta
  const { path } = halls.find((h) => h.meta === hall)!
  try {
    const { nextStop } = await loadHallRoute(path, hall)
    return { hall, step: nextStep(hall, nextStop) }
  } catch {
    // The hall's sessions cannot be read just now. Its own page can say so.
    return { hall, step: { route: { name: 'pack', packId: hall.id }, title: hall.title } }
  }
}

/**
 * The first version of the app kept finished walkthroughs without saying which
 * concepts they taught, so those concepts have no recall date. Only the content
 * knows, which is why this is not part of the store's own migration. Runs once
 * for a store; if something could not be read, again on the next page.
 */
export async function settleOldWalkthroughs(): Promise<void> {
  const store = loadProgress()
  if (store.walkthroughsSettled) return
  const finished = Object.values(store.sessions).filter((r) => r.kind === 'explainer')
  if (!finished.length) return
  try {
    const { packs } = await loadCatalog()
    const taught = await Promise.all(finished.map(async (r) => {
      const ref = packs.find((p) => p.id === r.packId)
      if (!ref) return []
      const meta = await loadPackMeta(ref.path)
      const file = meta.sessions.find((f) => sessionIdOf(f) === r.sessionId)
      if (!file) return []
      const { conceptIds } = await loadSession(ref.path, file)
      return conceptIds.map((conceptId) => ({ packId: r.packId, conceptId, at: r.completedAt }))
    }))
    settleWalkthroughs(taught.flat())
  } catch {
    /* offline, perhaps: nothing is marked, so the next page tries again */
  }
}
