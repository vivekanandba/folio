import { liveAnnounce } from '../a11y'
import { loadFloors, loadHalls, loadPackMeta, loadSession } from '../content'
import { loadingLine } from '../curator'
import { el } from '../dom'
import { cue, resetRun } from '../feedback'
import { floorCrumb } from '../floors'
import { acquisitionCard, ceremony, extendAcquisitionCard } from '../fx'
import { awardMilestones, getSessionResult, saveSessionResult } from '../progress'
import { loadHallRoute } from '../hall-route'
import type { Hall, Milestone } from '../milestones'
import { href } from '../router'
import { kindBlurb, kindIcon, kindLabel, mountSession } from '../sessions'
import { normalize, PASS_MARK } from '../srs'
import { conceptTitle } from '../titles'
import { resolvePackPath } from './pack'

export async function renderSession(
  root: HTMLElement,
  packId: string,
  sessionId: string,
  /** Opened by "Try again": a replay even where nothing could be stored. */
  again = false,
  /** Aborted when the learner goes on. The page may still be seen for a moment. */
  signal: AbortSignal = new AbortController().signal,
): Promise<void> {
  root.replaceChildren(el('p', { class: 'muted' }, [loadingLine('session')]))
  const packPath = await resolvePackPath(packId)
  const meta = await loadPackMeta(packPath)

  const file =
    meta.sessions.find(
      (s) =>
        s.replace(/\.json$/, '').replace(/^\d+-/, '') === sessionId ||
        s.replace(/\.json$/, '') === sessionId,
    ) ?? `${sessionId}.json`

  const session = await loadSession(packPath, file)
  const floor = floorCrumb(await loadFloors(), packId)

  // Each exhibit starts the ladder again — a run belongs to a session.
  resetRun()

  const shell = el('div', { class: 'session-shell immersive' })
  const mount = el('div', { class: 'session-mount' })

  root.classList.add('main-wide')
  root.replaceChildren(
    el('nav', { class: 'crumb session-crumb', 'aria-label': 'Breadcrumb' }, [
      el('a', { href: href(floor.route) }, [floor.label]),
      el('span', {}, [' / ']),
      el('a', { class: 'crumb-hall', href: href({ name: 'pack', packId }) }, [meta.title]),
      el('span', {}, [' / ']),
      el('span', {}, [session.title]),
    ]),
    el('header', { class: 'page-header compact session-hero' }, [
      kindIcon(session.kind),
      el('div', {}, [
        el('span', { class: 'tag kind' }, [kindLabel(session.kind)]),
        el('h1', {}, [session.title]),
        el('p', { class: 'muted small' }, [kindBlurb(session.kind)]),
      ]),
    ]),
    shell,
  )
  shell.append(mount)


  /**
   * Hang plaques on the wall, and say so out loud. One finish gets one card
   * and one shimmer: the hall-shaped plaques that arrive after the catalog
   * join the card already up rather than hanging a second one ~2s later with
   * a second fanfare (specs/015-delight task 13c). The best finish there is —
   * the last exhibit of a hall — is exactly the one that earns both waves.
   */
  let card: HTMLElement | null = null
  const showPlaques = (items: Milestone[]): void => {
    if (!items.length) return
    if (card) {
      extendAcquisitionCard(card, items)
    } else {
      // Non-null: acquisitionCard() returns null only for an empty list,
      // and that was turned away above.
      card = acquisitionCard(items)!
      cue('milestone')
      shell.append(card)
    }
    // A live region that is inserted ALREADY holding its content is not
    // reliably announced — the region has to exist before the mutation. The
    // app keeps one for exactly this, so the plaque reaches a screen reader
    // rather than being a purely visual reward.
    liveAnnounce(
      items.length === 1
        ? `Plaque earned: ${items[0].title}`
        : `${items.length} plaques earned: ${items.map((m) => m.title).join(', ')}`,
    )
  }

  let saved = false
  mountSession(mount, session, (score, maxScore) => {
    if (saved) return
    saved = true
    const replay = again || !!getSessionResult(packId, session.id)
    const earned = saveSessionResult(
      {
        packId,
        sessionId: session.id,
        kind: session.kind,
        score,
        maxScore,
        completedAt: new Date().toISOString(),
      },
      session.conceptIds,
      // On the way out nobody would see a plaque: leave it for the next save.
      signal.aborted ? null : undefined,
    )
    // The chord is unconditional: finishing an exhibit is worth hearing even
    // if the kind that rendered it has no .stage for the bloom to land on.
    const perfect = maxScore > 0 && score === maxScore
    cue('complete', { perfect })
    // The room celebrates: bloom + bursts + a brass stamp on the exhibit.
    const stageEl = shell.querySelector<HTMLElement>('.stage')
    // "Mastered" would be wrong for any walkthrough, and "revisited" for a
    // first visit.
    const label =
      session.kind === 'explainer' ? 'Walkthrough finished'
      : perfect ? 'Exhibit mastered'
      : replay ? 'Exhibit revisited'
      : 'Exhibit finished'
    if (stageEl) ceremony(stageEl, { perfect, label })
    // A walkthrough is the short telling. The note it comes from is one link
    // away, under the recap; "Next" below stays the main action.
    if (session.kind === 'explainer') {
      shell.querySelector('.result-card')?.append(
        el('ul', { class: 'full-notes' }, (session.conceptIds ?? []).map((conceptId) =>
          el('li', {}, [
            el('a', { href: href({ name: 'concept', packId, conceptId }) }, [`Read the full note: ${conceptTitle(packId, conceptId)}`]),
          ]),
        )),
      )
    }
    // What was earned without hall knowledge is shown NOW. saveSessionResult
    // has already recorded it, so deferring it behind a network round-trip
    // risked spending a plaque the learner never saw — detect() never offers a
    // recorded one again, and it would only ever turn up on the shelf.
    showPlaques(earned)

    // The hall-shaped plaques need the whole catalog, which is fetched only
    // now: at render it would have contended with the session's own assets on
    // every visit, including the many that earn nothing.
    void loadHalls()
      .catch((): Hall[] => [])
      .then((halls) => {
        // Only if the learner is still here. Otherwise the shimmer would play
        // over whatever page they navigated to and the card would go onto a
        // shell nobody can see — and feedback.ts's own rule is that a learner
        // who has left an exhibit is not sung to by it. cancelPending() cannot
        // help: this would be a FRESH cue made after the navigation.
        //
        // Skipping the award, not just the display, is the load-bearing half:
        // awardMilestones() RECORDS what it hands out, so granting into an
        // empty room would spend the plaque. Left ungranted it is earned on
        // the next save, which is why detection is satisfied-minus-recorded.
        if (!shell.isConnected || signal.aborted) return
        showPlaques(awardMilestones({ halls }))
      })
    const note = el('div', { class: 'saved-note plaque-card' }, [
      el('span', { class: 'plaque' }, ['Progress saved']),
      el('p', {}, ['Recorded on this device.']),
    ])
    const ways = el('p', { class: 'saved-ways' })
    note.append(ways)
    shell.append(note)
    // A weak result is played, but not yet understood: the main action is
    // another go, and the ways on are the quieter links after it. A self-audit has
    // no right answers: a low score is an honest one, and nothing to do over.
    const weak = session.kind !== 'audit' && maxScore > 0 && normalize(score, maxScore) < PASS_MARK
    if (weak) {
      const retry = el('button', { class: 'primary', type: 'button' }, ['Try again'])
      retry.addEventListener('click', () => {
        void renderSession(root, packId, sessionId, true, signal).then(() => {
          window.scrollTo(0, 0)
          root.focus({ preventScroll: true }) // the button that had it is gone
          liveAnnounce(`${session.title}, from the start`)
        })
      })
      ways.append(retry)
    }
    // Onward along the hall's route, for which the rest of the hall's sessions
    // have to be read. Both links appear together, so the second does not move
    // as a thumb goes for it. If the hall cannot be read, or is
    // finished, there is the way back alone.
    void loadHallRoute(packPath, meta, session.id)
      .then(({ step }) => step, () => null)
      .then((step) => {
        ways.append(
          ...(step
            ? [el('a', { class: weak ? 'saved-next' : 'primary saved-next', href: href(step.route) }, [`Next: ${step.title}`])]
            : []),
          el('a', { href: href({ name: 'pack', packId }) }, ['Back to the hall →']),
        )
      })
  })
}
