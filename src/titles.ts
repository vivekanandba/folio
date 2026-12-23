import { CONCEPT_TITLES } from './concept-titles'
import { prettyId } from './dom'

/** A concept's name as its note gives it; the file name in title case only if the note has none. */
export function conceptTitle(packId: string, conceptId: string): string {
  return CONCEPT_TITLES[`${packId}::${conceptId}`] ?? prettyId(conceptId)
}
