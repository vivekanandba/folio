// Navigation under the thumb (specs/016). On a phone this is a bar along the
// bottom of the screen; on a wide screen the same links sit in the top bar.
// One element either way — style.css moves it, so there is one set of links
// for a screen reader, not two.

import { el } from './dom'
import { href, type Route } from './router'

type TabName = 'today' | 'hub' | 'floor' | 'report'

const TABS: { name: TabName; label: string }[] = [
  { name: 'today', label: 'Today' },
  { name: 'hub', label: 'Halls' },
  { name: 'floor', label: 'Floor' },
  { name: 'report', label: 'Report' },
]

/** Which tab a route lives under. A hall and its concepts are still the halls. */
function tabFor(route: Route): TabName | null {
  switch (route.name) {
    case 'today':
    case 'hub':
    case 'floor':
    case 'report':
      return route.name
    case 'review':
      return 'today'
    case 'pack':
    case 'concept':
      return 'hub'
    case 'session':
    case 'notfound':
      return null
  }
}

export function tabBar(): HTMLElement {
  return el('nav', { class: 'tabbar', 'aria-label': 'Main' },
    TABS.map((t) => el('a', { class: `tab tab-${t.name}`, href: href({ name: t.name }), 'data-tab': t.name }, [t.label])),
  )
}

/** Mark the current tab. A session has the screen to itself, so the bar steps aside. */
export function paintTabs(nav: HTMLElement, route: Route): void {
  const on = tabFor(route)
  nav.hidden = route.name === 'session'
  for (const a of nav.querySelectorAll<HTMLElement>('a')) {
    if (a.getAttribute('data-tab') === on) a.setAttribute('aria-current', 'page')
    else a.removeAttribute('aria-current')
  }
}
