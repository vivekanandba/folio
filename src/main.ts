import './style.css'
import { liveAnnounce, setLiveRegion } from './a11y'
import { loadingLine } from './curator'
import { settleOldWalkthroughs } from './learn'
import { el } from './dom'
import { adoptStoredPreference, cue, feedbackEnabled, FEEDBACK_KEY, setFeedbackEnabled } from './feedback'
import { initPalette } from './palette'
import { onRoute, takeOpened, type Route } from './router'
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

/** The element that shows floors, while it is on the page. */
let floorsRoot: HTMLElement | null = null
/** Aborted when the learner goes on to the next page. */
let current = new AbortController()

/** Fill `root` with the page. It may be long done with, or off the page, when this ends. */
async function draw(root: HTMLElement, route: Route, signal: AbortSignal): Promise<void> {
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
        await renderReview(root, signal)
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
        await renderSession(root, route.packId, route.sessionId, false, signal)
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
}

/** A page that takes longer than this shows that it is loading. */
const PATIENCE = 400

// The page before stays, and works, until the next one is ready: a link tapped
// meanwhile is simply the next navigation, and the last one wins. Every page is
// drawn in an element of its own, so one the learner did not wait for finishes
// out of sight and never sets the title, moves the focus or speaks. The new page
// fades in by its stylesheet (.main). This was a view transition: it laid a
// picture over the whole page, and the browser took no press until it was gone.
onRoute(async (route) => {
  current.abort()
  current = new AbortController()
  const { signal } = current
  const opened = takeOpened()
  const toFloors = route.name === 'halls' || route.name === 'map'
  // From floor to floor the element stays too, and the control that was used
  // keeps the focus (specs/048).
  const between = toFloors && main === floorsRoot
  const keep = between ? document.activeElement?.closest('[data-keep]')?.getAttribute('data-keep') : null
  const show = (): void => {
    paintTabs(tabs, route)
    shell.classList.toggle('in-session', route.name === 'session')
    shell.classList.toggle('on-floors', toFloors)
    // A page opened by a link starts at its top. Without this, the link at the
    // foot of a finished session opened the next one with its heading out of
    // sight. Back and Forward keep the place the browser gives them.
    if (opened) window.scrollTo(0, 0)
  }
  if (between) {
    await draw(main, route, signal)
    if (signal.aborted) return
    show()
  } else {
    const next = freshMain()
    next.append(el('p', { class: 'muted', role: 'status' }, [loadingLine(route.name)]))
    const ready = draw(next, route, signal)
    // The first page has nothing before it to keep.
    if (main.childNodes.length) await Promise.race([ready, new Promise((go) => { setTimeout(go, PATIENCE) })])
    if (signal.aborted) return
    main.replaceWith(next)
    main = next
    floorsRoot = toFloors ? next : null
    show()
    await ready
    if (signal.aborted) return
    paintTabs(tabs, route) // the floor now shown is where the Floors tab leads
  }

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
