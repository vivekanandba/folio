import './style.css'
import { liveAnnounce, setLiveRegion } from './a11y'
import { loadingLine } from './curator'
import { settleOldWalkthroughs } from './learn'
import { el } from './dom'
import { adoptStoredPreference, cue, feedbackEnabled, FEEDBACK_KEY, setFeedbackEnabled } from './feedback'
import { initPalette } from './palette'
import { onRoute, takeOpened } from './router'
import { paintTabs, tabBar } from './tabbar'
import { applyTheme, choseThisSession, currentTheme, resolveTheme, THEME_KEY, themeToggle } from './theme'
import { renderConcept } from './pages/concept'
import { renderFloors } from './pages/floors'
import { renderReport } from './pages/report'
import { renderPack } from './pages/pack'
import { renderReview } from './pages/review'
import { renderToday } from './pages/today'
import { renderSession } from './pages/session'

const app = document.querySelector<HTMLDivElement>('#app')
if (!app) throw new Error('#app missing')

const palette = initPalette()

const searchBtn = el('button', { class: 'topbar-search', type: 'button', 'aria-label': 'Search (Ctrl/⌘ K)' }, [
  el('span', { 'aria-hidden': 'true' }, ['⌕ Search']),
  el('kbd', {}, ['⌘K']),
])
searchBtn.addEventListener('click', () => palette.open())

// The museum's voice, and the one control that silences it. Sound and
// haptics share a single switch: someone reaching for it wants quiet, not a
// mixing desk.
const SPEAKER_ON = '\u{1F50A}'
const SPEAKER_OFF = '\u{1F507}'
const soundBtn = el('button', { class: 'topbar-sound', type: 'button' })
function paintSoundBtn(): void {
  const on = feedbackEnabled()
  // A toggle's NAME must be the thing, and aria-pressed the state. Naming it
  // after the action ("Sound on — mute") while also setting aria-pressed=true
  // makes a screen reader say the mute control is pressed while sound is on —
  // the opposite of the truth.
  soundBtn.setAttribute('aria-pressed', on ? 'true' : 'false')
  soundBtn.setAttribute('aria-label', 'Sound and haptics')
  soundBtn.setAttribute('title', on ? 'Mute sound and haptics' : 'Unmute sound and haptics')
  soundBtn.classList.toggle('is-muted', !on)
  soundBtn.replaceChildren(el('span', { 'aria-hidden': 'true' }, [on ? SPEAKER_ON : SPEAKER_OFF]))
}
soundBtn.addEventListener('click', () => {
  const next = !feedbackEnabled()
  setFeedbackEnabled(next)
  paintSoundBtn()
  // Unmuting answers in its own voice — the click IS the gesture the browser
  // needs before a context may start, so this is also how audio first wakes.
  if (next) cue('reveal')
})
paintSoundBtn()
// feedbackEnabled() reads storage first so a change made in another tab is
// honoured. Without this listener the OTHER tab's button would keep showing
// a speaker — and telling a screen reader aria-pressed="true" — while the
// museum was in fact silent. A control that reports the opposite of the
// truth is worse than one that does not update.
window.addEventListener('storage', (e) => {
  if (e.key !== null && e.key !== FEEDBACK_KEY) return
  // Repaint AND act on it: a cross-tab mute that leaves this tab holding an
  // open audio device is silent but still rude to the rest of the system.
  adoptStoredPreference()
  paintSoundBtn()
})

const tabs = tabBar()

// The theme was set before first paint by index.html's boot script; this is
// the switch, and the device following along until a choice is made.
// The boot script chose the theme; this syncs what it could not reach in
// time (the browser's theme-color) and builds the switch.
applyTheme(currentTheme())
let themeBtn = themeToggle()
try {
  const light = matchMedia('(prefers-color-scheme: light)')
  light.addEventListener('change', () => {
    let stored: string | null = null
    try { stored = localStorage.getItem(THEME_KEY) } catch { /* private mode */ }
    // A choice made this session wins even where storage refused to keep it.
    if (stored === null && !choseThisSession()) {
      applyTheme(resolveTheme(null, light.matches))
      const fresh = themeToggle()
      themeBtn.replaceWith(fresh)
      themeBtn = fresh
    }
  })
} catch {
  /* no matchMedia, or no addEventListener on it (Safari before 14): the
     boot script's choice stands, and the switch still works */
}

const skipLink = el('a', { class: 'skip-link', href: '#main' }, ['Skip to content'])
const liveRegion = el('div', { class: 'sr-only', id: 'sr-status', 'aria-live': 'polite', role: 'status' })
setLiveRegion(liveRegion)

function freshMain(): HTMLElement {
  return el('main', { class: 'main', id: 'main', tabindex: '-1' })
}

const shell = el('div', { class: 'app-shell' }, [
  skipLink,
  el('header', { class: 'topbar' }, [
    el('a', { class: 'brand', href: '#/' }, ['Folio']),
    tabs,
    el('div', { class: 'topbar-actions' }, [themeBtn, soundBtn, searchBtn]),
  ]),
  freshMain(),
  el('footer', { class: 'colophon' }, ['Folio · a private museum of things worth remembering']),
  liveRegion,
])
app.append(shell)

let main = shell.querySelector<HTMLElement>('#main')!

skipLink.addEventListener('click', (e) => {
  e.preventDefault()
  main.focus()
})

function notFound(root: HTMLElement): void {
  root.replaceChildren(
    el('div', { class: 'error' }, [
      el('h1', {}, ['Page not found']),
      el('p', {}, ['That link does not point anywhere in Folio.']),
      el('a', { class: 'primary', href: '#/' }, ['Back home']),
    ]),
  )
}

// A page that finishes after the learner has
// moved on must not set the title, move focus or announce itself over the
// page they are on now (review of PR #87).
/** The element that shows floors, while it is on the page. */
let floorsRoot: HTMLElement | null = null
/** Aborted when the learner goes on to the next page. */
let current = new AbortController()

interface Fade {
  ready: Promise<void>
  finished: Promise<void>
  skipTransition: () => void
}
let fading: Fade | null = null

// While one page fades into the next the browser takes no presses: they fall on
// <html>. The tabs, the stairs and the lift are the same on both pages, so a
// press on them ends the fade and counts. Any other is left alone: it may be
// the second of a double tap, on a link that has gone.
// The press counts by when it began: the fade may be over when the finger lifts.
let pressedIn: Fade | null = null
document.addEventListener('pointerdown', () => { pressedIn = fading })
document.addEventListener('click', (e) => {
  const fade = pressedIn
  if (!fade || e.target !== document.documentElement) return
  // By place, because during the fade the browser finds nothing there but <html>.
  const onBar = [...document.querySelectorAll('.tabbar, .floorbar')].some((bar) => {
    const r = bar.getBoundingClientRect()
    return e.clientX >= r.left && e.clientX < r.right && e.clientY >= r.top && e.clientY < r.bottom
  })
  if (!onBar) return
  fade.skipTransition()
  void fade.finished.catch(() => {}).then(() => {
    document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('.tabbar a, .floorbar a, .floorbar button')?.click()
  })
})

onRoute(async (route) => {
  current.abort()
  current = new AbortController()
  const { signal } = current
  const opened = takeOpened()
  paintTabs(tabs, route)
  shell.classList.toggle('in-session', route.name === 'session')
  const toFloors = route.name === 'halls' || route.name === 'map'
  shell.classList.toggle('on-floors', toFloors)
  // From floor to floor the page stays until the next one is ready, and the
  // control that was used keeps the focus (specs/048).
  const between = toFloors && main === floorsRoot
  const keep = between ? document.activeElement?.closest('[data-keep]')?.getAttribute('data-keep') : null
  const render = async (): Promise<void> => {
    if (signal.aborted) return
    // Every page is drawn in an element of its own. One that is still loading
    // when the learner goes on then finishes out of sight, whatever it waits
    // for. Between two floors the element stays, so there the page has to look
    // at the signal.
    if (!between) {
      const next = freshMain()
      next.append(el('p', { class: 'muted', role: 'status' }, [loadingLine(route.name)]))
      main.replaceWith(next)
      main = next
      floorsRoot = toFloors ? next : null
    }
    const root = main
    try {
      await settleOldWalkthroughs() // before any page says what is due
      if (signal.aborted) return // the page is not wanted any more
      switch (route.name) {
        case 'halls':
        case 'map':
          await renderFloors(root, route, signal)
          break
        case 'today':
          await renderToday(root)
          break
        case 'review':
          await renderReview(root)
          break
        case 'report':
          await renderReport(root)
          break
        case 'pack':
          await renderPack(root, route.packId)
          break
        case 'concept':
          await renderConcept(root, route.packId, route.conceptId)
          break
        case 'session':
          await renderSession(root, route.packId, route.sessionId)
          break
        case 'notfound':
          notFound(root)
          break
      }
    } catch (err) {
      if (signal.aborted) return
      root.replaceChildren(
        el('div', { class: 'error' }, [
          el('h1', {}, ['Something broke']),
          el('p', {}, [err instanceof Error ? err.message : String(err)]),
          el('a', { href: '#/' }, ['Back home']),
        ]),
      )
    }
    // A page opened by a link starts at its top. Without this, the link at the
    // foot of a finished session opened the next one with its heading out of
    // sight. Back and Forward keep the place the browser gives them.
    if (opened && !signal.aborted) window.scrollTo(0, 0)
  }

  // Cross-fade page changes via the View Transitions API where available
  // (progressive enhancement; skipped under reduced motion). Not from floor to
  // floor: the picture it lays over the page swallowed the next tap on the
  // stairs, and floors have a slide of their own.
  const doc = document as Document & { startViewTransition?: (cb: () => Promise<void>) => Fade }
  if (!between && doc.startViewTransition && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const fade = doc.startViewTransition(() => render())
    fading = fade
    fade.ready.catch(() => {}) // skipped, because the learner went on already
    await fade.finished.catch(() => {})
    if (fading === fade) fading = null
  } else {
    await render()
  }

  if (signal.aborted) return
  paintTabs(tabs, route) // the floor now shown is where the Floors tab leads

  // Central focus + document.title management on every route change.
  const heading = main.querySelector('h1')
  const title = heading?.textContent?.trim()
  document.title = title ? `${title} · Folio` : 'Folio'
  // preventScroll, because #main starts below the sticky topbar and is taller
  // than the viewport: focusing it aligns its top edge to the scrollport and
  // jumps the page ~68px on EVERY route change. Moving focus is for screen
  // readers and the keyboard; it is not a request to scroll, and a learner
  // who has just clicked a link should land at the top of what they chose.
  //
  // This was found as 8.55% of intermittent screenshot drift and first
  // "fixed" by pinning the scroll in the capture harness — which hid it from
  // the gate while leaving every real navigation jumping, and made the
  // baselines encode a framing no user ever sees. The harness pin stays as
  // belt-and-braces; this is the cause.
  // At the top or the bottom there are no more stairs that way: the lift has it.
  // The building is on the page twice, and only one is to be seen.
  const seen = (sel: string): HTMLElement | undefined =>
    [...main.querySelectorAll<HTMLElement>(sel)].find((node) => node.getClientRects().length > 0)
  const kept = keep ? seen(`[data-keep="${keep}"]`) ?? seen('.lift-btn') : undefined
  // A lift called on the way here is open, and has put the focus on its own row.
  if (!main.querySelector('dialog[open]')) (kept ?? main).focus({ preventScroll: true })
  if (title) liveAnnounce(`${title} loaded`)
})

// The pocket museum: after one online visit, everything works offline.
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {
      /* offline support is progressive — never block the app on it */
    })
  })
}

// Global shortcuts: Cmd/Ctrl+K, or "/" when not typing in a field.
window.addEventListener('keydown', (e) => {
  const target = e.target as HTMLElement | null
  const typing =
    !!target &&
    (target.tagName === 'INPUT' ||
      target.tagName === 'TEXTAREA' ||
      target.isContentEditable)
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault()
    palette.open()
  } else if (e.key === '/' && !typing) {
    e.preventDefault()
    palette.open()
  }
})
