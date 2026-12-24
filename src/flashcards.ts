import { loadConcept, loadSession } from './content'
import type { Flashcard, QuizSession } from './types'

const MAX_BACK = 280

/** Markdown to plain words. Text in backticks is code: its brackets and stars are its own. */
function stripInline(s: string): string {
  const code: string[] = []
  return s
    .replace(/`([^`]+)`/g, (_, c: string) => `\u0001${code.push(c) - 1}\u0001`)
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/\*(.+?)\*/g, '$1')
    .replace(/\u0001(\d+)\u0001/g, (_, i: string) => code[Number(i)])
    .trim()
}

/** Drop fenced blocks (```viz interactive specs, code) — cards are text-only. */
function stripFences(s: string): string {
  return s.replace(/```[a-zA-Z-]*\n[\s\S]*?```/g, '').replace(/\n{3,}/g, '\n\n').trim()
}

/** Stands between paragraphs, list items and table rows until the text is clipped: a break to stop at. */
const ITEM = '\u001f'

/** Where a sentence may end: punctuation, any closing marks, then a space before a new one. */
const SENTENCE_END = /[.!?]["'”’)]*(?=[\s\u001f]+["'“‘(•]?[\p{Lu}\d•])/gu
/** "e.g." ends no sentence, and the "2." of a list begins one. */
const NO_END = /(\b(e\.g|i\.e|vs|cf|approx|Dr|St)|(^|\u001f)\d+)\.$/

/** Every place in `s` where a reader could stop: after a sentence, a list item or a table row. */
function stopsIn(s: string): number[] {
  const stops: number[] = []
  for (const m of s.matchAll(SENTENCE_END)) stops.push(m.index + m[0].length)
  for (let i = s.indexOf(ITEM); i >= 0; i = s.indexOf(ITEM, i + 1)) stops.push(i)
  return stops
    .filter((at) => {
      const before = s.slice(0, at)
      if (NO_END.test(before)) return false
      if (before.endsWith(':')) return false // "Three things:" and then none of them
      return (before.match(/"/g)?.length ?? 0) % 2 === 0 // not inside a quotation
    })
    .sort((x, y) => x - y)
}

/**
 * No more than MAX_BACK characters, ending where a sentence ends. An answer
 * that stops in mid-sentence leaves the learner grading themselves against
 * half of it. Only a text whose FIRST sentence is too long is still cut, at a
 * word, and says so with an ellipsis.
 */
function clip(s: string): string {
  const flat = s.replaceAll(ITEM, ' ')
  if (s.length <= MAX_BACK) return flat
  const end = stopsIn(s).filter((at) => at > 0 && at <= MAX_BACK).at(-1)
  if (end) return flat.slice(0, end)
  const cut = flat.slice(0, MAX_BACK - 1)
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), 1)).trimEnd()}…`
}

/** A run of note lines: running text, or a callout / blockquote. */
interface Block {
  text: string
  callout: boolean
  /** A figure or code block stood right after it, and cards cannot show one. */
  beforeFigure: boolean
}

/** The line that closes a note and says where it comes from. It answers nothing. */
const FOOTER = /^\*\(Personal study notes\b/

/** One section's lines as text blocks, without markers, fences and table rules. */
function blocksOf(lines: string[]): Block[] {
  const blocks: Block[] = []
  let open: { text: string; callout: boolean } | null = null
  const close = (): void => {
    const text = open?.text.trim()
    if (open && text) blocks.push({ text, callout: open.callout, beforeFigure: false })
    open = null
  }
  const add = (text: string, callout: boolean, item = false): void => {
    if (!text) return
    if (open && open.callout !== callout) close()
    if (open) open.text += (item ? ITEM : ' ') + text
    else open = { text, callout }
  }
  let inFence = false
  let firstRow = false // the row under a table's header stays with it
  for (const line of lines) {
    const raw = line.trim()
    if (raw.startsWith('```')) {
      close()
      if (!inFence && blocks.length) blocks[blocks.length - 1].beforeFigure = true
      inFence = !inFence
    } else if (inFence) {
      continue
    } else if (!raw || FOOTER.test(raw)) {
      close()
    } else if (raw.startsWith('>')) {
      const marker = /^>\s*\[![\w-]+\]\s*/.exec(raw)
      if (marker) close() // two callouts in a row are two
      const inner = raw.slice(marker ? marker[0].length : 1).replace(/^[\s>]+/, '')
      const bullet = /^[-*] /.test(inner)
      const text = bullet ? `• ${stripInline(inner.slice(2))}` : stripInline(inner)
      // A `[!more]` line is the title of what unfolds below it. With the line
      // break gone, a colon keeps the two apart.
      add(marker && /\[!more\]/.test(marker[0]) && /[^.!?:]$/.test(text) ? `${text}:` : text, true, bullet)
    } else if (/^\|.*\|$/.test(raw)) {
      // Both ends: a line may begin with |x| and be a sentence.
      if (/^\|[-:| ]+\|$/.test(raw)) {
        firstRow = true
      } else {
        add(raw.split('|').slice(1, -1).map((c) => stripInline(c.trim())).join(' — '), false, !firstRow)
        firstRow = false
      }
    } else if (/^[-*] /.test(raw)) {
      add('• ' + stripInline(raw.slice(2)), false, true)
    } else {
      add(stripInline(raw), false, /^\d+\. /.test(raw))
    }
  }
  close()
  return blocks
}

/** "Here is one:" with the figure gone points at nothing: keep what came before it. */
function withoutDangling(text: string): string {
  return text.endsWith(':') ? text.slice(0, stopsIn(text).at(-1) ?? 0) : text
}

/** A card's back: the section's own text first; a callout only where it still fits. */
function backOf(lines: string[]): string {
  const blocks = blocksOf(lines)
    .map((b) => (b.beforeFigure ? { ...b, text: withoutDangling(b.text) } : b))
    .filter((b) => b.text)
  const plain = blocks.filter((b) => !b.callout)
  // A section that is nothing but callouts keeps them: no card at all would
  // be the worse loss.
  if (!plain.length) return clip(blocks.map((b) => b.text).join(ITEM))
  let room = MAX_BACK - plain.map((b) => b.text).join(' ').length
  const kept = blocks.filter((b) => {
    if (!b.callout) return true
    if (b.text.length + 1 > room) return false
    room -= b.text.length + 1
    return true
  })
  return clip(kept.map((b) => b.text).join(ITEM))
}

/** Turn a concept's markdown note into recall cards: the "big idea" blockquote + each ## section. */
export function cardsFromNotes(md: string, packId: string, conceptId: string): Flashcard[] {
  const lines = md.replace(/\r\n/g, '\n').split('\n')
  const cards: Flashcard[] = []

  const h1 = lines.find((l) => /^# /.test(l))
  const title = h1 ? stripInline(h1.slice(2)) : conceptId

  const at = lines.findIndex((l) => l.startsWith('> '))
  if (at >= 0) {
    let end = at
    while (end < lines.length && lines[end].startsWith('>')) end += 1
    cards.push({
      id: `${conceptId}::idea`,
      packId,
      conceptId,
      front: `Recall the core idea — ${title}`,
      back: backOf(lines.slice(at, end)),
      origin: 'note',
    })
  }

  let i = 0
  while (i < lines.length) {
    const m = /^## (.+)/.exec(lines[i])
    if (!m) {
      i += 1
      continue
    }
    const heading = stripInline(m[1])
    i += 1
    const from = i
    while (i < lines.length && !/^#/.test(lines[i])) i += 1
    const back = backOf(lines.slice(from, i))
    if (back && heading.toLowerCase() !== 'remember') {
      cards.push({
        id: `${conceptId}::${heading}`,
        packId,
        conceptId,
        front: `${title} — ${heading}`,
        back,
        origin: 'note',
      })
    }
  }
  return cards
}

/**
 * A quiz question becomes a card (prompt → correct answer + explanation) for
 * each concept it tests, once every one of them is learned: recall never asks
 * about something the learner has not met (specs/043). A question that does not
 * say what it tests may be about anything in its quiz, so it waits for all of it.
 */
export function cardsFromQuiz(
  session: QuizSession,
  packId: string,
  conceptId: string,
  learned: (conceptId: string) => boolean,
): Flashcard[] {
  return session.questions.flatMap((q, i) => {
    const about = q.conceptIds?.length ? q.conceptIds : session.conceptIds
    if (!about.includes(conceptId) || !about.every(learned)) return []
    return {
      id: `${session.id}::q${i}`,
      packId,
      conceptId,
      front: q.prompt,
      back: clip(stripInline(`${q.choices[q.answerIndex]} — ${stripFences(q.explanation)}`)),
      origin: 'quiz' as const,
    }
  })
}

/** Assemble every derivable card for one concept. Ephemeral — grades roll up to the concept. */
export async function deriveFlashcards(
  packPath: string,
  packId: string,
  conceptId: string,
  sessionFiles: string[],
  learned: (conceptId: string) => boolean,
): Promise<Flashcard[]> {
  const cards: Flashcard[] = []
  try {
    cards.push(...cardsFromNotes(await loadConcept(packPath, conceptId), packId, conceptId))
  } catch {
    // concept note missing — fall back to quiz-only cards
  }
  const sessions = await Promise.all(
    sessionFiles.map((f) => loadSession(packPath, f).catch(() => null)),
  )
  for (const s of sessions) {
    if (s?.kind === 'quiz') cards.push(...cardsFromQuiz(s, packId, conceptId, learned))
  }
  return cards
}

/** `n` of `list`, going on where the round before stopped, and round again from the end. */
function turn<T>(list: T[], round: number, n: number): T[] {
  return Array.from({ length: Math.min(n, list.length) }, (_, i) => list[(round * n + i) % list.length])
}

/**
 * The cards of one review: at most `size`, and the next ones each time, so that
 * every card gets its turn (specs/044). A note card and a quiz card are both
 * there whenever both exist; the kind with more cards takes the places left
 * over. Only the round decides, so the same review always asks the same.
 */
export function cardsForRound(cards: Flashcard[], round: number, size: number): Flashcard[] {
  const notes = cards.filter((c) => c.origin === 'note')
  const quiz = cards.filter((c) => c.origin === 'quiz')
  const more = notes.length >= quiz.length ? notes : quiz
  const fewer = more === notes ? quiz : notes
  const picked = new Set([...turn(more, round, size - (fewer.length ? 1 : 0)), ...turn(fewer, round, 1)])
  return cards.filter((c) => picked.has(c))
}
