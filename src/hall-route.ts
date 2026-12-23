import { loadSession } from './content'
import { getSessionResult } from './progress'
import { buildRoute, type HallRoute } from './route'
import type { FolioPackMeta, Session } from './types'

/**
 * A hall's route with the learner's progress on it, and its next stop: the
 * first one not yet played. The hall page, the end of a session, Today and the
 * concept page all ask here, so they can never point at different stops.
 *
 * `justFinished` counts as played even if the browser refused to store it;
 * otherwise a session would offer itself as its own next stop.
 */
export function nextStopOf(
  meta: FolioPackMeta,
  sessions: Session[],
  justFinished?: string,
): { route: HallRoute; nextStop: Session | undefined } {
  const route = buildRoute(meta.concepts, sessions, (id) => id === justFinished || !!getSessionResult(meta.id, id))
  return { route, nextStop: route.next ? sessions.find((x) => x.id === route.next) : undefined }
}

/** The same, reading the hall's sessions first. */
export async function loadHallRoute(
  packPath: string,
  meta: FolioPackMeta,
  justFinished?: string,
): Promise<{ sessions: Session[]; route: HallRoute; nextStop: Session | undefined }> {
  const sessions = await Promise.all(meta.sessions.map((file) => loadSession(packPath, file)))
  return { sessions, ...nextStopOf(meta, sessions, justFinished) }
}
