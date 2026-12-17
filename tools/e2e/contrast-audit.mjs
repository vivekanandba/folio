// In-page contrast audit (specs/016): every visible text against the colour
// actually behind it, in whichever theme the page is in. tools/contrast.py
// checks the PALETTE; this checks what the palette (and every hard-coded
// colour) became on screen — CON-VER-013: the property, asserted directly.
//
// Exported as source text: it runs inside the page via page.evaluate.
export const CONTRAST_AUDIT = `(() => {
  const parse = (s) => {
    const m = s && s.match(/rgba?\\(([^)]+)\\)/)
    if (!m) return null
    const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number)
    return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }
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
  const stops = (img) => (img.match(/rgba?\\([^)]+\\)/g) || []).map(parse)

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
      const grads = cs.backgroundImage && cs.backgroundImage !== 'none' ? stops(cs.backgroundImage) : []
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
  for (const el of document.querySelectorAll('main *, .topbar *, .tabbar *')) {
    if (el.closest('svg, canvas, [aria-hidden="true"]')) continue
    const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())
    if (!own) continue
    const r = el.getBoundingClientRect()
    if (!r.width || !r.height || hidden(el)) continue
    const cs = getComputedStyle(el)
    const fg = parse(cs.color)
    if (!fg) continue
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
  return JSON.stringify({ checked, fails })
})()`
