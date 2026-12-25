// Learning something new (specs/041): which hall it goes on in. Which page of
// that hall is hall-route.ts's answer, the same one the hall page gives.

import { loadCatalog, loadPackMeta, loadSession, sessionIdOf } from './content'
import { loadHallRoute, type LearnStep } from './hall-route'
import { getResume, loadProgress, settleWalkthroughs } from './progress'
import type { FolioPackMeta } from './types'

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
    if (hall && typeof at === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(at) && (!best || at > best.at)) best = { hall, at }
  }
  for (const r of Object.values(store.sessions)) worked(r?.packId, r?.completedAt)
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
    return { hall, step: (await loadHallRoute(path, hall)).step }
  } catch {
    // The hall's sessions cannot be read just now. Its own page can say so.
    return { hall, step: { route: { name: 'pack', packId: hall.id }, title: hall.title } }
  }
}

/**
 * The first version of the app kept finished walkthroughs without saying which
 * concepts they taught, so those concepts have no recall date. Only the content
 * knows, which is why this is not part of the store's own migration. Runs once
 * for a store; what could not be read is tried again on the next page.
 */
export async function settleOldWalkthroughs(): Promise<void> {
  const store = loadProgress()
  if (store.walkthroughsSettled) return
  // `r?.`: an import does not validate records, and this runs before every page.
  const finished = Object.values(store.sessions).filter((r) => r?.kind === 'explainer')
  if (!finished.length) return
  let all = true
  const taught = await Promise.all(finished.map(async (r) => {
    try {
      const ref = (await loadCatalog()).packs.find((p) => p.id === r.packId)
      if (!ref) return []
      const meta = await loadPackMeta(ref.path)
      const file = meta.sessions.find((f) => sessionIdOf(f) === r.sessionId)
      if (!file) return []
      const { conceptIds } = await loadSession(ref.path, file)
      return conceptIds.map((conceptId) => ({ packId: r.packId, conceptId, at: r.completedAt }))
    } catch {
      all = false // offline, perhaps
      return []
    }
  }))
  settleWalkthroughs(taught.flat(), all)
}
