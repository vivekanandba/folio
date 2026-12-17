// A hall as a route (specs/016): the hall's concepts are stations in the
// order the hall teaches them, its sessions are stops. Pure, so the rule can
// be checked against every hall that ships.

export interface RouteStop {
  id: string
  kind: string
  title: string
  /** For a stop that ties two concepts: the one met earlier on the route. */
  also: string[]
  played: boolean
}

export interface Station {
  conceptId: string
  stops: RouteStop[]
}

export interface HallRoute {
  stations: Station[]
  finale: RouteStop[]
  /** The first unplayed stop in route order, or null when all are played. */
  next: string | null
}

/**
 * Where each session waits:
 * - one concept → that concept's station;
 * - two → the station of the later one, since it needs both, naming the other;
 * - three or more, or none this hall knows → the finale, after every station.
 * Within a station, stops keep the hall's own session order.
 */
export function buildRoute(
  concepts: string[],
  sessions: { id: string; kind: string; title: string; conceptIds: string[] }[],
  played: (sessionId: string) => boolean,
): HallRoute {
  const stations: Station[] = concepts.map((conceptId) => ({ conceptId, stops: [] }))
  const finale: RouteStop[] = []
  for (const s of sessions) {
    // Each concept once: ['a', 'a'] is one concept, not a bridge from A to A.
    const at = [...new Set(s.conceptIds.map((c) => concepts.indexOf(c)).filter((i) => i >= 0))]
    const stop = (also: string[]): RouteStop => ({ id: s.id, kind: s.kind, title: s.title, also, played: played(s.id) })
    if (at.length === 1) {
      stations[at[0]].stops.push(stop([]))
    } else if (at.length === 2) {
      const later = Math.max(...at)
      stations[later].stops.push(stop([concepts[Math.min(...at)]]))
    } else {
      finale.push(stop([]))
    }
  }
  const inOrder = [...stations.flatMap((st) => st.stops), ...finale]
  return { stations, finale, next: inOrder.find((x) => !x.played)?.id ?? null }
}
