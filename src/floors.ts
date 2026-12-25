// The museum's floors (specs/048): which halls stand together, in what order,
// and what a floor is called. Read from the catalog and answered here only, so
// no two pages can disagree. No DOM.

import type { Route } from './router'
import type { Catalog, FloorRef } from './types'

export interface Floor extends FloorRef {
  /** Counted from the bottom, from 1. It moves when a floor below is split; the id does not. */
  no: number
}

/**
 * The floors, bottom first. Empty for a catalog without them: a service worker
 * can hand this code the copy it kept from before there were floors, and every
 * page must still open.
 */
export function floorsOf(catalog: Catalog): Floor[] {
  return (catalog.floors ?? []).map((f, i) => ({ ...f, no: i + 1 }))
}

export function floorOfHall(floors: Floor[], packId: string): Floor | undefined {
  return floors.find((f) => f.halls.includes(packId))
}

export function floorLabel(floor: Floor): string {
  return `Floor ${floor.no} · ${floor.name}`
}

/** Where a floor's name leads. The page of one floor is specs/048 task 3; until then every floor leads to the halls. */
export function floorRoute(_floor?: Floor): Route {
  return { name: 'hub' }
}

/** The first crumb of everything inside a hall: its floor, or the museum when the hall stands on none. */
export function floorCrumb(floors: Floor[], packId: string): { label: string; route: Route } {
  const floor = floorOfHall(floors, packId)
  return { label: floor ? floorLabel(floor) : 'Folio', route: floorRoute(floor) }
}

export interface FloorGroup<T> {
  /** Absent for what stands on no floor. */
  floor?: Floor
  name: string
  items: T[]
}

/**
 * Things of a hall, sorted onto their floors: the top floor first, as a
 * building is drawn, and each floor's halls in reading order. Nothing is lost:
 * what stands on no floor comes last. Floors with nothing are left out.
 */
export function byFloor<T>(floors: Floor[], items: T[], packIdOf: (item: T) => string): FloorGroup<T>[] {
  const place = (item: T): number => floorOfHall(floors, packIdOf(item))?.halls.indexOf(packIdOf(item)) ?? 0
  const groups: FloorGroup<T>[] = [...floors].reverse().map((floor) => ({
    floor,
    name: floor.name,
    items: items.filter((x) => floorOfHall(floors, packIdOf(x)) === floor).sort((a, b) => place(a) - place(b)),
  }))
  groups.push({
    name: floors.length ? 'Other halls' : 'The halls',
    items: items.filter((x) => !floorOfHall(floors, packIdOf(x))),
  })
  return groups.filter((g) => g.items.length)
}
