import { loadCatalog, loadConcept, loadPackMeta, loadSession } from '../content'
import { loadingLine } from '../curator'
import { el, prettyId } from '../dom'
import { floorCrumb, floorsOf } from '../floors'
import { hallProgress } from '../hall-route'
import { getConceptState, getSessionResult, markConceptLearned } from '../progress'
import { href } from '../router'
import { kindIcon, kindLabel } from '../sessions'
import { isDue, isLearned, masteryBand, recallText } from '../srs'
import { conceptTitle } from '../titles'
import type { Session } from '../types'
import { renderRichInto } from '../widgets'
import { resolvePackPath } from './pack'

function titleFromMarkdown(md: string, fallback: string): string {
  const h1 = md.split('\n').find((l) => /^# /.test(l))
  return h1 ? h1.slice(2).trim() : fallback
}

const BAND_LABEL: Record<string, string> = {
  shaky: 'Shaky', developing: 'Developing', solid: 'Solid',
}

const sentence = (s: string): string => s[0].toUpperCase() + s.slice(1)

export async function renderConcept(
  root: HTMLElement,
  packId: string,
  conceptId: string,
): Promise<void> {
  root.replaceChildren(el('p', { class: 'muted' }, [loadingLine('concept')]))
  const packPath = await resolvePackPath(packId)
  const [catalog, meta, md] = await Promise.all([
    loadCatalog(),
    loadPackMeta(packPath),
    loadConcept(packPath, conceptId),
  ])
  const floor = floorCrumb(floorsOf(catalog), packId)
  const title = titleFromMarkdown(md, prettyId(conceptId))
  const hall = String(catalog.packs.findIndex((p) => p.id === packId) + 1).padStart(2, '0')
  const exhibitNum = `${hall}.${meta.concepts.indexOf(conceptId) + 1}`

  // Deep explainer body (with inline interactive figures mounted).
  const article = el('article', { class: 'concept-body' })
  renderRichInto(article, md)

  // Sessions that reference this concept, split into walkthrough vs practice.
  const sessions = await Promise.all(meta.sessions.map((f) => loadSession(packPath, f).catch(() => null)))
  const related = sessions.filter((s): s is Session => !!s && s.conceptIds.includes(conceptId))
  const walkthroughs = related.filter((s) => s.kind === 'explainer')
  const practice = related.filter((s) => s.kind !== 'explainer')

  // --- learning-path rail (rebuildable, so "Mark as learned" updates in place) ---
  let rail = buildRail()
  function buildRail(): HTMLElement {
    const st = getConceptState(packId, conceptId)
    const learned = isLearned(st)
    const doneCount = practice.filter((s) => getSessionResult(packId, s.id)).length
    const reviewed = (st?.reviewCount ?? 0) > 0

    // Learn
    const learnStep = el('div', { class: `learn-step${learned ? ' done' : ''}` }, [
      el('span', { class: 'ls-kicker' }, ['1 · Learn']),
      el('span', { class: 'ls-state' }, [learned ? 'Learned ✓' : 'Read this page']),
    ])
    if (walkthroughs[0]) {
      learnStep.append(
        el('a', { class: 'ls-sub', href: href({ name: 'session', packId, sessionId: walkthroughs[0].id }) }, ['▶ Take the walkthrough']),
      )
    }
    if (!learned) {
      const mark = el('button', { class: 'ghost small', type: 'button' }, ['Mark as learned'])
      mark.addEventListener('click', () => {
        markConceptLearned(packId, conceptId)
        const fresh = buildRail()
        rail.replaceWith(fresh)
        rail = fresh
        // The button that held the focus is gone; the way on takes its place.
        rail.querySelector<HTMLElement>('.ls-next')?.focus()
      })
      learnStep.append(mark)
    } else {
      // Onward, as Today would lead: a stop that sent the learner here to read
      // first is what follows, once nothing it asks about is unread.
      const complete = sessions.every((s): s is Session => !!s)
      const step = complete ? hallProgress(meta, sessions).step : null
      learnStep.append(
        step
          ? el('a', { class: 'ls-sub ls-next', href: href(step.route) }, [`Next: ${step.title}`])
          : el('a', { class: 'ls-sub ls-next', href: href({ name: 'pack', packId }) }, [complete ? 'Hall finished. Back to the hall →' : 'Back to the hall →']),
      )
    }

    // Practice
    const practiceStep = el('div', { class: `learn-step${practice.length && doneCount === practice.length ? ' done' : ''}` }, [
      el('span', { class: 'ls-kicker' }, ['2 · Practice']),
      el('span', { class: 'ls-state' }, [practice.length ? `${doneCount}/${practice.length} done` : 'No sessions yet']),
      el('span', { class: 'ls-sub' }, [practice.length ? 'Sessions are below' : '—']),
    ])

    // Review
    const reviewStep = el('div', { class: `learn-step${st && st.mastery >= 0.8 ? ' done' : ''}` }, [
      el('span', { class: 'ls-kicker' }, ['3 · Review']),
      el('span', { class: 'ls-state' }, [reviewed ? BAND_LABEL[masteryBand(st!.mastery)] : 'Not yet reviewed']),
      el('span', { class: 'ls-sub' }, [learned ? sentence(recallText(st)) : 'Starts once learned']),
    ])
    if (isDue(st)) {
      reviewStep.append(el('a', { class: 'ls-sub', href: href({ name: 'review' }) }, ['Go to review →']))
    }

    return el('div', { class: 'learn-path' }, [learnStep, practiceStep, reviewStep])
  }

  const children: (Node | string)[] = [
    el('nav', { class: 'crumb', 'aria-label': 'Breadcrumb' }, [
      el('a', { href: href(floor.route) }, [floor.label]),
      el('span', {}, [' / ']),
      el('a', { href: href({ name: 'pack', packId }) }, [meta.title]),
      el('span', { class: 'crumb-here' }, [` / ${title}`]),
    ]),
    el('p', {}, [
      el('span', { class: 'plaque' }, [
        'Exhibit ',
        el('span', { class: 'plaque-num' }, [exhibitNum]),
      ]),
    ]),
    rail,
    article,
  ]

  // Previous / next concept in the hall, so the learner can walk the hall
  // without going back up to its page each time.
  // Past either end the lookup is undefined, which is what stops the walk; a
  // concept missing from the list (at = -1) gets no neighbours at all.
  const at = meta.concepts.indexOf(conceptId)
  const prevId = at >= 0 ? meta.concepts[at - 1] : undefined
  const nextId = at >= 0 ? meta.concepts[at + 1] : undefined
  const pager = el('nav', { class: 'concept-pager', 'aria-label': 'Concepts in this hall' })
  if (prevId) {
    pager.append(el('a', { class: 'pager-prev', rel: 'prev', href: href({ name: 'concept', packId, conceptId: prevId }) }, [
      el('span', { class: 'pager-dir' }, ['Previous']), el('span', { class: 'pager-title' }, [conceptTitle(packId, prevId)]),
    ]))
  }
  if (nextId) {
    pager.append(el('a', { class: 'pager-next', rel: 'next', href: href({ name: 'concept', packId, conceptId: nextId }) }, [
      el('span', { class: 'pager-dir' }, ['Next']), el('span', { class: 'pager-title' }, [conceptTitle(packId, nextId)]),
    ]))
  }

  if (practice.length) {
    const links = el('div', { class: 'session-grid' })
    for (const s of practice) {
      const prev = getSessionResult(packId, s.id)
      links.append(
        el('a', {
          class: `item-card session-card-link kind-${s.kind}${prev ? ' done' : ''}`,
          href: href({ name: 'session', packId, sessionId: s.id }),
        }, [
          kindIcon(s.kind),
          el('div', { class: 'session-card-body' }, [
            el('span', { class: 'tag kind' }, [kindLabel(s.kind)]),
            el('h3', {}, [s.title]),
            el('p', { class: 'muted small status-line' }, [prev ? `Done · ${prev.score}/${prev.maxScore}` : 'Not started']),
          ]),
        ]),
      )
    }
    children.push(el('section', { class: 'practice-this' }, [el('h2', {}, ['Practice this']), links]))
  }
  // A hall with one concept has no neighbours: no pager, rather than an empty
  // landmark a screen reader would announce.
  if (prevId || nextId) children.push(pager)

  root.replaceChildren(...children)
}
