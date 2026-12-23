import { loadSession } from './content'
import { getConceptState, getSessionResult } from './progress'
import { buildRoute, type HallRoute } from './route'
import type { Route } from './router'
import { isLearned } from './srs'
import { conceptTitle } from './titles'
import type { FolioPackMeta, Session } from './types'

export interface LearnStep {
  route: Route
  /** What waits there, by its own name. */
  title: string
}

export interface HallProgress {
  route: HallRoute
  /** Where the hall goes on, or null when it is finished: every stop played and every concept learned. */
  step: LearnStep | null
}

/**
 * A hall's route with the learner's progress on it, and where to go on. Every
 * "Next" in the app comes from here (the hall page, the end of a session, Today,
 * the concept page), so no two can disagree.
 *
 * It is the first stop not yet played, unless that is an exercise on something
 * not learned: nobody is tested on what they have not met (specs/041), so the
 * page of the first such concept comes before it. With every stop played, it is
 * the first concept still not learned.
 *
 * `justFinished` counts as played, and what it taught as learned, even if the
 * browser refused to store it; otherwise a session would lead back to itself.
 */
export function hallProgress(meta: FolioPackMeta, sessions: Session[], justFinished?: string): HallProgress {
  const packId = meta.id
  const route = buildRoute(meta.concepts, sessions, (id) => id === justFinished || !!getSessionResult(packId, id))
  const stop = sessions.find((s) => s.id === route.next)
  const justTaught = sessions.find((s) => s.id === justFinished && s.kind === 'explainer')?.conceptIds ?? []
  const needs = !stop ? meta.concepts : stop.kind === 'explainer' ? [] : stop.conceptIds
  const unread = meta.concepts.find((c) => needs.includes(c) && !justTaught.includes(c) && !isLearned(getConceptState(packId, c)))
  const step: LearnStep | null = unread
    ? { route: { name: 'concept', packId, conceptId: unread }, title: conceptTitle(packId, unread) }
    : stop
      ? { route: { name: 'session', packId, sessionId: stop.id }, title: stop.title }
      : null
  return { route, step }
}

/** The same, reading the hall's sessions first. */
export async function loadHallRoute(
  packPath: string,
  meta: FolioPackMeta,
  justFinished?: string,
): Promise<HallProgress & { sessions: Session[] }> {
  const sessions = await Promise.all(meta.sessions.map((file) => loadSession(packPath, file)))
  return { sessions, ...hallProgress(meta, sessions, justFinished) }
}
