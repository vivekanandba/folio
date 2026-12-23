import { loadCatalog, loadPackMeta, loadSession } from '../content'
import { loadingLine } from '../curator'
import { el } from '../dom'
import { hallCategory, hallEmblem, hallTone } from '../halls'
import { getConceptState, getSessionResult, resultText } from '../progress'
import { buildRoute, type RouteStop } from '../route'
import { href } from '../router'
import { kindIcon, kindLabel } from '../sessions'
import { masteryBand } from '../srs'
import { conceptTitle } from '../titles'

const BAND_LABEL: Record<string, string> = { shaky: 'Shaky', developing: 'Developing', solid: 'Solid' }

function conceptStatus(packId: string, cid: string): string {
  const st = getConceptState(packId, cid)
  if (st && st.reviewCount > 0) return `${BAND_LABEL[masteryBand(st.mastery)]} · next ${st.due}`
  if (st?.learnedAt) return 'Learned — not yet reviewed'
  return 'New'
}

async function resolvePackPath(packId: string): Promise<string> {
  const catalog = await loadCatalog()
  const ref = catalog.packs.find((p) => p.id === packId)
  if (!ref) throw new Error(`Unknown pack ${packId}`)
  return ref.path
}

/** Zero-padded museum numbering: 0 → "01". */
function museumNum(index: number): string {
  return String(index + 1).padStart(2, '0')
}

export async function renderPack(
  root: HTMLElement,
  packId: string,
): Promise<void> {
  root.replaceChildren(el('p', { class: 'muted' }, [loadingLine('pack')]))
  const catalog = await loadCatalog()
  const hall = museumNum(catalog.packs.findIndex((p) => p.id === packId))
  const packPath = await resolvePackPath(packId)
  const meta = await loadPackMeta(packPath)
  const category = hallCategory(meta)
  const tone = hallTone(category)

  const sessions = await Promise.all(meta.sessions.map((file) => loadSession(packPath, file)))
  const route = buildRoute(meta.concepts, sessions, (id) => !!getSessionResult(packId, id))
  const total = sessions.length
  const playedCount = sessions.filter((x) => getSessionResult(packId, x.id)).length
  const nextStop = route.next ? sessions.find((x) => x.id === route.next) : undefined

  const stopLink = (stop: RouteStop): HTMLElement => {
    const prev = getSessionResult(packId, stop.id)
    const isNext = stop.id === route.next
    const link = el('a', {
      class: `route-stop kind-${stop.kind}${stop.played ? ' done' : ''}${isNext ? ' next' : ''}`,
      href: href({ name: 'session', packId, sessionId: stop.id }),
    }, [
      kindIcon(stop.kind),
      el('span', { class: 'stop-body' }, [
        el('span', { class: 'stop-kind' }, [
          kindLabel(stop.kind),
          ...(isNext ? [' · next'] : prev ? [` · ${resultText(prev)}`] : []),
        ]),
        el('span', { class: 'stop-title' }, [stop.title]),
        ...(stop.also.length ? [el('span', { class: 'stop-also' }, [`With ${stop.also.map((c) => conceptTitle(packId, c)).join(', ')}`])] : []),
      ]),
    ])
    if (isNext) link.setAttribute('aria-current', 'step')
    return el('li', {}, [link])
  }

  // A station is open only if the next stop is in it: the learner sees where
  // they are, and the rest of the hall folds to one line each.
  const station = (opts: { cls: string; num: string; name: string; stops: RouteStop[]; concept?: string }): HTMLElement => {
    // A concept whose sessions all wait further along (they tie it to a later
    // one) has no stops here: it is a place to read, not an empty fold.
    if (!opts.stops.length && opts.concept) {
      return el('div', { class: `station station-read ${opts.cls}`.trim() }, [
        el('div', { class: 'station-row' }, [
          el('span', { class: 'station-num' }, [opts.num]),
          el('span', { class: 'station-name' }, [opts.name]),
          el('span', { class: 'station-count' }, ['Read']),
        ]),
        el('div', { class: 'station-body' }, [
          el('a', { class: 'station-concept', href: href({ name: 'concept', packId, conceptId: opts.concept }) }, [
            `Read the concept · ${conceptStatus(packId, opts.concept)}`,
          ]),
        ]),
      ])
    }
    const done = opts.stops.filter((x) => x.played).length
    const holdsNext = opts.stops.some((x) => x.id === route.next)
    const complete = opts.stops.length > 0 && done === opts.stops.length
    const node = el('details', { class: `station ${opts.cls}${complete ? ' complete' : ''}${holdsNext ? ' here' : ''}`.trim() }, [
      el('summary', {}, [
        el('span', { class: 'station-num' }, [opts.num]),
        el('span', { class: 'station-name' }, [opts.name]),
        el('span', { class: 'station-count' }, [`${done} of ${opts.stops.length}`]),
      ]),
      el('div', { class: 'station-body' }, [
        ...(opts.concept
          ? [el('a', { class: 'station-concept', href: href({ name: 'concept', packId, conceptId: opts.concept }) }, [
              `Read the concept · ${conceptStatus(packId, opts.concept)}`,
            ])]
          : []),
        el('ol', { class: 'route-stops' }, opts.stops.map(stopLink)),
      ]),
    ])
    if (holdsNext) node.setAttribute('open', '')
    return node
  }
  const stationEls = route.stations.map((st, i) =>
    station({ cls: '', num: `${hall}.${i + 1}`, name: conceptTitle(packId, st.conceptId), stops: st.stops, concept: st.conceptId }))
  if (route.finale.length) stationEls.push(station({ cls: 'route-finale', num: '★', name: 'Finale', stops: route.finale }))

  const progress = el('div', { class: 'route-progress' }, [
    el('div', {
      class: 'pack-progress-track',
      role: 'progressbar',
      'aria-label': 'Stops played',
      'aria-valuemin': '0',
      'aria-valuemax': String(total),
      'aria-valuenow': String(playedCount),
    }, [el('div', { class: 'pack-progress-fill', style: `width:${total ? Math.round((playedCount / total) * 100) : 0}%` })]),
    el('span', { class: 'muted small' }, [`${playedCount} of ${total} stops`]),
  ])

  root.replaceChildren(
    el('nav', { class: 'crumb' }, [
      el('a', { href: href({ name: 'hub' }) }, ['Folio']),
      el('span', {}, [' / ']),
      el('span', {}, [meta.title]),
    ]),
    el('header', { class: `page-header pack-hero hall-${tone}` }, [
      el('p', { class: 'pack-hero-mark' }, [
        hallEmblem(tone),
        el('span', { class: 'plaque' }, [
          'Hall ',
          el('span', { class: 'plaque-num' }, [hall]),
          ` — ${category}`,
        ]),
      ]),
      el('h1', {}, [meta.title]),
      el('p', { class: 'lead' }, [meta.summary]),
    ]),
    el('section', { class: `hall-route hall-${tone}`, 'aria-labelledby': 'hall-route-h' }, [
      el('h2', { class: 'sr-only', id: 'hall-route-h' }, ['The route']),
      progress,
      ...(nextStop
        ? [el('a', { class: 'route-next', href: href({ name: 'session', packId, sessionId: nextStop.id }) }, [`Next: ${nextStop.title}`])]
        : []),
      el('ol', { class: 'route-line' }, stationEls.map((st) => el('li', {}, [st]))),
    ]),
    // Where the hall's material comes from: one tap away, after the route,
    // so the route has the screen.
    el('details', { class: 'hall-source' }, [
      el('summary', {}, ['Sources']),
      el('p', { class: 'muted small' }, [meta.source]),
    ]),
  )
}

export { resolvePackPath }
