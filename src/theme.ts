// The museum by day (specs/016): the device's setting decides until the
// learner chooses, and the choice is remembered. index.html carries a boot
// copy of resolveTheme so the first paint is already right; tests/theme.test.ts
// runs it against this one, case by case, so the two cannot drift.

export type Theme = 'day' | 'night'
export const THEME_KEY = 'folio-theme'

export function resolveTheme(stored: string | null, prefersLight: boolean): Theme {
  if (stored === 'day' || stored === 'night') return stored
  return prefersLight ? 'day' : 'night'
}

export function currentTheme(): Theme {
  return document.documentElement.getAttribute('data-theme') === 'day' ? 'day' : 'night'
}

/** The wall colour of each theme, for the browser's own chrome (a phone's status bar). */
export const CHROME: Record<Theme, string> = { day: '#f4f1ea', night: '#141210' }
/** iOS home-screen apps: light status text over night, dark text over day. */
export const IOS_STATUS: Record<Theme, string> = { day: 'default', night: 'black-translucent' }

export function applyTheme(theme: Theme): void {
  document.documentElement.setAttribute('data-theme', theme)
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', CHROME[theme])
  document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]')?.setAttribute('content', IOS_STATUS[theme])
}

/** Whether the learner has chosen this session — remembered even where storage is not. */
let chosen = false
export function choseThisSession(): boolean {
  return chosen
}

/** Flip and remember. Storage may be unavailable (private mode): the flip still happens. */
export function toggleTheme(): Theme {
  const next: Theme = currentTheme() === 'day' ? 'night' : 'day'
  chosen = true
  applyTheme(next)
  try {
    localStorage.setItem(THEME_KEY, next)
  } catch {
    /* not remembered this time; the page still changes */
  }
  return next
}

const SUN = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>'
const MOON = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>'

/**
 * The top-bar switch. Its NAME is the thing ("Day theme") and aria-pressed its
 * state — the same pattern as the sound switch, for the same reason: naming a
 * toggle after its action while also pressing it says the opposite of the truth.
 */
export function themeToggle(): HTMLButtonElement {
  const btn = document.createElement('button')
  btn.type = 'button'
  btn.className = 'theme-toggle'
  btn.setAttribute('aria-label', 'Day theme')
  const paint = (): void => {
    const day = currentTheme() === 'day'
    btn.setAttribute('aria-pressed', day ? 'true' : 'false')
    btn.setAttribute('title', day ? 'Switch to the night gallery' : 'Switch to the museum by day')
    btn.innerHTML = day ? SUN : MOON
  }
  btn.addEventListener('click', () => {
    toggleTheme()
    paint()
  })
  paint()
  return btn
}
