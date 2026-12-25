import { prefersReducedMotion } from '../a11y'
import { loadCatalog, loadPackMeta } from '../content'
import { el } from '../dom'
import { floorBeside, floorRoute, floorsOf, lookAt, openFloor, type Floor, type FloorView } from '../floors'
import { hallCategory, hallTone } from '../halls'
import { lastHall } from '../learn'
import { onPage } from '../on-page'
import { getConceptState, loadProgress } from '../progress'
import { href, navigate, parseHash, type Route } from '../router'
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
 * The building, top floor first. Links, so a floor can also be opened in a new
 * tab. `data-keep` says what a control is, across the floors it is drawn on:
 * main.ts gives the focus back to it, so that floors can be walked by keyboard.
 */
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
    link.addEventListener('click', (e) => onTheWay(e, { floors, floor: current, view }, (_, asked) => floorRoute(floor, asked)))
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

/**
 * A link tapped before the page the learner is on the way to is drawn: it still
 * says where it led from the page they are leaving. Go from the floor and the
 * view they asked for last instead, so that no tap is lost.
 */
function onTheWay(e: MouseEvent, shown: { floors: Floor[]; floor: Floor; view: FloorView }, next: (floor: Floor, view: FloorView) => Route | undefined): void {
  const going = parseHash()
  if (e.ctrlKey || e.metaKey || e.shiftKey || (going.name !== 'halls' && going.name !== 'map')) return
  const floor = shown.floors.find((f) => f.id === going.floorId) ?? shown.floor
  if (floor.id === shown.floor.id && going.name === shown.view) return
  e.preventDefault()
  const to = next(floor, going.name)
  if (to) navigate(to)
}

/** What the bar says and leads to; it changes with the floor. */
interface BarState {
  floors: Floor[]
  floor: Floor
  view: FloorView
  elsewhere: number
  plan: () => HTMLElement[]
}

/**
 * Stairs and lift, for a phone. One bar stays on the page while the floors
 * change behind it: were it drawn anew, a finger resting on a stair at that
 * moment would lift off another element, and the tap would be lost.
 */
function floorBar(): { parts: HTMLElement[]; show: (state: BarState, signal: AbortSignal) => void } {
  let now: BarState
  const stair = (by: 1 | -1): { node: HTMLElement; show: () => void } => {
    const node = el('a', { class: 'stair' }, [by > 0 ? '↑' : '↓'])
    node.addEventListener('click', (e) => onTheWay(e, now, (floor, view) => {
      const next = floorBeside(now.floors, floor, by)
      return next && floorRoute(next, view)
    }))
    return {
      node,
      show: () => {
        const to = floorBeside(now.floors, now.floor, by)
        // At the top and at the bottom it is an arrow, not a link.
        const attrs: Record<string, string | null> = {
          href: to ? href(floorRoute(to, now.view)) : null,
          'data-keep': to ? (by > 0 ? 'up' : 'down') : null,
          'aria-label': to ? `${by > 0 ? 'Up' : 'Down'} to floor ${to.no}, ${to.name}` : null,
          'aria-hidden': to ? null : 'true',
        }
        for (const [name, value] of Object.entries(attrs)) {
          if (value === null) node.removeAttribute(name)
          else node.setAttribute(name, value)
        }
      },
    }
  }
  const down = stair(-1)
  const up = stair(1)
  const lift = el('button', { class: 'lift-btn', type: 'button', 'aria-haspopup': 'dialog', 'data-keep': 'lift' })
  const close = el('button', { class: 'ghost', type: 'button' }, ['Close'])
  const panel = el('dialog', { class: 'lift-panel', 'aria-label': 'Floors' })
  const fill = (): void => {
    panel.replaceChildren(el('div', { class: 'lift-head' }, [el('h2', {}, ['Which floor?']), close]), ...now.plan())
    // Closed by hand, even for the floor already shown, which changes no page.
    for (const a of panel.querySelectorAll('a')) a.addEventListener('click', () => panel.close())
    panel.querySelector<HTMLElement>('[aria-current]')?.focus()
  }
  /** Where the learner was, or was on the way to, when they called the lift. */
  let calledAt = ''
  lift.addEventListener('click', () => {
    calledAt = location.hash
    panel.showModal()
    fill()
  })
  close.addEventListener('click', () => panel.close())
  panel.addEventListener('click', (e) => { if (e.target === panel) panel.close() })

  return {
    parts: [el('div', { class: 'floorbar', role: 'group', 'aria-label': 'Change floor' }, [down.node, lift, up.node]), panel],
    show: (state, signal) => {
      now = state
      const { floor, elsewhere } = state
      down.show()
      up.show()
      lift.replaceChildren(
        el('span', { class: 'lift-floor' }, [el('span', { class: 'floor-no' }, [el('span', { class: 'sr-only' }, ['Floor ']), String(floor.no)]), ' ', floor.name]),
        ' ',
        el('small', {}, [elsewhere ? `${elsewhere} due on other floors` : 'All floors']),
      )
      // Called on the way to this floor, it stays open, and shows it. Left open
      // by Back, it closes.
      if (panel.open && calledAt === location.hash) fill()
      else if (panel.open) panel.close()
      // A phone turned on its side, or a window made wider: the building now stands
      // open beside the floor, so the lift's copy of it closes, and the focus goes there.
      window.matchMedia('(max-width: 760px)').addEventListener?.('change', (e) => {
        if (e.matches || !panel.open) return
        panel.close()
        panel.closest('.floors')?.querySelector('.lift')?.querySelector<HTMLElement>('[aria-current]')?.focus()
      }, { signal })
    },
  }
}

/** The floors on a page: what stays between two of them, and what is changed. */
const standing = new WeakMap<HTMLElement, { frame: HTMLElement; lift: HTMLElement; page: HTMLElement; bar: ReturnType<typeof floorBar> }>()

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

  const map = view === 'map' ? await hallMap(halls, floor ? 'Whole floor' : 'Whole museum', floors, floor) : undefined
  // Everything is loaded, and nothing is on the page yet. A floor that is ready
  // after the learner left must not paint over their page (review of PR #87).
  if (signal.aborted) return

  const switchTo = (to: FloorView, label: string): HTMLElement => {
    const a = el('a', { href: href(floorRoute(floor, to)), 'data-keep': to }, [label])
    if (to === view) a.setAttribute('aria-current', 'page')
    if (floor) a.addEventListener('click', (e) => onTheWay(e, { floors, floor, view }, (asked) => floorRoute(asked, to)))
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
    ...(map ?? [hallTiles(halls)]),
  ])

  const plan = (f: Floor): HTMLElement[] => building(floors, f, view, on, begun)
  root.classList.add('main-wide')
  if (floor) {
    let on = standing.get(root)
    if (!on || on.frame.parentNode !== root) {
      const bar = floorBar()
      const lift = el('nav', { class: 'lift', 'aria-label': 'Floors' })
      on = { frame: el('div', {}, [lift, page, ...bar.parts]), lift, page, bar }
      standing.set(root, on)
      root.replaceChildren(on.frame)
    } else {
      on.page.replaceWith(page)
      on.page = page
    }
    on.frame.className = `floors view-${view}`
    on.lift.replaceChildren(...plan(floor))
    on.bar.show({ floors, floor, view, elsewhere: dueIn([...all.values()]) - due, plan: () => plan(floor) }, signal)
  } else {
    root.replaceChildren(page)
  }
  // Up slides in from above, down from below.
  const from = floor && shown ? Math.sign(shown.no - floor.no) * 18 : 0
  onPage(page, () => {
    // Where the building is taller than the screen, it is scrolled to this floor.
    const lift = floor && standing.get(root)?.lift
    const row = lift && lift.querySelector<HTMLElement>('[aria-current]')
    if (lift && row) lift.scrollTop = row.offsetTop + row.offsetHeight + 8 - lift.clientHeight
    if (from && !prefersReducedMotion()) {
      page.animate?.([{ opacity: 0, transform: `translateY(${from}px)` }, { opacity: 1, transform: 'none' }], { duration: 180, easing: 'ease-out' })
    }
  })
  shown = floor
  lookAt(floor)
}
