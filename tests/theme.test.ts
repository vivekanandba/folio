// The museum by day (specs/016 behaviour 9): the device's setting decides
// until the learner chooses; their choice is remembered.

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import vm from 'node:vm'
import { installDomStub } from './support/dom-stub.ts'
import { installModuleHooks } from './support/module-hooks.mjs'

installModuleHooks()
const { document } = installDomStub()

const theme = await import('../src/theme.ts')
const storage = () => (globalThis as unknown as { localStorage: Storage }).localStorage
const root = () => (document as unknown as { documentElement: { getAttribute(k: string): string | null } }).documentElement

test('with no choice made, the device decides', () => {
  assert.equal(theme.resolveTheme(null, true), 'day')
  assert.equal(theme.resolveTheme(null, false), 'night')
})

test('a choice made overrides the device, either way', () => {
  assert.equal(theme.resolveTheme('night', true), 'night')
  assert.equal(theme.resolveTheme('day', false), 'day')
})

test('a stored value that is not a theme is ignored, not trusted', () => {
  assert.equal(theme.resolveTheme('sepia', true), 'day')
  assert.equal(theme.resolveTheme('', false), 'night')
})

test('applying a theme sets data-theme on the document', () => {
  theme.applyTheme('day')
  assert.equal(root().getAttribute('data-theme'), 'day')
  theme.applyTheme('night')
  assert.equal(root().getAttribute('data-theme'), 'night')
})

test('the switch flips the theme and remembers the choice', () => {
  storage().clear()
  theme.applyTheme('night')
  assert.equal(theme.toggleTheme(), 'day')
  assert.equal(root().getAttribute('data-theme'), 'day')
  assert.equal(storage().getItem(theme.THEME_KEY), 'day')
  assert.equal(theme.toggleTheme(), 'night')
  assert.equal(storage().getItem(theme.THEME_KEY), 'night')
  storage().clear()
})

test('the boot script in index.html follows the same rule as the module, in every case', () => {
  // Two copies of one rule are the defect CON-COV-003 warns about. The boot
  // script must exist (to avoid a flash of the wrong theme before the app's
  // module runs), so it is executed here against the module, case by case.
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8')
  const m = html.match(/<script>([\s\S]*?)<\/script>/)
  assert.ok(m, 'index.html has an inline boot script')
  for (const stored of [null, 'day', 'night', 'sepia']) {
    for (const light of [true, false]) {
      const attrs: Record<string, string> = {}
      const metas: Record<string, string> = {}
      const meta = (name: string) => ({ setAttribute: (_k: string, v: string) => { metas[name] = v } })
      const ctx: Record<string, unknown> = {
        localStorage: { getItem: (k: string) => (k === theme.THEME_KEY ? stored : null) },
        matchMedia: (q: string) => ({ matches: q.includes('light') ? light : !light }),
        document: {
          documentElement: { setAttribute: (k: string, v: string) => { attrs[k] = v } },
          querySelector: (sel: string) => meta(/theme-color/.test(sel) ? 'theme-color' : 'status'),
        },
      }
      ctx.window = ctx
      vm.runInNewContext(m[1], ctx)
      const want = theme.resolveTheme(stored, light)
      assert.equal(attrs['data-theme'], want, `stored=${stored} light=${light}`)
      assert.equal(metas['theme-color'], theme.CHROME[want], `theme-color, stored=${stored} light=${light}`)
      assert.equal(metas.status, theme.IOS_STATUS[want], `iOS status bar, stored=${stored} light=${light}`)
    }
  }
})

test('the boot script survives storage that throws (private mode)', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8')
  const m = html.match(/<script>([\s\S]*?)<\/script>/)!
  const attrs: Record<string, string> = {}
  const ctx: Record<string, unknown> = {
    localStorage: { getItem: () => { throw new Error('denied') } },
    matchMedia: () => ({ matches: true }),
    document: { documentElement: { setAttribute: (k: string, v: string) => { attrs[k] = v } }, querySelector: () => null },
  }
  ctx.window = ctx
  vm.runInNewContext(m[1], ctx)
  assert.equal(attrs['data-theme'], 'day', 'falls back to the device')
})

test('the boot script without matchMedia (an old browser) chooses night and does not throw', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8')
  const m = html.match(/<script>([\s\S]*?)<\/script>/)!
  const attrs: Record<string, string> = {}
  const ctx: Record<string, unknown> = {
    localStorage: { getItem: () => null },
    document: { documentElement: { setAttribute: (k: string, v: string) => { attrs[k] = v } }, querySelector: () => null },
  }
  ctx.window = ctx
  assert.doesNotThrow(() => vm.runInNewContext(m[1], ctx))
  assert.equal(attrs['data-theme'], 'night')
})

test('the switch in the top bar names the thing, says its state, and flips it', () => {
  storage().clear()
  theme.applyTheme('night')
  const btn = theme.themeToggle() as unknown as { getAttribute(k: string): string | null; click(): void; innerHTML: string }
  assert.equal(btn.getAttribute('aria-label'), 'Day theme')
  assert.equal(btn.getAttribute('aria-pressed'), 'false')
  btn.click()
  assert.equal(root().getAttribute('data-theme'), 'day')
  assert.equal(btn.getAttribute('aria-pressed'), 'true', 'the button reports the new state')
  assert.match(btn.innerHTML, /<svg/, 'a drawn icon, not an emoji')
  btn.click()
  assert.equal(btn.getAttribute('aria-pressed'), 'false')
  storage().clear()
})

test('the browser chrome (theme-color) follows the theme, so a phone\'s status bar matches', () => {
  const meta = document.createElement('meta') as unknown as { setAttribute(k: string, v: string): void; getAttribute(k: string): string | null }
  meta.setAttribute('name', 'theme-color')
  ;(document as unknown as { head: { append(n: unknown): void } }).head.append(meta)
  const ios = document.createElement('meta') as unknown as { setAttribute(k: string, v: string): void; getAttribute(k: string): string | null }
  ios.setAttribute('name', 'apple-mobile-web-app-status-bar-style')
  ;(document as unknown as { head: { append(n: unknown): void } }).head.append(ios)
  theme.applyTheme('day')
  assert.equal(meta.getAttribute('content'), '#f4f1ea')
  assert.equal(ios.getAttribute('content'), 'default', 'dark status text over the light top bar')
  theme.applyTheme('night')
  assert.equal(meta.getAttribute('content'), '#141210')
})

test('a choice made this session is known even if storage would not keep it', () => {
  storage().clear()
  theme.applyTheme('night')
  theme.toggleTheme()
  assert.equal(theme.choseThisSession(), true)
  storage().clear()
})
