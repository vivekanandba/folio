/**
 * Where the floor's halls stand (specs/017). Pure, so the property that
 * matters — no hall reaches into another — is tested without a canvas.
 *
 * The floor used to put fifteen halls on one ring. Adjacent circles
 * overlapped, and a hall's plaque and names were drawn over its neighbour's:
 * 38 colliding pairs of text at 360px. Now each hall has a FOOTPRINT — the
 * rectangle its circle, plaque and every concept name occupy, measured by the
 * caller — and the halls are packed so footprints never meet.
 */

/** Extents of a hall's footprint from its centre, all positive. */
export interface Footprint {
  left: number
  right: number
  top: number
  bottom: number
}

/**
 * Greedy spiral packing: the first hall at the origin, each next hall at the
 * first point on an outward spiral where its footprint, grown by `gap`, clears
 * every hall already placed. Catalog order is kept, so Hall 01 is the centre
 * of the museum and the halls grow outward in number order.
 *
 * Deterministic: the spiral is a fixed sequence of points.
 */
export function packHalls(feet: Footprint[], gap: number): { x: number; y: number }[] {
  // A NaN or infinite extent can never clear anything, and the search below
  // would spin forever on the main thread: refuse it here, loudly.
  if (!Number.isFinite(gap) || gap < 0) throw new Error(`packHalls: gap must be finite and >= 0, got ${gap}`)
  feet.forEach((f, i) => {
    for (const v of [f.left, f.right, f.top, f.bottom]) {
      if (!Number.isFinite(v) || v < 0) throw new Error(`packHalls: hall ${i} has a footprint extent of ${v}`)
    }
  })
  const placed: { x0: number; y0: number; x1: number; y1: number }[] = []
  const out: { x: number; y: number }[] = []
  // A step an eighth of the smallest footprint keeps the search fine enough to
  // pack snugly; the spiral's pitch equals the step, so every point of the
  // plane within the searched radius is within a step of a candidate.
  const smallest = Math.min(...feet.map((f) => Math.min(f.left + f.right, f.top + f.bottom)))
  const step = Math.max(4, smallest / 8)
  const clears = (x: number, y: number, f: Footprint): boolean =>
    placed.every((p) =>
      x + f.right + gap <= p.x0 || p.x1 + gap <= x - f.left ||
      y + f.bottom + gap <= p.y0 || p.y1 + gap <= y - f.top,
    )
  for (const f of feet) {
    let at = { x: 0, y: 0 }
    if (placed.length) {
      // Archimedean spiral r = pitch·θ/2π, sampled every `step` of arc length.
      let theta = 0
      for (;;) {
        const r = (step * theta) / (2 * Math.PI)
        const x = Math.round(r * Math.cos(theta))
        const y = Math.round(r * Math.sin(theta))
        if (clears(x, y, f)) { at = { x, y }; break }
        theta += r > step ? step / r : 1
      }
    }
    placed.push({ x0: at.x - f.left, y0: at.y - f.top, x1: at.x + f.right, y1: at.y + f.bottom })
    out.push(at)
  }
  return out
}

/**
 * Break `text` into lines no wider than `max` by `width`, at spaces. A single
 * word wider than `max` keeps its own line rather than being cut: a plaque
 * that overflows by a word is better than one that misspells a title.
 */
export function wrapWords(text: string, max: number, width: (s: string) => number): string[] {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word
    if (line && width(next) > max) {
      lines.push(line)
      line = word
    } else {
      line = next
    }
  }
  if (line) lines.push(line)
  return lines
}
