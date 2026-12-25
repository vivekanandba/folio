import { el } from '../dom'
import { hallCategory, hallEmblem, hallTone } from '../halls'
import { packCompletion } from '../progress'
import { href } from '../router'
import { attachTilt } from '../tilt'
import type { FolioPackMeta } from '../types'

/** "RAG — Retrieval You Can Trust" → ["RAG", " — Retrieval You Can Trust"]. */
export function splitTitle(title: string): [string, string] {
  const at = title.indexOf(' — ')
  return at < 0 ? [title, ''] : [title.slice(0, at), title.slice(at)]
}

function sessionIdFromFile(file: string): string {
  return file.replace(/\.json$/, '').replace(/^\d+-/, '')
}

/** A hall as a floor shows it: its content, and what the learner has to do with it. */
export interface HallOnFloor {
  meta: FolioPackMeta
  /** "07": its place in the catalog, whatever floor it stands on. */
  num: string
  due: number
  /** The hall the learner last worked in. */
  stopped: boolean
}

/**
 * The halls of a floor as compact tiles (specs/016), in reading order.
 *
 * A phone tile has room for a title's first half. That half must still say
 * which hall it is: the three "Mutual Fund Insight" halls keep their months.
 */
export function hallTiles(halls: HallOnFloor[]): HTMLElement {
  const leads = halls.map((h) => splitTitle(h.meta.title)[0])
  const shared = new Set(leads.filter((lead, i) => leads.indexOf(lead) !== i))
  return el('div', { class: 'pack-grid hall-grid' }, halls.map((h) => hallTile(h, shared)))
}

/** Zero-padded museum numbering: 0 → "01". */
export function museumNum(index: number): string {
  return String(index + 1).padStart(2, '0')
}

/** One hall tile. `shared` holds the title halves that more than one hall begins with. */
function hallTile({ meta, num, due, stopped }: HallOnFloor, shared: Set<string>): HTMLElement {
  const sessionIds = meta.sessions.map(sessionIdFromFile)
  const { done, total } = packCompletion(meta.id, sessionIds)
  const pct = total ? Math.round((done / total) * 100) : 0
  const tone = hallTone(hallCategory(meta))
  const [lead, rest] = splitTitle(meta.title)
  const card = el('a', {
    class: `pack-card hall-tile hall-${tone}`,
    href: href({ name: 'pack', packId: meta.id }),
  }, [
    el('div', { class: 'pack-card-art', 'aria-hidden': 'true' }, [
      el('span', { class: 'hall-no' }, [el('span', { class: 'hall-word' }, ['Hall ']), num]),
      hallEmblem(tone),
    ]),
    el('div', { class: 'pack-card-body' }, [
      el('h3', {}, rest && !shared.has(lead) ? [lead, el('span', { class: 'title-rest' }, [rest])] : [meta.title]),
      el('div', { class: 'pack-progress' }, [
        el('div', {
          class: 'pack-progress-track',
          role: 'progressbar',
          'aria-label': 'Sessions played',
          'aria-valuemin': '0',
          'aria-valuemax': String(total),
          'aria-valuenow': String(done),
          'aria-valuetext': `${done} of ${total} sessions`,
        }, [
          el('div', { class: 'pack-progress-fill', style: `width:${pct}%` }),
        ]),
        el('span', { class: 'muted small' }, [`${done}/${total}`]),
      ]),
      ...(due || stopped
        ? [el('p', { class: 'tile-note' }, [
            ...(due ? [el('span', { class: 'due-pill' }, [`${due} due`]), ' '] : []),
            ...(stopped ? [el('b', {}, ['you stopped here'])] : []),
          ])]
        : []),
    ]),
  ])
  attachTilt(card)
  return card
}
