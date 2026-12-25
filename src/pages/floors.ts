import { prefersReducedMotion } from '../a11y'
import { loadCatalog, loadPackMeta } from '../content'
import { el } from '../dom'
import { floorBeside, floorRoute, floorsOf, lookAt, openFloor, type Floor, type FloorView } from '../floors'
import { hallCategory, hallTone } from '../halls'
import { lastHall } from '../learn'
import { getConceptState, loadProgress } from '../progress'
import { href, type Route } from '../router'
import { isDue, isLearned, today } from '../srs'
import { hallMap } from './map'
import { hallTiles, museumNum, type HallOnFloor } from './tiles'

/**
 * A floor of the museum (specs/048), as tiles or as a map, with the way to the
 * other floors: the building beside it on a wide screen, and on a phone a bar
 * under the thumb with the stairs and the lift, which opens the same building.
 */

const plural = (n: number, one: string): string => `${n} ${n === 1 ? one : `${one}s`}`
const dueIn = (halls: HallOnFloor[]): number => halls.reduce((n, h) => n + h.due, 0)

/**
 * What a control is, across the two pages it is on: `data-keep`. main.ts gives
 * the focus back to it, so that floors can be walked with the keyboard.
 */
const LIFT = 'lift'

/** The building, top floor first. Links, so a floor can also be opened in a new tab. */
function building(floors: Floor[], current: Floor, view: FloorView, on: (f: Floor) => HallOnFloor[], begun: (h: HallOnFloor) => boolean): HTMLElement[] {
  const rows = [...floors].reverse().map((floor) => {
    const halls = on(floor)
    const due = dueIn(halls)
    const link = el('a', { class: 'storey', href: href(floorRoute(floor, view)), 'data-keep': `floor-${floor.id}` }, [
      el('span', { class: 'floor-no' }, [el('span', { class: 'sr-only' }, ['Floor ']), String(floor.no)]),
      ' ',
      el('span', { class: 'storey-main' }, [
        el('span', { class: 'storey-name' }, [floor.name]),
        ' ',
        el('span', { class: 'windows', 'aria-hidden': 'true' }, halls.map((h) =>
          el('i', { class: `hall-${hallTone(hallCategory(h.meta))}${begun(h) ? ' lit' : ''}` }))),
        el('span', { class: 'storey-meta' }, [
          plural(halls.length, 'hall'),
          ...(halls.some((h) => h.stopped) ? [' · ', el('b', {}, ['you stopped here'])] : []),
        ]),
      ]),
      ...(due ? [' ', el('span', { class: 'due-pill' }, [`${due} due`])] : []),
    ])
    if (floor === current) link.setAttribute('aria-current', 'page')
    return el('li', {}, [link])
  })
  return [
    el('ol', { class: 'building' }, rows),
    // The windows say nothing a screen reader is told, so neither does their key.
    el('p', { class: 'building-key muted', 'aria-hidden': 'true' }, [
      el('span', { class: 'windows' }, [el('i', { class: 'lit' })]), 'hall begun',
      el('span', { class: 'windows' }, [el('i', {})]), 'not begun',
    ]),
  ]
}

/** Stairs and lift, for a phone. The lift's panel is built when it is first called. */
function floorBar(floors: Floor[], floor: Floor, view: FloorView, elsewhere: number, plan: () => HTMLElement[], signal: AbortSignal): HTMLElement[] {
  const stair = (by: 1 | -1): HTMLElement => {
    const to = floorBeside(floors, floor, by)
    const arrow = by > 0 ? '↑' : '↓'
    if (!to) return el('span', { class: 'stair', 'aria-hidden': 'true' }, [arrow])
    return el('a', {
      class: 'stair', href: href(floorRoute(to, view)), 'data-keep': by > 0 ? 'up' : 'down',
      'aria-label': `${by > 0 ? 'Up' : 'Down'} to floor ${to.no}, ${to.name}`,
    }, [arrow])
  }
  const lift = el('button', { class: 'lift-btn', type: 'button', 'aria-haspopup': 'dialog', 'data-keep': LIFT }, [
    el('span', { class: 'lift-floor' }, [el('span', { class: 'floor-no' }, [el('span', { class: 'sr-only' }, ['Floor ']), String(floor.no)]), ' ', floor.name]),
    ' ',
    el('small', {}, [elsewhere ? `${elsewhere} due on other floors` : 'All floors']),
  ])
  const close = el('button', { class: 'ghost', type: 'button' }, ['Close'])
  const panel = el('dialog', { class: 'lift-panel', 'aria-label': 'Floors' })
  lift.addEventListener('click', () => {
    if (!panel.childNodes.length) {
      panel.append(el('div', { class: 'lift-head' }, [el('h2', {}, ['Which floor?']), close]), ...plan())
      // Closed by hand, even for the floor already shown, which changes no page.
      for (const a of panel.querySelectorAll('a')) a.addEventListener('click', () => panel.close())
    }
    panel.showModal()
    panel.querySelector<HTMLElement>('[aria-current]')?.focus()
  })
  close.addEventListener('click', () => panel.close())
  // A phone turned on its side, or a window made wider: the building now stands
  // open beside the floor, so the lift's copy of it closes, and the focus goes there.
  window.matchMedia('(max-width: 760px)').addEventListener?.('change', (e) => {
    if (e.matches || !panel.open) return
    panel.close()
    panel.closest('.floors')?.querySelector('.lift')?.querySelector<HTMLElement>('[aria-current]')?.focus()
  }, { signal })
  panel.addEventListener('click', (e) => { if (e.target === panel) panel.close() })
  return [
    el('div', { class: 'floorbar', role: 'group', 'aria-label': 'Change floor' }, [stair(-1), lift, stair(1)]),
    panel,
  ]
}

/** The floor on the page, to know which way the learner went. */
let shown: Floor | undefined

/** `signal` is aborted when the learner leaves: main.ts gives one to each page. */
export async function renderFloors(
  root: HTMLElement,
  route: Extract<Route, { name: FloorView }>,
  signal: AbortSignal = new AbortController().signal,
): Promise<void> {
  const view = route.name
  const catalog = await loadCatalog()
  const metas = await Promise.all(catalog.packs.map((ref) => loadPackMeta(ref.path)))

  const floors = floorsOf(catalog)
  const stoppedIn = lastHall(metas)?.id
  const t = today()
  const all = new Map(metas.map((meta, i): [string, HallOnFloor] => [meta.id, {
    meta,
    num: museumNum(i),
    // Only concepts still on show: the store may remember one that was removed.
    due: meta.concepts.filter((c) => isDue(getConceptState(meta.id, c), t)).length,
    stopped: meta.id === stoppedIn,
  }]))
  const on = (f: Floor): HallOnFloor[] => f.halls.map((id) => all.get(id)).filter((h) => h !== undefined)

  const played = new Set(Object.keys(loadProgress().sessions).map((k) => k.slice(0, k.indexOf('::'))))
  const begun = ({ meta }: HallOnFloor): boolean =>
    played.has(meta.id) || meta.concepts.some((c) => isLearned(getConceptState(meta.id, c)))

  // A catalog kept from before floors has none: one page with every hall.
  const floor = openFloor(floors, route.floorId, stoppedIn)
  const halls = floor ? on(floor) : [...all.values()]
  const due = dueIn(halls)

  const map = view === 'map' ? await hallMap(halls, floor ? 'Whole floor' : 'Whole museum', signal) : undefined
  // Everything is loaded, and nothing is on the page yet. A floor that is ready
  // after the learner left must not paint over their page (review of PR #87).
  if (signal.aborted) return

  const switchTo = (to: FloorView, label: string): HTMLElement => {
    const a = el('a', { href: href(floorRoute(floor, to)), 'data-keep': to }, [label])
    if (to === view) a.setAttribute('aria-current', 'page')
    return a
  }
  const page = el('div', { class: 'storey-page' }, [
    el('header', { class: 'page-header compact halls-head' }, [
      el('p', {}, [el('span', { class: 'plaque' }, floor
        ? ['Floor ', el('span', { class: 'plaque-num' }, [String(floor.no)]), ` of ${floors.length}`]
        : ['The Folio Museum'])]),
      el('h1', {}, [floor ? floor.name : 'The halls']),
      ...(floor ? [el('p', { class: 'muted floor-about' }, [floor.about])] : []),
    ]),
    el('div', { class: 'view-row' }, [
      el('nav', { class: 'views', 'aria-label': 'Show this floor as' }, [switchTo('halls', 'Halls'), switchTo('map', 'Map')]),
      el('span', { class: 'muted small' }, [`${plural(halls.length, 'hall')}${due ? ` · ${due} due` : ''}`]),
    ]),
    el('h2', { class: 'sr-only' }, [view === 'halls' ? 'Halls' : 'Map']),
    ...(map ? map.parts : [hallTiles(halls)]),
  ])

  const plan = (f: Floor): HTMLElement[] => building(floors, f, view, on, begun)
  root.classList.add('main-wide')
  root.replaceChildren(floor
    ? el('div', { class: `floors view-${view}` }, [
        el('nav', { class: 'lift', 'aria-label': 'Floors' }, plan(floor)),
        page,
        ...floorBar(floors, floor, view, dueIn([...all.values()]) - due, () => plan(floor), signal),
      ])
    : page)
  map?.start()
  // Where the building is taller than the screen, it is scrolled to this floor.
  const lift = root.querySelector<HTMLElement>('.lift')
  const row = lift?.querySelector<HTMLElement>('[aria-current]')
  if (lift && row) lift.scrollTop = row.offsetTop + row.offsetHeight + 8 - lift.clientHeight

  // Up slides in from above, down from below.
  if (floor && shown && floor !== shown && floor.no !== shown.no && !prefersReducedMotion()) {
    const from = floor.no > shown.no ? -18 : 18
    page.animate?.([{ opacity: 0, transform: `translateY(${from}px)` }, { opacity: 1, transform: 'none' }], { duration: 180, easing: 'ease-out' })
  }
  shown = floor
  lookAt(floor)
}
