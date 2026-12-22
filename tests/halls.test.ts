// Every hall has a face (specs/016 behaviour 1): one colour and one emblem per
// subject, decided in one place and carried by every page that shows a hall.

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { installDomStub } from './support/dom-stub.ts'
import { installModuleHooks } from './support/module-hooks.mjs'

installModuleHooks()
const { document } = installDomStub()

const PUBLIC = new URL('../public/', import.meta.url).pathname
globalThis.fetch = (async (input: string | URL) => {
  const path = String(input).replace(/^https?:\/\/[^/]+/, '').replace(/^\//, '').split('?')[0]
  try {
    const body = readFileSync(join(PUBLIC, path), 'utf8')
    return { ok: true, status: 200, json: async () => JSON.parse(body), text: async () => body } as Response
  } catch {
    return { ok: false, status: 404, json: async () => ({}), text: async () => '' } as Response
  }
}) as typeof fetch

const halls = await import('../src/halls.ts')
const content = await import('../src/content.ts')
const { renderHub } = await import('../src/pages/hub.ts')
const { renderPack } = await import('../src/pages/pack.ts')

type Node = {
  textContent: string
  tagName: string
  getAttribute(k: string): string | null
  querySelector(s: string): Node | null
  querySelectorAll(s: string): Node[]
}
const root = () => document.createElement('div') as unknown as HTMLElement & Node

test('each subject resolves to its own tone', () => {
  assert.equal(halls.hallTone('Finance'), 'finance')
  assert.equal(halls.hallTone('AI'), 'ai')
  assert.equal(halls.hallTone('Software'), 'software')
  assert.equal(halls.hallTone('Mathematics'), 'math')
})

test('an unknown subject gets the neutral tone, never another subject\'s colour', () => {
  assert.equal(halls.hallTone('Cooking'), 'other')
  assert.equal(halls.hallTone(''), 'other')
  // Case is the author's, not a different subject.
  assert.equal(halls.hallTone('finance'), 'finance')
})

test('a hall\'s category: the declared field, else the subject map, else the subject title-cased', () => {
  assert.equal(halls.hallCategory({ category: 'AI', subject: 'whatever' }), 'AI')
  assert.equal(halls.hallCategory({ subject: 'equity' }), 'Finance')
  assert.equal(halls.hallCategory({ subject: 'system-design' }), 'Software')
  assert.equal(halls.hallCategory({ subject: 'deep_sea-diving' }), 'Deep Sea Diving')
})

test('every hall that ships has a real subject tone, not the fallback', async () => {
  const catalog = await content.loadCatalog()
  for (const ref of catalog.packs) {
    const meta = await content.loadPackMeta(ref.path)
    assert.notEqual(halls.hallTone(halls.hallCategory(meta)), 'other', `${meta.id} has no subject tone`)
  }
})

test('each tone draws a distinct emblem, hidden from assistive tech', () => {
  const seen = new Set<string>()
  for (const tone of halls.HALL_TONES) {
    const svg = halls.hallEmblem(tone) as unknown as Node & { innerHTML: string }
    assert.equal(svg.tagName.toLowerCase(), 'svg')
    assert.equal(svg.getAttribute('aria-hidden'), 'true', `${tone}: decorative — the hall name says it in words`)
    assert.match(svg.getAttribute('class') ?? '', /\bhall-emblem\b/)
    assert.ok(svg.innerHTML.length > 0, `${tone}: the emblem draws something`)
    seen.add(svg.innerHTML)
  }
  assert.equal(seen.size, halls.HALL_TONES.length, 'no two tones share a drawing')
})

test('every hall card carries its tone and emblem, and still says its name', async () => {
  const el = root()
  await renderHub(el)
  const cards = el.querySelectorAll('.pack-card')
  const catalog = await content.loadCatalog()
  assert.equal(cards.length, catalog.packs.length)
  // The page groups halls by subject, so cards are not in catalog order:
  // find each hall's card by its link, not by position.
  for (const ref of catalog.packs) {
    const meta = await content.loadPackMeta(ref.path)
    const card = cards.find((c) => c.getAttribute('href') === `#/pack/${meta.id}`)
    assert.ok(card, `${meta.id}: has a card`)
    const tone = halls.hallTone(halls.hallCategory(meta))
    assert.match(card.getAttribute('class') ?? '', new RegExp(`\\bhall-${tone}\\b`), `${meta.id}: tone class`)
    assert.ok(card.querySelector('.hall-emblem'), `${meta.id}: emblem`)
    assert.ok(card.textContent.includes(meta.title), `${meta.id}: colour never stands alone — the title is there`)
  }
})

test('a hall page header carries the hall\'s tone, emblem and subject in words', async () => {
  const el = root()
  await renderPack(el, 'math-xii-2026')
  const hero = el.querySelector('.pack-hero')
  assert.ok(hero, 'the hall page has its header')
  assert.match(hero.getAttribute('class') ?? '', /\bhall-math\b/)
  assert.ok(hero.querySelector('.hall-emblem'), 'the emblem is in the header')
  const plaque = hero.querySelector('.plaque')
  assert.ok(plaque?.textContent.includes('Mathematics'), 'the plaque names the subject, not only colours it')
})

test('the plaque names the hall\'s category, not its raw subject id', async () => {
  // equity-wi-2026-07 declares subject "equity" under category Finance; the
  // face is Finance's, so the words beside it must say Finance too.
  const el = root()
  await renderPack(el, 'equity-wi-2026-07')
  const hero = el.querySelector('.pack-hero')!
  assert.match(hero.getAttribute('class') ?? '', /\bhall-finance\b/)
  assert.match(hero.querySelector('.plaque')?.textContent ?? '', /— Finance$/)
})

test('the halls page is the halls: compact tiles, each with its progress, and nothing else above them', async () => {
  const el = root()
  await renderHub(el)
  // Nothing above the tiles but the heading and the subject chips: what is due
  // and where the learner stopped moved to the front door.
  const top = (el as unknown as { children: Node[] }).children.map((c) => (c.getAttribute('class') ?? '').split(' ')[0])
  assert.deepEqual(top, ['page-header', 'cat-filter', 'cat-sections'])
  const catalog = await content.loadCatalog()
  const meta = await content.loadPackMeta(catalog.packs[0].path)
  const card = el.querySelectorAll('.pack-card').find((c) => c.getAttribute('href') === `#/pack/${meta.id}`)!
  assert.match(card.getAttribute('class') ?? '', /\bhall-tile\b/)
  assert.ok(card.textContent.includes(`0/${meta.sessions.length}`), 'progress reads done/total')
  const bar = card.querySelector('.pack-progress-track')
  assert.equal(bar?.getAttribute('role'), 'progressbar')
  assert.equal(bar?.getAttribute('aria-valuenow'), '0')
  assert.equal(bar?.getAttribute('aria-valuemax'), String(meta.sessions.length))
  assert.equal(bar?.getAttribute('aria-valuetext'), `0 of ${meta.sessions.length} sessions`)
})

test('a phone tile may drop the second half of a title only where the first half names one hall', async () => {
  const el = root()
  await renderHub(el)
  const visible = el.querySelectorAll('.pack-card').map((c) => {
    const h3 = c.querySelector('h3')!
    return h3.textContent.slice(0, h3.textContent.length - (h3.querySelector('.title-rest')?.textContent.length ?? 0))
  })
  assert.equal(new Set(visible).size, visible.length, 'no two halls read the same on a phone')
  assert.ok(visible.includes('RAG') && visible.includes('Mutual Fund Insight — Jul 2026'))
  const catalog = await content.loadCatalog()
  const titles = await Promise.all(catalog.packs.map(async (p) => (await content.loadPackMeta(p.path)).title))
  const full = el.querySelectorAll('.pack-card').map((c) => c.querySelector('h3')!.textContent)
  assert.deepEqual([...full].sort(), [...titles].sort(), 'the whole title is still there to be read out')
})

test('each subject chip carries its tone, so the filter row is a key to the colours', async () => {
  const el = root()
  await renderHub(el)
  const chips = el.querySelectorAll('.cat-chip')
  assert.equal(chips[0].textContent, 'All')
  for (const chip of chips.slice(1)) {
    const tone = halls.hallTone(chip.getAttribute('data-cat') ?? '')
    assert.match(chip.getAttribute('class') ?? '', new RegExp(`\\bhall-${tone}\\b`), `${chip.textContent}`)
  }
})
