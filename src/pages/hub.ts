import { loadCatalog, loadPackMeta } from '../content'
import { loadingLine } from '../curator'
import { el } from '../dom'
import { hallCategory, hallEmblem, hallTone } from '../halls'
import { attachTilt } from '../tilt'
import type { FolioPackMeta } from '../types'
import { packCompletion } from '../progress'
import { href } from '../router'

/** "RAG — Retrieval You Can Trust" → ["RAG", " — Retrieval You Can Trust"]. */
export function splitTitle(title: string): [string, string] {
  const at = title.indexOf(' — ')
  return at < 0 ? [title, ''] : [title.slice(0, at), title.slice(at)]
}

function sessionIdFromFile(file: string): string {
  return file.replace(/\.json$/, '').replace(/^\d+-/, '')
}

// The halls page is the halls (specs/016): compact tiles grouped by subject,
// so all fifteen fit in a few phone screens. What is due and where the learner
// stopped live on Today, the front door.
export async function renderHub(root: HTMLElement): Promise<void> {
  root.replaceChildren(el('p', { class: 'muted' }, [loadingLine('hub')]))
  const catalog = await loadCatalog()
  const metas = await Promise.all(catalog.packs.map((ref) => loadPackMeta(ref.path)))

  // Group packs by category, preserving catalog order of first appearance.
  const groups: { category: string; metas: typeof metas }[] = []
  for (const meta of metas) {
    const category = hallCategory(meta)
    let group = groups.find((g) => g.category === category)
    if (!group) {
      group = { category, metas: [] }
      groups.push(group)
    }
    group.metas.push(meta)
  }

  // A phone tile has room for a title's first half. That half must still say
  // which hall it is: the three "Mutual Fund Insight" halls keep their months.
  const leads = metas.map((m) => splitTitle(m.title)[0])
  const shared = new Set(leads.filter((lead, i) => leads.indexOf(lead) !== i))

  const sections = el('div', { class: 'cat-sections' })
  for (const group of groups) {
    const grid = el('div', { class: 'pack-grid hall-grid' }, group.metas.map((m) => packCard(m, metas.indexOf(m), shared)))
    sections.append(
      el('section', { class: `cat-section hall-${hallTone(group.category)}`, 'data-cat': group.category }, [
        el('h2', { class: 'cat-heading' }, [
          group.category,
          el('span', { class: 'cat-count' }, [String(group.metas.length)]),
        ]),
        grid,
      ]),
    )
  }

  // Filter chips — "All" plus one per category, each wearing its subject's
  // colour so the row doubles as the key. Clicking shows only matching sections.
  const chipRow = el('div', { class: 'cat-filter', role: 'group', 'aria-label': 'Filter halls by subject' })
  const chipDefs = [{ label: 'All', cat: 'all' }, ...groups.map((g) => ({ label: g.category, cat: g.category }))]
  const chips = chipDefs.map(({ label, cat }) => {
    const isAll = cat === 'all'
    const btn = el('button', {
      class: `cat-chip${isAll ? ' active' : ` hall-${hallTone(cat)}`}`,
      type: 'button',
      'aria-pressed': isAll ? 'true' : 'false',
      'data-cat': cat,
    }, [label])
    btn.addEventListener('click', () => {
      chips.forEach((c) => {
        const on = c === btn
        c.classList.toggle('active', on)
        c.setAttribute('aria-pressed', on ? 'true' : 'false')
      })
      sections.querySelectorAll<HTMLElement>('.cat-section').forEach((sec) => {
        sec.hidden = cat !== 'all' && sec.getAttribute('data-cat') !== cat
      })
    })
    return btn
  })
  chipRow.append(...chips)

  const conceptCount = metas.reduce((n, m) => n + m.concepts.length, 0)
  const sessionCount = metas.reduce((n, m) => n + m.sessions.length, 0)
  const header = el('header', { class: 'page-header compact halls-head' }, [
    el('p', {}, [el('span', { class: 'plaque' }, ['The Folio Museum — open all night'])]),
    el('h1', {}, ['The halls']),
    el('p', { class: 'muted' }, [`${metas.length} halls · ${conceptCount} concepts · ${sessionCount} sessions`]),
  ])

  // Only show the filter row when there's more than one category to filter by.
  root.replaceChildren(header, ...(groups.length > 1 ? [chipRow] : []), sections)
}

/** Zero-padded museum numbering: 0 → "01". */
export function museumNum(index: number): string {
  return String(index + 1).padStart(2, '0')
}

/**
 * One hall tile. `hallIndex` is the catalog position; `shared` holds the title
 * halves that more than one hall begins with.
 */
function packCard(meta: FolioPackMeta, hallIndex: number, shared: Set<string>): HTMLElement {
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
      el('span', { class: 'hall-no' }, [el('span', { class: 'hall-word' }, ['Hall ']), museumNum(hallIndex)]),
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
    ]),
  ])
  attachTilt(card)
  return card
}
