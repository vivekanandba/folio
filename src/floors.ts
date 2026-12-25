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

/** A floor is seen as its halls, or as a map of its lamps. */
export type FloorView = 'halls' | 'map'

/** The address of a floor. Without one, the page picks (openFloor). */
export function floorRoute(floor?: Floor, view: FloorView = 'halls'): Route {
  return floor ? { name: view, floorId: floor.id } : { name: view }
}

/**
 * The floor an address opens: the one it names, else the floor of the hall last
 * worked in, else the first. A floor id nobody knows is no floor named. None at
 * all with a catalog from before floors: the page then shows every hall.
 */
export function openFloor(floors: Floor[], asked?: string, stoppedIn?: string): Floor | undefined {
  return floors.find((f) => f.id === asked) ?? floorOfHall(floors, stoppedIn ?? '') ?? floors[0]
}

/** One floor up or down, if there is one. */
export function floorBeside(floors: Floor[], floor: Floor, by: 1 | -1): Floor | undefined {
  return floors[floor.no - 1 + by]
}

/**
 * The floor last looked at in this visit, which the Floors tab leads back to.
 * Kept in the tab's address and not read by #/halls itself: Back to #/halls has
 * to show what it showed before.
 */
let viewed: Floor | undefined
export function lookAt(floor: Floor | undefined): void {
  viewed = floor
}
export function lastLookedAt(): Floor | undefined {
  return viewed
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
