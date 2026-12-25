// The museum's floors (specs/048): which halls stand together, in what order,
// and what a floor is called. Read from the catalog and answered here only, so
// no two pages can disagree. No DOM.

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
