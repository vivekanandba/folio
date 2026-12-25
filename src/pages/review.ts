import { liveAnnounce } from '../a11y'
import { loadCatalog, loadPackMeta, sessionIdOf } from '../content'
import { loadingLine } from '../curator'
import { el } from '../dom'
import { cue, resetRun } from '../feedback'
import { cardsForRound, deriveFlashcards } from '../flashcards'
import { acquisitionCard, ceremony, countUp } from '../fx'
import { mountDrill } from '../gauntlet/drill'
import { dailyDrill } from '../gauntlet/generators'
import { awardMilestones, getConceptState, loadProgress, recordConceptReview } from '../progress'
import { href } from '../router'
import { mountFlashcards } from '../sessions/flashcard'
import { learnOffer } from '../learn'
import { mountSim } from '../sim/engine'
import { buildToday, isLearned, recallRounds, today, type ConceptRef } from '../srs'
import { conceptTitle } from '../titles'

function header(): HTMLElement {
  return el('nav', { class: 'crumb', 'aria-label': 'Breadcrumb' }, [
    el('a', { href: href({ name: 'halls' }) }, ['Folio']),
    el('span', {}, [' / ']),
    el('span', {}, ['Today’s review']),
  ])
}

/** main.ts names the document after the page's h1, and a round had none: the tab said "Folio". */
const pageName = (): HTMLElement => el('h1', { class: 'sr-only' }, ['Today’s review'])

/** `signal` is aborted when the learner goes on; the page may still be seen for a moment. */
export async function renderReview(root: HTMLElement, signal: AbortSignal = new AbortController().signal): Promise<void> {
  // The daily round is its own run; it does not inherit one from a session.
  resetRun()
  root.classList.add('main-wide')
  root.replaceChildren(el('p', { class: 'muted' }, [loadingLine('review')]))

  const catalog = await loadCatalog()
  const metas = await Promise.all(
    catalog.packs.map(async (ref) => ({ ref, meta: await loadPackMeta(ref.path) })),
  )

  const packInfo = new Map<string, { path: string; sessionFiles: string[] }>()
  const allConcepts: ConceptRef[] = []
  for (const { ref, meta } of metas) {
    packInfo.set(meta.id, { path: ref.path, sessionFiles: meta.sessions })
    for (const conceptId of meta.concepts) allConcepts.push({ packId: meta.id, conceptId })
  }
  // This page already has every pack's metadata, so the halls are free here.
  const halls = metas.map(({ meta }) => ({
    packId: meta.id,
    title: meta.title,
    sessionIds: meta.sessions.map(sessionIdOf),
  }))
  // Plaques earned across the whole round, shown once at the end rather than
  // interrupting between cards.


  const store = loadProgress()
  const queue = buildToday(store.concepts, allConcepts) // already pack-interleaved

  if (!queue.length) {
    // The museum explains itself: a live forgetting curve while you wait.
    const curveHost = el('div', { class: 'viz-slot' })
    const curve = mountSim(curveHost, {
      model: 'retention',
      title: 'Why folio nags you — the forgetting curve, live',
      caption: 'Memory decays; reviewing near the edge of forgetting multiplies stability. That timing is what the review queue computes.',
    })
    // Marked from mountSim's RETURN, not asserted on its behalf. It returns
    // null for an unknown model and renders "(unknown simulation)" instead,
    // and this used to add `widget-mounted` either way — declaring a figure
    // mounted that may never have been, to anything that reads the class.
    curveHost.classList.add(curve ? 'widget-mounted' : 'widget-failed')
    const { hall, step } = await learnOffer(metas.map(({ ref, meta }) => ({ path: ref.path, meta })))
    root.replaceChildren(
      header(),
      el('header', { class: 'page-header' }, [
        el('h1', {}, ['All caught up']),
        el('p', { class: 'lead' }, [
          'Nothing is due right now. What you learn today comes back here tomorrow.',
        ]),
        el('p', { class: 'saved-ways' }, [
          step
            ? el('a', { class: 'primary', href: href(step.route) }, [`Learn something new in ${hall.title}`])
            : el('a', { class: 'primary', href: href({ name: 'halls' }) }, ['Choose another hall']),
          el('a', { href: href({ name: 'today' }) }, ['Back to Today']),
        ]),
      ]),
      curveHost,
    )
    return
  }

  let pos = 0
  let reviewed = 0

  const showSummary = () => {
    // Everything this screen wants said, gathered and spoken ONCE. The live
    // region holds one message at a time.
    const spoken: string[] = [`Review complete. ${reviewed} concept${reviewed === 1 ? '' : 's'} reviewed.`]
    if (reviewed > 0) spoken.push('Gauntlet cleared.')
    const score = el('p', { class: 'score-hero' }, [String(reviewed)])
    const card = el('div', { class: 'result-card pop-in review-summary' }, [
      el('h2', {}, ['Review complete']),
      score,
      el('p', {}, [
        `concept${reviewed === 1 ? '' : 's'} reviewed today. Fresh drills return tomorrow.`,
      ]),
    ])
    if (reviewed === 0) {
      // A round where every concept was skipped cleared no gauntlet, so it is
      // not stamped — the stamp is the loudest claim on the card, and sounding
      // nothing while stamping "cleared" would leave the two disagreeing.
      // role="status" so a screen reader is told as much (CON-DATA-001).
      // The note is plain text and the announcement is COMPOSED below, not
      // made here. a11y.ts clears the one shared region and re-fills it on a
      // 30ms timer, so two liveAnnounce calls in the same synchronous pass
      // leave only the second — and an empty round that also earns a plaque
      // would lose exactly this sentence to the plaque's.
      card.append(
        el('div', { class: 'muted small' }, [
          'Nothing was due that had material to review.',
        ]),
      )
      spoken.push('Nothing was due that had material to review.')
    }
    const cta = el('p', {}, [
      el('a', { class: 'primary', href: href({ name: 'today' }) }, ['Back to Today']),
    ])
    root.replaceChildren(header(), pageName(), card)
    countUp(score, reviewed)

    if (reviewed > 0) {
      cue('complete', { perfect: false })
      // ceremony(), not a hand-built stamp. This page used to re-implement
      // the markup and the burst, so a change to how the museum celebrates
      // reached every session and not the daily round. `perfect` stays false:
      // these grades are self-reported, so this is attendance rather than
      // mastery, and the label says exactly that.
      // announce: false — this page composes one message below and speaks it
      // once; a second live region here would race it.
      ceremony(card, { perfect: false, label: 'Gauntlet cleared', announce: false })
    }
    // The CTA goes on AFTER the ceremony. ceremony() appends its stamp to the
    // end of the card, so building the card with the link already in it put
    // the brass "Gauntlet cleared" plaque underneath "Back to Today" —
    // the stamp belongs to the result, not after the way out of it.
    card.append(cta)
    // Awarded here, where they are also shown — recorded and celebrated in
    // the same breath, so neither can happen without the other. On the way out
    // nobody would see them: they are left for the next save.
    const earned = signal.aborted ? [] : awardMilestones({ halls })
    const plaques = acquisitionCard(earned)
    if (plaques) {
      cue('milestone')
      root.append(plaques)
      // A live region appended ALREADY populated is not reliably announced,
      // so the shared one carries it — otherwise a plaque earned in the daily
      // review is a purely visual reward, while the same plaque on a session
      // page is announced.
      spoken.push(
        earned.length === 1
          ? `Plaque earned: ${earned[0].title}`
          : `${earned.length} plaques earned: ${earned.map((m) => m.title).join(', ')}`,
      )
    }
    liveAnnounce(spoken.join(' '))
  }

  const runNext = async () => {
    while (pos < queue.length) {
      const item = queue[pos]
      const info = packInfo.get(item.ref.packId)
      if (!info) {
        pos += 1
        continue
      }
      const cards = await deriveFlashcards(
        info.path,
        item.ref.packId,
        item.ref.conceptId,
        info.sessionFiles,
        (id) => isLearned(getConceptState(item.ref.packId, id)),
      )
      // Today's generated drill for this concept (null → flashcards only).
      const drill = dailyDrill(item.ref.packId, item.ref.conceptId, today())
      if (!cards.length && !drill) {
        pos += 1
        continue
      }

      const title = conceptTitle(item.ref.packId, item.ref.conceptId)
      const host = el('div', { class: 'session-shell immersive' })
      root.replaceChildren(
        header(),
        pageName(),
        el('p', { class: 'review-progress muted small' }, [
          `Concept ${pos + 1} of ${queue.length} · ${item.status}${drill ? ' · fresh drill waiting' : ''}`,
        ]),
        host,
      )

      const advance = (): void => {
        reviewed += 1
        pos += 1
        // Surface a mid-queue failure instead of leaving an unhandled rejection.
        runNext().catch((e) => {
          root.replaceChildren(
            header(),
            el('div', { class: 'error' }, [
              el('h1', {}, ['Review interrupted']),
              el('p', {}, [e instanceof Error ? e.message : String(e)]),
              el('a', { class: 'primary', href: href({ name: 'today' }) }, ['Back to Today']),
            ]),
          )
        })
      }

      // Recall first, then prove it on fresh numbers. The drill is weighted
      // into the SRS grade: objective performance tempers self-assessment.
      const finishConcept = (flashAvg: number, drillScore: number | null): void => {
        const normalized = drillScore == null ? flashAvg : flashAvg * 0.6 + drillScore * 0.4
        // `null`: record the progress, award nothing yet. The round shows its
        // plaques once at the end, and awarding here would RECORD them — so a
        // learner who closed the tab before the summary would have spent the
        // moment without ever seeing it (detect() never offers a recorded
        // plaque again). session.ts guards the same hole on its own path.
        recordConceptReview(item.ref.packId, item.ref.conceptId, normalized, null)
        advance()
      }

      const runDrill = (flashAvg: number): void => {
        if (!drill) {
          finishConcept(flashAvg, null)
          return
        }
        mountDrill(host, title, drill, (score) => finishConcept(flashAvg, score))
      }

      if (cards.length) {
        // Time-box the round: fewer cards when a drill follows.
        mountFlashcards(host, title, cardsForRound(cards, recallRounds(item.state), drill ? 2 : 3), runDrill)
      } else {
        runDrill(0.75) // no cards — the drill alone carries the grade at neutral prior
      }
      return
    }
    showSummary()
  }

  await runNext()
}
