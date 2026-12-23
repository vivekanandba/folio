export type Route =
  | { name: 'hub' }
  | { name: 'today' }
  | { name: 'review' }
  | { name: 'floor' }
  | { name: 'report' }
  | { name: 'pack'; packId: string }
  | { name: 'concept'; packId: string; conceptId: string }
  | { name: 'session'; packId: string; sessionId: string }
  | { name: 'notfound' }

export function parseHash(): Route {
  const raw = location.hash.replace(/^#\/?/, '')
  const parts = raw.split('/').filter(Boolean)
  // Today is the front door (specs/016); the constellation floor has its own
  // address, and the halls (browse view) live at #/halls.
  if (parts.length === 0) return { name: 'today' }
  if (parts[0] === 'halls') return { name: 'hub' }
  // #/today was the review's address before Today became the front door. It
  // stays: an installed PWA's shortcut and any bookmark still point at it.
  if (parts[0] === 'review' || parts[0] === 'today') return { name: 'review' }
  if (parts[0] === 'floor') return { name: 'floor' }
  if (parts[0] === 'report') return { name: 'report' }
  if (parts[0] === 'pack' && parts[1]) {
    if (parts[2] === 'concept' && parts[3]) {
      return { name: 'concept', packId: parts[1], conceptId: parts[3] }
    }
    if (parts[2] === 'session' && parts[3]) {
      return { name: 'session', packId: parts[1], sessionId: parts[3] }
    }
    return { name: 'pack', packId: parts[1] }
  }
  return { name: 'notfound' }
}

export function href(route: Route): string {
  switch (route.name) {
    case 'hub':
      return '#/halls'
    case 'today':
      return '#/'
    case 'review':
      return '#/review'
    case 'floor':
      return '#/floor'
    case 'report':
      return '#/report'
    case 'pack':
      return `#/pack/${route.packId}`
    case 'concept':
      return `#/pack/${route.packId}/concept/${route.conceptId}`
    case 'session':
      return `#/pack/${route.packId}/session/${route.sessionId}`
    case 'notfound':
      return '#/'
  }
}

/**
 * Did the learner open the page being shown, by a link or the palette, rather
 * than come back to it with Back or Forward? The hashchange event cannot tell.
 * Marking history entries with replaceState could, but it made the browser stop
 * answering a later navigation while offline (9 of 12 runs, 2026-12-23), so the
 * click is remembered instead and the history is left alone.
 */
let opened = false
export function takeOpened(): boolean {
  const was = opened
  opened = false
  return was
}

/** A plain click on a link to another page of the app. */
function noteLink(e: MouseEvent): void {
  if (e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return
  const link = (e.target as Element | null)?.closest?.('a[href^="#/"]')
  // A link to the page it is on changes nothing, and must not count for later.
  if (link && !link.getAttribute('target') && link.getAttribute('href') !== location.hash) opened = true
}

export function navigate(route: Route): void {
  const to = href(route)
  if (to !== location.hash) opened = true
  location.hash = to.slice(1)
}

export function onRoute(handler: (route: Route) => void): () => void {
  const run = () => handler(parseHash())
  window.addEventListener('hashchange', run)
  document.addEventListener('click', noteLink)
  run()
  return () => {
    window.removeEventListener('hashchange', run)
    document.removeEventListener('click', noteLink)
  }
}
