import type { Catalog, CatalogPackRef } from '../../src/types.ts'
import { FLOOR_MAX } from '../lint/referential.ts'

/** What to say when `--floor` is given for a pack that already has a place, whatever floor it names. */
export function keptPlace(catalog: Catalog, packId: string, floorId?: string): string | undefined {
  if (!floorId || !catalog.packs.some((p) => p.id === packId)) return undefined
  const on = catalog.floors?.find((f) => f.halls.includes(packId))
  return `Pack "${packId}" is registered already and keeps its place${on ? ` on floor "${on.id}"` : ''}. --floor ${floorId} is ignored; move it in catalog.json.`
}

/**
 * The catalog with a pack in it, last on the floor it names (specs/048). A pack
 * that is there already keeps its number and its place. Throws where the content
 * check would refuse the result.
 */
export function registerPack(catalog: Catalog, pack: CatalogPackRef, floorId?: string): Catalog {
  if (catalog.packs.some((p) => p.id === pack.id)) return catalog
  const floors = catalog.floors ?? []
  const floor = floors.find((f) => f.id === floorId)
  if (!floor) {
    throw new Error(`A new pack names its floor: --floor ${floors.map((f) => f.id).join(' | ')}`)
  }
  if (floor.halls.length >= FLOOR_MAX) {
    throw new Error(`Floor "${floor.id}" is full (${FLOOR_MAX} halls). Split it first: specs/048-floors.`)
  }
  return {
    ...catalog,
    packs: [...catalog.packs, pack],
    floors: floors.map((f) => (f === floor ? { ...f, halls: [...f.halls, pack.id] } : f)),
  }
}
