// In-page contrast audit (specs/016): every visible text against the colour
// actually behind it, in whichever theme the page is in. tools/contrast.py
// checks the PALETTE; this checks what the palette (and every hard-coded
// colour) became on screen — CON-VER-013: the property, asserted directly.
//
// Exported as source text: it runs inside the page via page.evaluate.
export const CONTRAST_AUDIT = `(() => {
  // rgb()/rgba(), and color(srgb r g b / a) — how Chrome reports a
  // color-mix() result. Anything else is UNREADABLE, which the caller treats
  // as a finding rather than skipping it (a skipped colour is a pass nobody
  // earned).
  const parse = (s) => {
    if (!s || s === 'transparent') return { r: 0, g: 0, b: 0, a: 0 }
    let m = s.match(/^rgba?\\(([^)]+)\\)$/)
    if (m) {
      const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number)
      if (p.slice(0, 3).some(Number.isNaN)) return null
      return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }
    }
    m = s.match(/^color\\(srgb ([^)]+)\\)$/)
    if (m) {
      const p = m[1].split(/[ /]+/).filter(Boolean).map(Number)
      if (p.slice(0, 3).some(Number.isNaN)) return null
      return { r: p[0] * 255, g: p[1] * 255, b: p[2] * 255, a: p.length > 3 ? p[3] : 1 }
    }
    return null
  }
  const over = (top, base) => ({
    r: top.r * top.a + base.r * (1 - top.a),
    g: top.g * top.a + base.g * (1 - top.a),
    b: top.b * top.a + base.b * (1 - top.a),
    a: 1,
  })
  const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 }
  const lum = (c) => 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b)
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05) }
  const stops = (img) => (img.match(/rgba?\\([^)]+\\)|color\\(srgb [^)]+\\)/g) || []).map(parse)

  // Every colour that could be behind el. Walking up: an element's OPAQUE
  // colours (its solid background, its gradients' opaque stops) are the
  // candidate bases, and stops there end the walk; translucent ones (a fading
  // gradient stop, an rgba wash) are optional layers over whatever base lies
  // beneath. Worst case over every combination.
  function backdrops(el) {
    let stacks = [[]] // translucent layers, front to back
    for (let a = el; a; a = a.parentElement) {
      const cs = getComputedStyle(a)
      const solid = parse(cs.backgroundColor)
      if (!solid) unreadable.push(cs.backgroundColor)
      const grads = cs.backgroundImage && cs.backgroundImage !== 'none' ? stops(cs.backgroundImage) : []
      // A gradient stop in a syntax stops() does not read (oklch(), lab()…)
      // would be dropped without a word: report the gradient instead.
      if (cs.backgroundImage && /(?:oklch|oklab|lab|lch|hsl|hwb|color)\\(/.test(cs.backgroundImage.replace(/rgba?\\([^)]+\\)|color\\(srgb [^)]+\\)/g, ''))) unreadable.push(cs.backgroundImage.slice(0, 60))
      // A faded box carrying its own background fades WITH its text toward
      // what lies behind it; folding opacity into the text alone would be
      // optimistic, so such a box is reported rather than guessed at.
      if (a !== el && Number(cs.opacity) < 1 && ((solid && solid.a > 0) || grads.length)) unreadable.push('opacity ' + cs.opacity + ' on a box with its own background (' + (a.className || a.tagName) + ')')
      const all = [...grads, ...(solid && solid.a > 0 ? [solid] : [])]
      const opaque = all.filter((c) => c.a >= 0.999)
      const trans = all.filter((c) => c.a > 0 && c.a < 0.999)
      if (trans.length) stacks = stacks.flatMap((st) => [st, ...trans.map((t) => [...st, t])])
      if (opaque.length) {
        return stacks.flatMap((st) => opaque.map((base) => st.reduceRight((c, layer) => over(layer, c), base)))
      }
    }
    const page = { r: 255, g: 255, b: 255, a: 1 }
    return stacks.map((st) => st.reduceRight((c, layer) => over(layer, c), page))
  }
  const unreadable = []
  /** Opacity multiplies down the tree: 0.8 on an ancestor fades the text too. */
  function opacityOf(el) {
    let o = 1
    for (let a = el; a; a = a.parentElement) o *= Number(getComputedStyle(a).opacity)
    return o
  }
  function hidden(el) {
    for (let a = el; a; a = a.parentElement) {
      const cs = getComputedStyle(a)
      if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return true
      if (a.hasAttribute('disabled') || a.getAttribute('aria-disabled') === 'true') return true
      if (cs.clip === 'rect(0px, 0px, 0px, 0px)' || (a.clientWidth <= 1 && a.clientHeight <= 1 && cs.overflow === 'hidden')) return true
    }
    return false
  }
  const fails = []
  let checked = 0
  const seen = new Set()
  // Visible text is read by sighted people whether or not it is aria-hidden,
  // so only what cannot be measured here (svg/canvas drawings) is left out.
  for (const el of document.querySelectorAll('main *, .topbar *, .tabbar *, dialog[open] *')) {
    if (el.closest('svg, canvas')) continue
    const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())
    if (!own) continue
    const r = el.getBoundingClientRect()
    if (!r.width || !r.height || hidden(el)) continue
    const cs = getComputedStyle(el)
    const parsed = parse(cs.color)
    if (!parsed) { fails.push(el.tagName.toLowerCase() + ' has a colour the audit cannot read: ' + cs.color); continue }
    const fg = { ...parsed, a: parsed.a * opacityOf(el) }
    const size = parseFloat(cs.fontSize)
    const bold = Number(cs.fontWeight) >= 700
    const min = size >= 24 || (size >= 18.66 && bold) ? 3 : 4.5
    let worst = Infinity, worstBg = null
    for (const bg of backdrops(el)) {
      const v = ratio(fg.a < 1 ? over(fg, bg) : fg, bg)
      if (v < worst) { worst = v; worstBg = bg }
    }
    checked++
    if (worst < min) {
      const name = el.tagName.toLowerCase() + (typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\\s+/).slice(0, 2).join('.') : '')
      const key = name + '|' + cs.color
      if (seen.has(key)) continue
      seen.add(key)
      const rgb = (c) => 'rgb(' + [c.r, c.g, c.b].map(Math.round).join(',') + ')'
      fails.push(name + ' "' + el.textContent.trim().slice(0, 28) + '" ' + worst.toFixed(2) + ':1 < ' + min + ' (' + cs.color + ' on ' + rgb(worstBg) + ')')
    }
  }
  for (const u of [...new Set(unreadable)].slice(0, 3)) fails.push('a background the audit cannot read: ' + u)
  return JSON.stringify({ checked, fails })
})()`
