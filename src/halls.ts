// Every hall has a face (specs/016): one colour and one emblem per subject.
// Decided here and nowhere else, so the halls page, a hall's own page and
// (later) Today and the floor cannot disagree about what a hall looks like.

export const HALL_TONES = ['finance', 'ai', 'software', 'math', 'other'] as const
export type HallTone = (typeof HALL_TONES)[number]

/** Known subject → broad umbrella. Unmapped subjects fall back to a title-cased label. */
const SUBJECT_CATEGORY: Record<string, string> = {
  finance: 'Finance',
  equity: 'Finance',
  'system-design': 'Software',
}

/** A pack's category: explicit field, else subject map, else title-cased subject. */
export function hallCategory(meta: { category?: string; subject: string }): string {
  if (meta.category) return meta.category
  return (
    SUBJECT_CATEGORY[meta.subject] ??
    meta.subject.replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
  )
}

const CATEGORY_TONE: Record<string, HallTone> = {
  finance: 'finance',
  ai: 'ai',
  software: 'software',
  mathematics: 'math',
}

/**
 * A category's tone. Anything unmapped is 'other' — a neutral face, never a
 * borrowed one: a new subject wearing Finance's colour would tell the learner
 * something false about it.
 */
export function hallTone(category: string): HallTone {
  return CATEGORY_TONE[category.toLowerCase()] ?? 'other'
}

// Drawn, not emoji: emoji render as empty boxes wherever no emoji font is
// installed, which includes the browser that captures the screenshot baselines.
const EMBLEM: Record<HallTone, string> = {
  // rising bars on a baseline
  finance: '<path d="M5 26V16M13 26V10M21 26v-8M27 26V6"/><path d="M3 28h27"/>',
  // three nodes, two edges into a larger one
  ai: '<circle cx="7" cy="9" r="3"/><circle cx="7" cy="23" r="3"/><circle cx="24" cy="16" r="4"/><path d="M10 10l10 4M10 22l10-4"/>',
  // two services feeding a third
  software: '<rect x="4" y="5" width="10" height="8" rx="1.5"/><rect x="18" y="5" width="10" height="8" rx="1.5"/><rect x="11" y="19" width="10" height="8" rx="1.5"/><path d="M9 13v3h14v-3M16 16v3"/>',
  // axes and a curve
  math: '<path d="M4 28V4M4 28h24"/><path d="M6 24c5 0 6-16 11-16s5 10 10 10"/>',
  // a plain frame
  other: '<rect x="6" y="6" width="20" height="20" rx="3"/><path d="M11 16h10"/>',
}

/** The hall's emblem: decorative, since the hall's name always sits beside it. */
export function hallEmblem(tone: HallTone): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('class', 'hall-emblem')
  svg.setAttribute('viewBox', '0 0 32 32')
  svg.setAttribute('aria-hidden', 'true')
  svg.setAttribute('focusable', 'false')
  svg.innerHTML = EMBLEM[tone]
  return svg
}
