// Navigation under the thumb (specs/016 behaviour 2).

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { installDomStub } from './support/dom-stub.ts'
import { installModuleHooks } from './support/module-hooks.mjs'

installModuleHooks()
installDomStub()

const { tabBar, paintTabs } = await import('../src/tabbar.ts')
const { href } = await import('../src/router.ts')
type Route = Parameters<typeof paintTabs>[1]

type Link = { textContent: string; getAttribute(k: string): string | null }
type Nav = { hidden: boolean; getAttribute(k: string): string | null; querySelectorAll(s: string): Link[] }

const current = (nav: Nav): string[] =>
  nav.querySelectorAll('a').filter((a) => a.getAttribute('aria-current') === 'page').map((a) => a.textContent)

test('four destinations, in thumb order, each a real route', () => {
  const nav = tabBar() as unknown as Nav
  assert.equal(nav.getAttribute('aria-label'), 'Main')
  const links = nav.querySelectorAll('a')
  assert.deepEqual(links.map((a) => a.textContent), ['Today', 'Halls', 'Floor', 'Report'])
  assert.deepEqual(
    links.map((a) => a.getAttribute('href')),
    [href({ name: 'today' }), href({ name: 'hub' }), href({ name: 'floor' }), href({ name: 'report' })],
  )
})

test('exactly one tab is current on each top-level route', () => {
  const nav = tabBar() as unknown as Nav
  const cases: [Route, string][] = [
    [{ name: 'today' }, 'Today'],
    [{ name: 'hub' }, 'Halls'],
    [{ name: 'floor' }, 'Floor'],
    [{ name: 'report' }, 'Report'],
    // The review is reached from Today, and belongs to it.
    [{ name: 'review' }, 'Today'],
  ]
  for (const [route, label] of cases) {
    paintTabs(nav as never, route)
    assert.deepEqual(current(nav), [label], `${route.name}`)
    assert.equal(nav.hidden, false, `${route.name}: the bar is shown`)
  }
})

test('inside a hall, Halls stays lit — you are still in the halls', () => {
  const nav = tabBar() as unknown as Nav
  paintTabs(nav as never, { name: 'pack', packId: 'p' })
  assert.deepEqual(current(nav), ['Halls'])
  paintTabs(nav as never, { name: 'concept', packId: 'p', conceptId: 'c' })
  assert.deepEqual(current(nav), ['Halls'])
})

test('during a session the bar steps aside, and nothing is marked current', () => {
  const nav = tabBar() as unknown as Nav
  paintTabs(nav as never, { name: 'hub' })
  paintTabs(nav as never, { name: 'session', packId: 'p', sessionId: 's' })
  assert.equal(nav.hidden, true)
  assert.deepEqual(current(nav), [], 'a stale highlight from the previous page is cleared')
  // And it comes back.
  paintTabs(nav as never, { name: 'report' })
  assert.equal(nav.hidden, false)
  assert.deepEqual(current(nav), ['Report'])
})

test('a page that does not exist marks nothing', () => {
  const nav = tabBar() as unknown as Nav
  paintTabs(nav as never, { name: 'floor' })
  paintTabs(nav as never, { name: 'notfound' })
  assert.deepEqual(current(nav), [])
  assert.equal(nav.hidden, false, 'the way out of a dead end stays on screen')
})
