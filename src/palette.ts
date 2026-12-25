import { liveAnnounce, setLiveRegion } from './a11y'
import { loadSearchNotes } from './content'
import { navigate } from './router'
import { buildIndex, hasSessions, query, withNotes, type SearchDoc } from './search'

/**
 * Command palette over the search index. Uses a native <dialog> for free focus-trapping,
 * Esc-to-close, and an inert background. Returns an `open()` to wire to a button/shortcut.
 */
export function initPalette(): { open: () => Promise<void> } {
  const dialog = document.createElement('dialog')
  dialog.className = 'cmdk'

  const box = document.createElement('div')
  box.className = 'cmdk-box'

  const input = document.createElement('input')
  input.className = 'cmdk-input'
  input.type = 'text'
  input.placeholder = 'Search packs, concepts, sessions…'
  input.setAttribute('role', 'combobox')
  input.setAttribute('aria-expanded', 'true')
  input.setAttribute('aria-controls', 'cmdk-list')
  input.setAttribute('aria-autocomplete', 'list')
  input.setAttribute('aria-label', 'Search')

  const list = document.createElement('ul')
  list.className = 'cmdk-list'
  list.id = 'cmdk-list'
  list.setAttribute('role', 'listbox')

  // The page's own live region is inert while the dialog is open.
  const spoken = document.createElement('div')
  spoken.className = 'sr-only'
  spoken.setAttribute('role', 'status')
  spoken.setAttribute('aria-live', 'polite')

  box.append(input, list, spoken)
  dialog.append(box)
  document.body.append(dialog)

  /**
   * What there is to search yet: the titles, and the text of the notes. Held
   * as STATE, not written straight into the list, because the input listener
   * is still live while a message is on screen: the first character the
   * reader types calls render(), which replaced the explanation with "No
   * matches" — landing them in exactly the blank-looking list the message
   * exists to prevent.
   */
  type Load = 'loading' | 'ready' | 'failed'
  let titles: Load = 'loading'
  let notes: Load = 'loading'
  /** Said in place of results. */
  const nothing = (): string => {
    if (titles === 'failed') return 'The index could not be loaded. Close and open again to retry.'
    if (titles === 'loading' || notes === 'loading') return 'Loading…'
    if (notes === 'failed') return 'No matches in titles. The notes could not be loaded.'
    return 'No matches'
  }
  let docs: SearchDoc[] = []
  let results: SearchDoc[] = []
  let active = 0
  /** The learner chose the active item. The first one is active before that. */
  let picked = false

  const syncActive = () => {
    ;[...list.children].forEach((c, i) => {
      c.classList.toggle('active', i === active)
      c.setAttribute('aria-selected', String(i === active))
    })
    input.setAttribute('aria-activedescendant', results.length ? `cmdk-opt-${active}` : '')
    ;(list.children[active] as HTMLElement | undefined)?.scrollIntoView({ block: 'nearest' })
  }

  const render = () => {
    list.replaceChildren()
    if (!results.length) {
      input.setAttribute('aria-activedescendant', '')
      const li = document.createElement('li')
      li.className = 'cmdk-empty'
      li.textContent = nothing()
      list.append(li)
      return
    }
    results.forEach((d, i) => {
      const li = document.createElement('li')
      li.className = 'cmdk-item'
      li.id = `cmdk-opt-${i}`
      li.setAttribute('role', 'option')
      const type = document.createElement('span')
      type.className = `cmdk-type type-${d.type}`
      type.textContent = d.type
      const title = document.createElement('span')
      title.className = 'cmdk-title'
      title.textContent = d.title
      const sub = document.createElement('span')
      sub.className = 'cmdk-sub'
      sub.textContent = d.subtitle
      li.append(type, title, sub)
      if (d.snippet) {
        const snip = document.createElement('span')
        snip.className = 'cmdk-snippet'
        snip.textContent = d.snippet
        li.append(snip)
      }
      li.addEventListener('click', () => choose(i))
      li.addEventListener('mousemove', () => {
        if (active !== i) {
          active = i
          picked = true
          syncActive()
        }
      })
      list.append(li)
    })
    syncActive()
  }

  // Announced once the typing pauses, and only when there is something new to say.
  let timer = 0
  let said = ''
  const announce = () => {
    window.clearTimeout(timer)
    if (!dialog.open) return // closed while loading: the page has its region back
    timer = window.setTimeout(() => {
      const typed = input.value.trim()
      const n = results.length
      const count = n === 20 ? 'First 20 results' : n === 1 ? '1 result' : `${n} results`
      // With nothing typed the list is a sample, not an answer.
      const message = !n ? nothing() : typed ? count : ''
      if (!message || `${typed} ${message}` === said) return
      said = `${typed} ${message}`
      liveAnnounce(message)
    }, 500)
  }

  const search = (): SearchDoc[] =>
    // Empty until there is an index, so Enter cannot open a result of the last search.
    titles === 'ready' ? query(docs, input.value, notes !== 'loading') : []

  const refresh = () => {
    results = search()
    active = 0
    picked = false
    render()
    announce()
  }

  /** More has loaded: show it, and leave the learner on the item they went to. */
  const update = () => {
    const chosen = picked ? results[active] : undefined
    results = search()
    active = 0
    if (chosen) {
      active = results.findIndex((d) => d.href === chosen.href)
      if (active < 0) {
        // Pushed off the end by better matches. It stays, as the last one.
        results = [...results.slice(0, 19), chosen]
        active = results.length - 1
      }
    }
    render()
    announce()
  }

  let pageRegion: HTMLElement | null = null
  const released = () => {
    if (dialog.open) return // the browser reports a close late: it is open again
    window.clearTimeout(timer)
    if (pageRegion) setLiveRegion(pageRegion)
    pageRegion = null
  }
  dialog.addEventListener('close', released) // Escape closes it without calling close()

  const close = () => {
    if (!dialog.open) return
    dialog.close()
    released()
  }

  const choose = (i: number) => {
    const d = results[i]
    if (!d) return
    close()
    navigate(d.route)
  }

  input.addEventListener('input', refresh)
  input.addEventListener('keydown', (e) => {
    if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) picked = true
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      active = Math.min(active + 1, results.length - 1)
      syncActive()
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      active = Math.max(active - 1, 0)
      syncActive()
    } else if (e.key === 'Enter') {
      e.preventDefault()
      choose(active)
    } else if (e.key === 'Home') {
      e.preventDefault()
      active = 0
      syncActive()
    } else if (e.key === 'End') {
      e.preventDefault()
      active = results.length - 1
      syncActive()
    }
  })
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) close()
  })

  const open = async () => {
    if (dialog.open) return
    dialog.showModal()
    input.value = ''
    said = ''
    pageRegion = setLiveRegion(spoken)
    // Before the wait: the learner types while the index loads.
    input.focus()
    // Opened before without the sessions' names (offline, perhaps): ask again.
    if (titles === 'ready' && !hasSessions(docs)) titles = notes = 'loading'
    if (titles !== 'ready') titles = 'loading'
    if (notes !== 'ready') notes = 'loading'
    refresh()
    // Both states keep what is loaded, and ask again for what failed. If the
    // palette was closed and opened again meanwhile, both opens wait for the
    // same requests and end in the same state, with whatever is typed by then.
    if (notes !== 'ready') loadSearchNotes().catch(() => {}) // beside the index, not after it
    if (titles !== 'ready') {
      try {
        const built = await buildIndex()
        if (notes !== 'ready') docs = built // not over a copy that has the notes
        titles = 'ready'
      } catch {
        // Say so, rather than showing an empty list that looks like "no
        // matches for a query you have not typed yet". The index can be
        // rebuilt — buildIndex does not keep the failure — so this is worth
        // retrying rather than reporting as fatal.
        titles = 'failed'
      }
      update()
    }
    if (titles !== 'ready' || notes === 'ready') return
    try {
      docs = await withNotes(docs)
      notes = 'ready'
    } catch {
      notes = 'failed'
    }
    update()
  }

  return { open }
}
