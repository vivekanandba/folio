// Can a question be answered by the look of its options? Pure, like
// referential.ts: parsed data in, a report out (specs/046-fair-options).
//
// Length is all a program can measure here. Whether an option reads naturally,
// or gives itself away in some other manner, is for the person who writes it.

import type { LintIssue, PackInput } from './referential.ts'

/** Every miss is an error, since all packs met the targets (2026-12-25). `false` only reports. */
export const FAIR_OPTIONS_BLOCK: boolean = true

/** The correct option may be the longest, or the shortest, in this share of questions. */
export const MAX_SHARE = 0.35
/** How long it may be on average, measured in wrong options. */
export const RATIO = { min: 0.8, max: 1.25 }

type Kind = 'quiz' | 'detective'

export interface OptionQuestion {
  kind: Kind
  choices: string[]
  answerIndex: number
  /** Names what it tests. A detective's session does that for its one question. */
  tagged: boolean
}

export interface OptionMeasure {
  questions: number
  /** Questions whose correct option is longer than every other. A tie does not count. */
  longest: number
  /** The same for shorter. */
  shortest: number
  /** Mean over the questions of: correct length / mean length of the wrong ones. */
  ratio: number
  untagged: number
}

/** Characters as a reader sees them: without markdown's marks and link targets. */
export function shownLength(option: string): number {
  const shown = option
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/\*(\S(?:.*?\S)?)\*/g, '$1')
    .trim()
  return [...shown].length
}

/** The questions of one session that can be measured; broken ones are lintPack's to report. */
export function optionQuestions(data: PackInput['sessions'][number]['data']): OptionQuestion[] {
  const kind = data?.kind
  if (kind !== 'quiz' && kind !== 'detective') return []
  const list = kind === 'detective' ? [data] : Array.isArray(data.questions) ? data.questions : []
  return list
    .filter((q: OptionQuestion | null) =>
      Array.isArray(q?.choices) && q.choices.length > 1 &&
      q.choices.every((c) => typeof c === 'string' && shownLength(c) > 0) &&
      q.choices[q.answerIndex] !== undefined)
    .map((q: OptionQuestion & { conceptIds?: unknown }) => ({
      kind,
      choices: q.choices,
      answerIndex: q.answerIndex,
      tagged: kind === 'detective' || (Array.isArray(q.conceptIds) && q.conceptIds.length > 0),
    }))
}

export function measureOptions(questions: OptionQuestion[]): OptionMeasure {
  const m: OptionMeasure = { questions: questions.length, longest: 0, shortest: 0, ratio: 0, untagged: 0 }
  for (const q of questions) {
    const wrong = q.choices.map(shownLength)
    const [right] = wrong.splice(q.answerIndex, 1)
    if (right > Math.max(...wrong)) m.longest += 1
    if (right < Math.min(...wrong)) m.shortest += 1
    m.ratio += right / (wrong.reduce((a, b) => a + b, 0) / wrong.length) / questions.length
    if (!q.tagged) m.untagged += 1
  }
  return m
}

/** The targets a set of questions misses, in words. Empty when it meets them all. */
export function optionMisses(m: OptionMeasure): string[] {
  if (!m.questions) return []
  const misses: string[] = []
  if (m.longest / m.questions > MAX_SHARE) misses.push('the correct option is too often the longest')
  if (m.shortest / m.questions > MAX_SHARE) misses.push('the correct option is too often the shortest')
  if (m.ratio < RATIO.min) misses.push('the correct options are too short')
  if (m.ratio > RATIO.max) misses.push('the correct options are too long')
  if (m.untagged) misses.push('quiz questions without conceptIds')
  return misses
}

/** Every kind, all questions together, then every pack: lines to print, and the misses as errors. */
export function optionReport(packs: PackInput[]): { lines: string[]; issues: LintIssue[] } {
  const perPack = packs.map((p) => ({
    name: p.packId,
    questions: p.sessions.flatMap((s) => optionQuestions(s.data)),
  }))
  const all = perPack.flatMap((p) => p.questions)
  const rows = [
    { name: 'quiz', questions: all.filter((q) => q.kind === 'quiz') },
    { name: 'detective', questions: all.filter((q) => q.kind === 'detective') },
    { name: 'overall', questions: all },
    ...perPack,
  ].filter((r) => r.questions.length)

  const lines: string[] = []
  const issues: LintIssue[] = []
  for (const { name, questions } of rows) {
    const m = measureOptions(questions)
    const misses = optionMisses(m)
    const n = m.questions
    lines.push(
      `${misses.length ? 'MISS' : 'ok  '}  ${name}: longest ${m.longest}/${n}, shortest ${m.shortest}/${n}, ` +
      `length ×${m.ratio.toFixed(2)}, untagged ${m.untagged}`,
    )
    for (const miss of misses) issues.push({ level: 'error', file: `fair options, ${name}`, message: miss })
  }
  return { lines, issues }
}
