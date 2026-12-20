import { liveAnnounce } from '../a11y'
import { el } from '../dom'
import { cue } from '../feedback'
import { burst, shake, stage } from '../fx'
import type { ClassifySession } from '../types'
import { richBlock } from '../widgets'
import { iconSpan } from './icon'
import { register, type SessionModule } from './registry'

const CLASSIFY_SVG = `<svg viewBox="0 0 40 40" fill="none"><rect x="6" y="8" width="12" height="10" rx="2" stroke="currentColor" stroke-width="2"/><rect x="22" y="8" width="12" height="10" rx="2" stroke="currentColor" stroke-width="2"/><rect x="6" y="22" width="12" height="10" rx="2" stroke="currentColor" stroke-width="2"/><rect x="22" y="22" width="12" height="10" rx="2" stroke="currentColor" stroke-width="2"/></svg>`

function mountClassify(
  root: HTMLElement,
  session: ClassifySession,
  onComplete: (score: number, max: number) => void,
): void {
  const assignment = new Map<string, string>()
  const max = session.cards.length

  // Fresh pool order each mount — replays test sorting, not remembered layout.
  const poolOrder = [...session.cards]
  for (let i = poolOrder.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[poolOrder[i], poolOrder[j]] = [poolOrder[j], poolOrder[i]]
  }

  // The deck (specs/016): one unsorted card at a time, the bins under the
  // thumb. It follows a CARD, not a position: an index into the shrinking
  // unsorted list jumped a card after a round of skips, and swapped the card
  // being read whenever another was filed from the pool or by drag.
  let currentId: string | null = null
  /** After a deck tap, put focus back where the learner was working. */
  let refocus = false

  /** The first unsorted card after `id` in deal order, wrapping round. */
  const after = (id: string | null): ClassifySession['cards'][number] | undefined => {
    const unsorted = poolOrder.filter((c) => !assignment.has(c.id))
    if (!unsorted.length) return undefined
    const pos = id ? poolOrder.findIndex((c) => c.id === id) : -1
    return unsorted.find((c) => poolOrder.indexOf(c) > pos) ?? unsorted[0]
  }
  /** The card on the deck: the current one while unsorted, else the next. */
  const deckCard = (): ClassifySession['cards'][number] | undefined => {
    const still = poolOrder.find((c) => c.id === currentId && !assignment.has(c.id))
    const card = still ?? after(currentId)
    currentId = card?.id ?? currentId
    return card
  }

  const announce = (cardId: string, bucketLabel: string) => {
    const text = session.cards.find((c) => c.id === cardId)?.text ?? 'Card'
    liveAnnounce(`${text} → ${bucketLabel}. ${assignment.size} of ${max} sorted.`)
  }

  const render = () => {
    const body: (Node | string)[] = []
    if (session.intro) body.push(richBlock(session.intro, 'stage-lead rich-block'))

    body.push(
      el('div', { class: 'classify-progress' }, [
        el('div', { class: 'classify-progress-track' }, [
          el('div', {
            class: 'classify-progress-fill',
            style: `width:${(assignment.size / max) * 100}%`,
          }),
        ]),
        el('span', {}, [`${assignment.size} / ${max} sorted`]),
      ]),
    )

    const deck = el('section', { class: 'classify-deck', 'aria-label': 'Sort one card at a time' })
    const card = deckCard()
    if (card) {
      deck.append(
        el('p', { class: 'deck-count' }, [`Card ${assignment.size + 1} of ${max}`]),
        // Not a live region: one inserted already holding its text is not
        // reliably read. The handlers announce, naming the card now showing.
        el('div', { class: 'deck-card' }, [card.text]),
      )
      const bins = el('div', { class: 'deck-bins' })
      for (const bucket of session.buckets) {
        const b = el('button', { class: `deck-bin tone-${bucket.tone ?? 'neutral'}`, type: 'button' }, [
          el('span', { class: 'deck-bin-label' }, [bucket.label]),
          ...(bucket.hint ? [el('span', { class: 'deck-bin-hint' }, [bucket.hint])] : []),
        ])
        b.addEventListener('click', () => {
          assignment.set(card.id, bucket.id)
          const next = deckCard()
          liveAnnounce(`${card.text} → ${bucket.label}. ${assignment.size} of ${max} sorted. ${next ? `Next: ${next.text}` : 'All sorted.'}`)
          cue('reveal')
          refocus = true
          render()
        })
        bins.append(b)
      }
      const skip = el('button', { class: 'ghost small deck-skip', type: 'button' }, ['Skip for now'])
      skip.addEventListener('click', () => {
        const next = after(card.id) ?? card
        currentId = next.id
        liveAnnounce(`Skipped. Now: ${next.text}`)
        refocus = true
        render()
      })
      deck.append(bins, skip)
    } else {
      deck.append(el('p', { class: 'deck-done' }, ['All sorted — check your placement below.']))
    }
    body.push(deck)

    const board = el('div', { class: 'classify-board drag-board' })
    for (const bucket of session.buckets) {
      const tone = bucket.tone ?? 'neutral'
      const col = el('div', {
        class: `bucket drop-zone tone-${tone}`,
        'data-bucket': bucket.id,
        role: 'group',
        'aria-label': `Bin: ${bucket.label}`,
      })
      col.append(
        el('div', { class: 'bucket-head' }, [
          el('span', { class: `bucket-dot tone-${tone}` }),
          el('h3', {}, [bucket.label]),
        ]),
      )
      if (bucket.hint) col.append(el('p', { class: 'muted small' }, [bucket.hint]))
      col.append(el('div', { class: 'bucket-drop' }))

      col.addEventListener('dragover', (e) => {
        e.preventDefault()
        col.classList.add('drag-over')
      })
      col.addEventListener('dragleave', () => col.classList.remove('drag-over'))
      col.addEventListener('drop', (e) => {
        e.preventDefault()
        col.classList.remove('drag-over')
        const id = e.dataTransfer?.getData('text/card-id')
        if (!id) return
        assignment.set(id, bucket.id)
        announce(id, bucket.label)
        cue('reveal')
        burst(col, tone === 'warm' ? ['#f59e0b', '#c2410c'] : ['#3b82f6', '#0ea5e9'])
        render()
      })
      board.append(col)
    }

    for (const card of session.cards) {
      const bid = assignment.get(card.id)
      if (!bid) continue
      // Bin first, then its drop area: two compound lookups rather than one
      // descendant selector, which the unit tests' DOM cannot resolve — so
      // placed cards were never drawn there, and nothing could check it.
      const drop = board.querySelector(`[data-bucket="${bid}"]`)?.querySelector('.bucket-drop')
      if (!drop) continue
      drop.append(makeChip(card.id, card.text, true))
    }

    const poolInner = el('div', { class: 'card-pool-inner' })
    for (const card of poolOrder) {
      if (assignment.has(card.id)) continue
      poolInner.append(makeChip(card.id, card.text, false))
    }
    if (!poolInner.childNodes.length) {
      poolInner.append(el('p', { class: 'muted' }, ['All cards placed. Check when ready.']))
    }
    const pool = el('div', { class: 'card-pool drag-pool' }, [
      el('h3', {}, ['Drag these']),
      poolInner,
    ])

    body.push(board, pool)

    const check = el('button', {
      class: 'primary pulse',
      type: 'button',
      ...(assignment.size < max ? { disabled: 'true' } : {}),
    }, ['Check placement'])
    check.addEventListener('click', () => {
      let score = 0
      const review = el('div', { class: 'classify-review' })
      for (const card of session.cards) {
        const got = assignment.get(card.id)
        const ok = got === card.bucketId
        if (ok) score += 1
        const bucket = session.buckets.find((b) => b.id === card.bucketId)
        review.append(
          el('div', { class: `review-row ${ok ? 'ok' : 'bad'}` }, [
            el('span', {}, [card.text]),
            el('span', { class: 'muted small' }, [
              ok ? 'Correct' : `Belongs in: ${bucket?.label ?? card.bucketId}`,
            ]),
          ]),
        )
      }
      cue(score === max ? 'correct' : 'wrong')
      if (score === max) burst(check)
      else shake(check)
      root.replaceChildren(
        // Named for the session: a phone hides the page header (specs/017).
        stage('classify', 'Sort bench', session.title, [
          el('div', { class: 'result-card pop-in' }, [
            el('p', { class: 'result-verdict' }, ['Bench cleared']),
            el('p', { class: 'score-hero' }, [`${score} / ${max}`]),
            richBlock(session.debrief),
            review,
          ]),
        ]),
      )
      onComplete(score, max)
    })
    body.push(check)

    root.replaceChildren(stage('classify', 'Sort bench', session.title, body))
    if (refocus) {
      refocus = false
      // Back on the bins for the next card; with none left, on Check — and
      // let that one scroll into view, since it sits below the filed bins.
      const bin = root.querySelector<HTMLElement>('.deck-bin')
      if (bin) bin.focus({ preventScroll: true })
      else check.focus()
    }
  }

  function makeChip(id: string, text: string, placed: boolean): HTMLElement {
    const chip = el('button', {
      class: `classify-card${placed ? ' placed' : ''} grab`,
      type: 'button',
      draggable: 'true',
    }, [text])
    chip.addEventListener('dragstart', (e) => {
      e.dataTransfer?.setData('text/card-id', id)
      chip.classList.add('dragging')
    })
    chip.addEventListener('dragend', () => chip.classList.remove('dragging'))
    if (placed) {
      chip.addEventListener('click', () => {
        assignment.delete(id)
        render()
      })
    } else {
      chip.addEventListener('click', () => {
        const picker = el('div', { class: 'bucket-picker pop-in' }, [
          el('p', { class: 'small' }, ['Send to:']),
        ])
        for (const bucket of session.buckets) {
          const b = el('button', {
            class: `choice-btn tone-${bucket.tone ?? 'neutral'}`,
            type: 'button',
          }, [bucket.label])
          b.addEventListener('click', () => {
            assignment.set(id, bucket.id)
            announce(id, bucket.label)
            render()
          })
          picker.append(b)
        }
        chip.replaceWith(picker)
      })
    }
    return chip
  }

  render()
}

export const classifyModule: SessionModule<ClassifySession> = {
  kind: 'classify',
  label: 'Classify',
  blurb: 'Sort the signal',
  icon: () => iconSpan('classify', CLASSIFY_SVG),
  mount: mountClassify,
  validate: (s) => {
    const errs: string[] = []
    const bucketIds = new Set(s.buckets.map((b) => b.id))
    s.cards.forEach((c, i) => {
      if (!bucketIds.has(c.bucketId)) errs.push(`cards[${i}].bucketId "${c.bucketId}" has no bucket`)
    })
    return errs
  },
}
register(classifyModule)
