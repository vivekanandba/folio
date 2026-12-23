import { prefersReducedMotion } from '../a11y'
import { loadCatalog, loadContentIndex, loadPackMeta } from '../content'
import { arrivalLine, loadingLine } from '../curator'
import { el, prettyId } from '../dom'
import { packHalls, wrapWords, type Footprint } from '../floor-layout'
import { hallCategory, hallTone, type HallTone } from '../halls'
import { getConceptState, loadProgress } from '../progress'
import { href } from '../router'
import { buildToday, isDue, masteryBand, today, type ConceptRef } from '../srs'

/**
 * The museum floor — navigation as space. Every concept across every pack is
 * a lamp on a pannable, zoomable canvas: dark = unvisited, warm = shaky,
 * blue = developing, bright teal = solid; a pulsing ring means it's due for
 * review. Halls (packs) are radial clusters; brass wires are the cross-links
 * written inside concept markdown. Click a lamp to walk into the exhibit.
 *
 * A11y: the canvas is aria-hidden; a full list-of-links mirror lives beneath
 * it ("Every exhibit, as a list"), which is also the keyboard path.
 */

interface FloorNode {
  packId: string
  conceptId: string
  label: string
  /** The name, wrapped to at most LABEL_MAX world units a line. */
  lines: string[]
  x: number
  y: number
  band: 'unvisited' | 'shaky' | 'developing' | 'solid'
  due: boolean
}

interface Hall {
  packId: string
  title: string
  num: string
  tone: HallTone
  x: number
  y: number
  r: number
  /** What the hall occupies with every name drawn, from its centre. */
  foot: Footprint
  /** The plaque, wrapped to the hall's width. */
  lines: string[]
}

/**
 * Which names the floor draws at a zoom (specs/016). Zoomed out — a whole
 * museum's fit-all is ~0.17 on a phone and ~0.3 on a desktop since the halls
 * were packed (specs/017) — names would be a few pixels high: a hall is its
 * number, in its colour, and the chips under the canvas say which number is
 * which. Names come with zoom, and the halls are packed so that from this
 * scale up no name reaches another hall's.
 */
export const NAMES_MIN_SCALE = 0.75
export function labelPolicy(scale: number): { hallTitle: boolean; conceptNames: boolean } {
  const near = scale >= NAMES_MIN_SCALE
  return { hallTitle: near, conceptNames: near }
}

/**
 * A hall's name from far away: "HALL 07", or "07" once the words would be
 * wider than the narrowest hall. All halls change together, so a number never
 * looks like another kind of thing. With 33 halls a 360px screen shows the
 * whole museum so small that "HALL 01" ran into "HALL 02" (specs/031).
 */
export function farPlaque(num: string, wordWidth: number, room: number): string {
  return wordWidth <= room ? `HALL ${num}` : num
}

/** Text sizes on screen at a zoom: a floor so names stay legible zoomed out. */
const plaquePx = (scale: number): number => Math.max(10, 11 * scale)
const labelPx = (scale: number): number => Math.max(9, 11 * scale)
const plaqueFont = (px: number): string => `500 ${px}px "IBM Plex Mono", ui-monospace, monospace`
const labelFont = (px: number): string => `600 ${px}px "DM Sans", system-ui, sans-serif`
/** Plaque lines sit this far apart, in font sizes. */
const LINE_GAP = 1.25
/** A concept name wraps past this many world units, so a long name on a
 *  side lamp does not widen its hall's footprint past its ring. */
const LABEL_MAX = 120
/** A hovered lamp grows to this radius (world units); the footprint uses it. */
const LAMP_R_HOVER = 13
/** World units kept clear between two halls' footprints. */
export const HALL_GAP = 24

/**
 * A hall colour as rgba(), read from the stylesheet's token (one copy of the
 * palette) AS SEEN BY `from` — the canvas's own box. The floor's panel is a
 * vitrine: by day it keeps the night tokens, and reading them from the page
 * root instead drew day colours on the dark floor (AI at 3.24:1).
 */
function hallRgba(tone: HallTone, alpha: number, from: Element): string {
  let hex = ''
  try {
    hex = getComputedStyle(from).getPropertyValue(`--hall-${tone}`).trim()
  } catch {
    /* no stylesheet (tests): fall back to brass below */
  }
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex)
  const [r, g, b] = m ? m.slice(1).map((h) => parseInt(h, 16)) : [201, 168, 106]
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

const BAND_FILL: Record<FloorNode['band'], string> = {
  unvisited: '#3a352f',
  shaky: '#e5b567',
  developing: '#8ab4f8',
  solid: '#4fd1c5',
}
const BAND_GLOW: Record<FloorNode['band'], number> = {
  unvisited: 0,
  shaky: 10,
  developing: 14,
  solid: 20,
}


export async function renderFloor(root: HTMLElement): Promise<void> {
  // Where the learner asked to be, read before anything is awaited: a floor
  // that finishes loading after they left must not paint over their page.
  const wantedAt = location.hash
  const left = (): boolean => location.hash !== wantedAt
  root.replaceChildren(el('p', { class: 'muted' }, [loadingLine('floor')]))
  const catalog = await loadCatalog()
  const metas = await Promise.all(catalog.packs.map((ref) => loadPackMeta(ref.path)))

  const canvas = document.createElement('canvas')
  canvas.className = 'floor-canvas'
  canvas.setAttribute('aria-hidden', 'true')
  const ctx = canvas.getContext('2d')

  // Measure in the fonts that will draw. The webfonts arrive with
  // display=swap, so measuring on first paint would size every footprint in
  // the fallback; wait for them, but never longer than a moment (offline,
  // or the font host unreachable: the fallback is then what draws).
  //
  // On a cold first load the font stylesheet itself may not have arrived, so
  // the set holds no such face and load() answers [] at once: then wait for
  // the set to settle as well, inside the same bound.
  const fonts = (document as Document & { fonts?: FontFaceSet }).fonts
  if (fonts?.load) {
    const both = (): Promise<FontFace[][]> => Promise.all([fonts.load(plaqueFont(10)), fonts.load(labelFont(9))])
    let timer: ReturnType<typeof setTimeout> | undefined
    await Promise.race([
      both()
        // ready settling does not itself load a face nothing has used yet:
        // ask again once the stylesheet's faces are known.
        .then((found) => (found.some((f) => f.length === 0) ? fonts.ready.then(both) : undefined))
        .catch(() => undefined),
      new Promise((resolve) => { timer = setTimeout(resolve, 1500) }),
    ])
    clearTimeout(timer)
  }
  // The learner may have left while the floor loaded or waited: painting now
  // would put the floor over the page they went to (review of PR #87).
  if (left()) return

  // ---- layout: concepts on a ring per hall, halls packed by footprint -----
  // Text width in WORLD units at the names threshold. That is the worst case:
  // below it only "HALL nn" is drawn, and above it the font grows no faster
  // than the zoom (size = max(floor, k·scale)), so text takes fewer world units.
  // Measured with the canvas when there is one; a 0.6em average otherwise.
  // The 10% margin absorbs a webfont that arrives after this measurement
  // and draws slightly wider than the fallback it was measured in.
  const S = NAMES_MIN_SCALE
  const worldWidth = (text: string, font: string, px: number): number => {
    let w = text.length * px * 0.6
    if (ctx) {
      ctx.font = font
      w = ctx.measureText(text).width
    }
    return (w * 1.1) / S
  }
  const halls: Hall[] = []
  const nodes: FloorNode[] = []
  const t = today()
  const local: { hall: number; dx: number; dy: number; node: FloorNode }[] = []

  metas.forEach((meta, i) => {
    const conceptR = 68 + meta.concepts.length * 9
    const r = conceptR + 34
    const num = String(i + 1).padStart(2, '0')
    const pPx = plaquePx(S)
    const lPx = labelPx(S)
    const lines = wrapWords(`HALL ${num} — ${meta.title.toUpperCase()}`, 2 * r, (s) => worldWidth(s, plaqueFont(pPx), pPx))
    const plaqueW = Math.max(...lines.map((l) => worldWidth(l, plaqueFont(pPx), pPx)))
    const foot: Footprint = {
      left: Math.max(r, plaqueW / 2),
      right: Math.max(r, plaqueW / 2),
      // Last line's baseline 8px above the circle; earlier lines above it.
      top: r + (8 + (lines.length - 1) * LINE_GAP * pPx + pPx) / S,
      bottom: r,
    }
    meta.concepts.forEach((cid, j) => {
      const a = (j / meta.concepts.length) * Math.PI * 2 - Math.PI / 2 + i
      const dx = Math.cos(a) * conceptR
      const dy = Math.sin(a) * conceptR
      const label = prettyId(cid)
      const lines = wrapWords(label, LABEL_MAX, (w) => worldWidth(w, labelFont(lPx), lPx))
      // A name is drawn centred 13px below its lamp, a line per LINE_GAP;
      // the lamp is at its largest when hovered.
      const half = Math.max(...lines.map((l) => worldWidth(l, labelFont(lPx), lPx))) / 2
      foot.left = Math.max(foot.left, half - dx)
      foot.right = Math.max(foot.right, dx + half)
      foot.bottom = Math.max(foot.bottom, dy + LAMP_R_HOVER + (13 + (lines.length - 1) * LINE_GAP * lPx + 0.3 * lPx) / S)
      const st = getConceptState(meta.id, cid)
      const band = st?.learnedAt || (st?.reviewCount ?? 0) > 0 ? masteryBand(st!.mastery) : 'unvisited'
      const node: FloorNode = {
        packId: meta.id,
        conceptId: cid,
        label,
        lines,
        x: 0,
        y: 0,
        band,
        due: isDue(st, t),
      }
      nodes.push(node)
      local.push({ hall: i, dx, dy, node })
    })
    halls.push({ packId: meta.id, title: meta.title, num, tone: hallTone(hallCategory(meta)), x: 0, y: 0, r, foot, lines })
  })
  packHalls(halls.map((h) => h.foot), HALL_GAP).forEach((p, i) => {
    halls[i].x = p.x
    halls[i].y = p.y
  })
  for (const { hall, dx, dy, node } of local) {
    node.x = halls[hall].x + dx
    node.y = halls[hall].y + dy
  }

  // ---- edges, precomputed ------------------------------------------------
  // Previously this fetched every concept's markdown to find cross-links:
  // 73 requests and ~500 KB on the home page, growing with every pack added,
  // to draw a few dozen lines. The index ships the same links in ~4 KB.
  const edges: [FloorNode, FloorNode][] = []
  const nodeIndex = new Map(nodes.map((n) => [`${n.packId}::${n.conceptId}`, n]))
  const index = await loadContentIndex()
  for (const [a, b] of index.edges) {
    const from = nodeIndex.get(a)
    const to = nodeIndex.get(b)
    if (from && to && from !== to) edges.push([from, to])
  }

  // ---- canvas -------------------------------------------------------------
  const reduced = prefersReducedMotion()

  // view transform: screen = world * scale + offset
  let scale = 1
  let ox = 0
  let oy = 0
  let dpr = 1
  let hovered: FloorNode | null = null
  let laidOut = false


  const wrap = el('div', { class: 'floor-wrap' })
  const tip = el('div', { class: 'floor-tip', hidden: 'true' })

  /** The whole museum in view: the scale and offsets fitAll would set. */
  function fitView(): { scale: number; ox: number; oy: number } {
    const pad = 60
    const xs = [...halls.map((h) => h.x - h.foot.left), ...halls.map((h) => h.x + h.foot.right)]
    const ys = [...halls.map((h) => h.y - h.foot.top), ...halls.map((h) => h.y + h.foot.bottom)]
    const minX = Math.min(...xs) - pad
    const maxX = Math.max(...xs) + pad
    const minY = Math.min(...ys) - pad
    const maxY = Math.max(...ys) + pad
    const w = canvas.width / dpr
    const h = canvas.height / dpr
    const k = Math.min(w / (maxX - minX), h / (maxY - minY))
    return { scale: k, ox: w / 2 - ((minX + maxX) / 2) * k, oy: h / 2 - ((minY + maxY) / 2) * k }
  }
  function fitAll(): void {
    const v = fitView()
    scale = v.scale
    ox = v.ox
    oy = v.oy
  }
  /** Zooming out stops at the whole museum: further out there is nothing more
   *  to see. */
  const minScale = (): number => Math.min(0.3, fitView().scale)

  /** Fly the view to one hall — the phone way to walk the museum. */
  function focusHall(hall: Hall): void {
    const w = canvas.width / dpr
    const h = canvas.height / dpr
    const pad = 44
    const fw = hall.foot.left + hall.foot.right
    const fh = hall.foot.top + hall.foot.bottom
    const fit = Math.min((w - pad) / fw, (h - pad) / fh)
    // Opening a hall is asking to read it: never below the names threshold.
    // e2e opens every hall at 360px and requires all its names on the canvas.
    // The widest (Hall 01, twelve concepts) has 18px to spare either side there (measured); it is
    // wider than a 320px phone's canvas, where the learner pans (specs/017).
    scale = Math.min(Math.max(fit, NAMES_MIN_SCALE), 2.2)
    // Centre the footprint, not the circle: the plaque above is part of it.
    ox = w / 2 - (hall.x + (hall.foot.right - hall.foot.left) / 2) * scale
    oy = h / 2 - (hall.y + (hall.foot.bottom - hall.foot.top) / 2) * scale
    draw(performance.now())
  }

  function resize(): void {
    const w = wrap.clientWidth || 600
    // Portrait phones get a taller canvas — a radial map hates letterbox.
    const h = w < 520
      ? Math.min(520, Math.max(420, Math.round(w * 1.15)))
      : Math.min(560, Math.max(380, Math.round(w * 0.72)))
    dpr = Math.min(window.devicePixelRatio || 1, 2)
    canvas.width = Math.round(w * dpr)
    canvas.height = Math.round(h * dpr)
    canvas.style.height = `${h}px`
    if (!laidOut) {
      laidOut = true
      // On a narrow screen, open INSIDE a hall (the one with due lamps if
      // any) instead of an unreadable fit-all; wide screens see the museum.
      if (w < 520 && halls.length) {
        const due = nodes.find((n) => n.due)
        focusHall(halls.find((h2) => h2.packId === due?.packId) ?? halls[0])
      } else {
        fitAll()
      }
    }
    draw(performance.now())
  }

  function draw(now: number): void {
    if (!ctx) return
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    // The zoom, readable from outside: the e2e checks the label policy at a
    // known scale rather than at whatever fit-all happens to give.
    canvas.dataset.scale = scale.toFixed(3)
    ctx.clearRect(0, 0, canvas.width / dpr, canvas.height / dpr)
    const sx = (x: number): number => x * scale + ox
    const sy = (y: number): number => y * scale + oy

    // hall rings + plaques
    const cw = canvas.width / dpr
    const names = labelPolicy(scale)
    // On-screen width every hall has to itself, on both sides of its centre.
    const room = Math.min(...halls.map((h) => 2 * Math.min(h.foot.left, h.foot.right))) * scale
    ctx.font = plaqueFont(plaquePx(scale))
    const wordWidth = ctx.measureText('HALL 00').width
    for (const hall of halls) {
      // Each hall's region in its subject's colour: a faint wash and a ring.
      ctx.beginPath()
      ctx.arc(sx(hall.x), sy(hall.y), hall.r * scale, 0, Math.PI * 2)
      ctx.fillStyle = hallRgba(hall.tone, 0.06, wrap)
      ctx.fill()
      ctx.strokeStyle = hallRgba(hall.tone, 0.45, wrap)
      ctx.setLineDash([5, 7])
      ctx.lineWidth = 1
      ctx.stroke()
      ctx.setLineDash([])
      ctx.fillStyle = hallRgba(hall.tone, 0.95, wrap)
      const px = plaquePx(scale)
      ctx.font = plaqueFont(px)
      ctx.textAlign = 'center'
      // Zoomed out, a hall is its number (labelPolicy); up close, its plaque,
      // wrapped to the hall's width at layout. A number is nudged inside the
      // canvas when its hall is in view (never a far-off hall's, which would
      // caption someone else's lamps). A titled plaque is never nudged: its
      // place is part of the hall's footprint, and moving it would carry it
      // onto a neighbour's names (review of PR #87).
      const plaque = names.hallTitle ? hall.lines : [farPlaque(hall.num, wordWidth, room)]
      let tw = 0
      for (const line of plaque) tw = Math.max(tw, ctx.measureText(line).width)
      const anchorX = sx(hall.x)
      const anchorY = sy(hall.y - hall.r) - 8
      const tx = names.hallTitle ? anchorX : Math.min(Math.max(anchorX, tw / 2 + 6), cw - tw / 2 - 6)
      const ch = canvas.height / dpr
      if (Math.abs(tx - anchorX) < 90 && anchorY > -20 && anchorY < ch + 20) {
        for (let k = 0; k < plaque.length; k++) {
          ctx.fillText(plaque[k], tx, anchorY - (plaque.length - 1 - k) * LINE_GAP * px)
        }
      }
    }

    // cross-link wires
    ctx.strokeStyle = 'rgba(201, 168, 106, 0.35)'
    ctx.lineWidth = 1.2
    ctx.setLineDash([4, 5])
    for (const [a, b] of edges) {
      ctx.beginPath()
      ctx.moveTo(sx(a.x), sy(a.y))
      ctx.lineTo(sx(b.x), sy(b.y))
      ctx.stroke()
    }
    ctx.setLineDash([])

    // lamps
    for (const n of nodes) {
      const r = (n === hovered ? LAMP_R_HOVER : 10) * scale
      const x = sx(n.x)
      const y = sy(n.y)
      // due pulse ring
      if (n.due) {
        const pulse = reduced ? 0.5 : (Math.sin(now / 450) + 1) / 2
        ctx.beginPath()
        ctx.arc(x, y, r + 5 + pulse * 4, 0, Math.PI * 2)
        ctx.strokeStyle = `rgba(244, 162, 107, ${0.35 + pulse * 0.4})`
        ctx.lineWidth = 2
        ctx.stroke()
      }
      ctx.save()
      ctx.shadowColor = BAND_FILL[n.band]
      ctx.shadowBlur = BAND_GLOW[n.band] * scale
      ctx.beginPath()
      ctx.arc(x, y, r, 0, Math.PI * 2)
      ctx.fillStyle = BAND_FILL[n.band]
      ctx.fill()
      ctx.restore()
      ctx.beginPath()
      ctx.arc(x, y, r, 0, Math.PI * 2)
      ctx.strokeStyle = n.band === 'unvisited' ? '#57534e' : 'rgba(242, 237, 228, 0.5)'
      ctx.lineWidth = 1.2
      ctx.stroke()
      // label — culled when zoomed out (the lamps stay; names come with zoom).
      // Zoomed out, a hovered lamp is named by the tooltip instead: drawn at
      // that scale its name would be wider than the halls it crosses.
      if (names.conceptNames) {
        const px = labelPx(scale)
        ctx.fillStyle = n === hovered ? '#f2ede4' : 'rgba(197, 189, 177, 0.85)'
        ctx.font = labelFont(px)
        ctx.textAlign = 'center'
        for (let k = 0; k < n.lines.length; k++) ctx.fillText(n.lines[k], x, y + r + 13 + k * LINE_GAP * px)
      }
    }
  }

  // gentle pulse loop only when due lamps exist and motion is allowed
  const hasDue = nodes.some((n) => n.due)
  let raf = 0
  let everConnected = false
  function loop(now: number): void {
    raf = 0
    if (!canvas.isConnected) {
      if (everConnected) {
        // navigated away — release the page's listeners
        document.removeEventListener('visibilitychange', onVisibility)
        return
      }
      raf = requestAnimationFrame(loop)
      return
    }
    everConnected = true
    if (document.hidden) return
    draw(now)
    if (hasDue && !reduced) raf = requestAnimationFrame(loop)
  }
  const onVisibility = (): void => {
    if (!document.hidden && !raf && canvas.isConnected) raf = requestAnimationFrame(loop)
  }
  document.addEventListener('visibilitychange', onVisibility)

  // ---- interactions -------------------------------------------------------
  function toWorld(e: PointerEvent | WheelEvent): { x: number; y: number } {
    const rect = canvas.getBoundingClientRect()
    return {
      x: (e.clientX - rect.left - ox) / scale,
      y: (e.clientY - rect.top - oy) / scale,
    }
  }

  function nodeAt(wx: number, wy: number): FloorNode | null {
    let best: FloorNode | null = null
    // Hit radius in SCREEN pixels (finger-sized), converted to world units —
    // zoomed out, lamps would otherwise be impossible to tap.
    let bestD = 24 / scale
    for (const n of nodes) {
      const d = Math.hypot(n.x - wx, n.y - wy)
      if (d < bestD) { best = n; bestD = d }
    }
    return best
  }

  let dragging = false
  let moved = false
  let lastX = 0
  let lastY = 0
  // two-finger pinch state
  const pointers = new Map<number, { x: number; y: number }>()
  let pinchDist = 0

  const applyZoom = (factor: number, cx: number, cy: number): void => {
    // Never let the floor push a zoom the other way: after a rotation the
    // whole-museum scale can sit above where the learner already is.
    const next = Math.max(Math.min(minScale(), scale), Math.min(3.5, scale * factor))
    const applied = next / scale
    scale = next
    // keep the point under the gesture fixed
    ox = cx - (cx - ox) * applied
    oy = cy - (cy - oy) * applied
  }

  canvas.addEventListener('pointerdown', (e) => {
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()]
      pinchDist = Math.hypot(a.x - b.x, a.y - b.y)
      moved = true // a pinch is never a tap
      dragging = false
      return
    }
    dragging = true
    moved = false
    lastX = e.clientX
    lastY = e.clientY
    canvas.setPointerCapture(e.pointerId)
  })
  canvas.addEventListener('pointermove', (e) => {
    if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pointers.size === 2) {
      // pinch: zoom about the midpoint
      const [a, b] = [...pointers.values()]
      const dist = Math.hypot(a.x - b.x, a.y - b.y)
      if (pinchDist > 0 && dist > 0) {
        const rect = canvas.getBoundingClientRect()
        applyZoom(dist / pinchDist, (a.x + b.x) / 2 - rect.left, (a.y + b.y) / 2 - rect.top)
        draw(performance.now())
      }
      pinchDist = dist
      return
    }
    if (dragging) {
      const dx = e.clientX - lastX
      const dy = e.clientY - lastY
      if (Math.abs(dx) + Math.abs(dy) > 3) moved = true
      ox += dx
      oy += dy
      lastX = e.clientX
      lastY = e.clientY
      draw(performance.now())
    } else {
      const w = toWorld(e)
      const hit = nodeAt(w.x, w.y)
      if (hit !== hovered) {
        hovered = hit
        canvas.style.cursor = hit ? 'pointer' : 'grab'
        if (hit) {
          tip.textContent = `${hit.label} — ${hit.due ? 'due for review' : hit.band}`
          tip.removeAttribute('hidden')
          tip.style.left = `${hit.x * scale + ox}px`
          tip.style.top = `${hit.y * scale + oy - 34}px`
        } else {
          tip.setAttribute('hidden', 'true')
        }
        draw(performance.now())
      }
    }
  })
  canvas.addEventListener('pointerup', (e) => {
    pointers.delete(e.pointerId)
    if (pointers.size < 2) pinchDist = 0
    dragging = false
    if (!moved && pointers.size === 0) {
      const w = toWorld(e)
      const hit = nodeAt(w.x, w.y)
      if (hit) location.hash = href({ name: 'concept', packId: hit.packId, conceptId: hit.conceptId }).slice(1)
    }
  })
  canvas.addEventListener('pointercancel', (e) => {
    pointers.delete(e.pointerId)
    if (pointers.size < 2) pinchDist = 0
    dragging = false
  })
  canvas.addEventListener('pointerleave', () => {
    hovered = null
    tip.setAttribute('hidden', 'true')
    draw(performance.now())
  })
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault()
    const rect = canvas.getBoundingClientRect()
    applyZoom(e.deltaY < 0 ? 1.12 : 1 / 1.12, e.clientX - rect.left, e.clientY - rect.top)
    draw(performance.now())
  }, { passive: false })

  const zoomBtn = (label: string, factor: number): HTMLElement => {
    const b = el('button', { class: 'ghost floor-zoom', type: 'button', 'aria-label': label === '+' ? 'Zoom in' : label === '−' ? 'Zoom out' : 'Fit all' }, [label])
    b.addEventListener('click', () => {
      if (factor === 0) fitAll()
      else applyZoom(factor, canvas.width / dpr / 2, canvas.height / dpr / 2) // zoom about the centre
      draw(performance.now())
    })
    return b
  }

  // ---- hall chips: fly to a hall (THE way to walk the floor on a phone) ---
  const hallChips = el('div', { class: 'floor-chips', role: 'group', 'aria-label': 'Jump to a hall' }, [
    ...halls.map((hall) => {
      const chip = el('button', { class: `ghost floor-chip hall-${hall.tone}`, type: 'button', title: hall.title }, [
        el('span', { class: 'floor-chip-num' }, [hall.num]),
        el('span', { class: 'floor-chip-title' }, [hall.title]),
      ])
      chip.addEventListener('click', () => focusHall(hall))
      return chip
    }),
    (() => {
      const all = el('button', { class: 'ghost floor-chip', type: 'button' }, ['Whole museum'])
      all.addEventListener('click', () => { fitAll(); draw(performance.now()) })
      return all
    })(),
  ])

  // ---- a11y/keyboard mirror ----------------------------------------------
  const listSections = metas.map((meta, i) => {
    const items = meta.concepts.map((cid) => {
      const n = nodeIndex.get(`${meta.id}::${cid}`)
      const status = n?.due ? ' — due for review' : n && n.band !== 'unvisited' ? ` — ${n.band}` : ' — unvisited'
      return el('li', {}, [
        el('a', { href: href({ name: 'concept', packId: meta.id, conceptId: cid }) }, [prettyId(cid)]),
        el('span', { class: 'muted small' }, [status]),
      ])
    })
    return el('div', {}, [
      el('h3', {}, [`Hall ${String(i + 1).padStart(2, '0')} — ${meta.title}`]),
      el('ul', { class: 'floor-list' }, items),
    ])
  })

  const legend = el('div', { class: 'floor-legend' }, [
    legendDot('#3a352f', 'unvisited'),
    legendDot('#e5b567', 'shaky'),
    legendDot('#8ab4f8', 'developing'),
    legendDot('#4fd1c5', 'solid'),
    el('span', { class: 'viz-legend-item' }, [
      el('i', { class: 'viz-swatch floor-due-swatch' }),
      'pulsing = due',
    ]),
  ])

  // --- the home strip: due count + ways deeper into the museum ------------
  const store = loadProgress()
  const allRefs: ConceptRef[] = metas.flatMap((m) => m.concepts.map((cid) => ({ packId: m.id, conceptId: cid })))
  const queue = buildToday(store.concepts, allRefs)
  const dueCount = queue.length
  const homeStrip = el('div', { class: 'floor-strip' }, [
    // With nothing due a review would be empty; Today says what to learn next.
    dueCount > 0
      ? el('a', { class: 'primary', href: href({ name: 'review' }) }, [`Review ${dueCount} due concept${dueCount === 1 ? '' : 's'}`])
      : el('a', { class: 'primary', href: href({ name: 'today' }) }, ['Learn something new']),
    el('a', { class: 'ghost floor-halls-link', href: href({ name: 'hub' }) }, ['Browse the halls →']),
    el('a', { class: 'ghost floor-halls-link', href: href({ name: 'report' }) }, ['Curator’s report']),
  ])

  wrap.append(canvas, tip)
  root.replaceChildren(
    el('header', { class: 'page-header floor-head' }, [
      el('h1', {}, ['The Folio Museum']),
      // The museum greets you. Pure copy from the clock it is handed, so the
      // screenshot gate can pin the hour rather than recapture by the day.
      el('p', { class: 'floor-greeting' }, [arrivalLine(new Date())]),
      el('p', { class: 'muted floor-sub' }, [
        'Every concept is a lamp — dark is unvisited, pulsing is due. Drag to walk, scroll to lean in, tap to enter.',
      ]),
    ]),
    homeStrip,
    hallChips,
    wrap,
    el('div', { class: 'floor-controls' }, [
      zoomBtn('+', 1.25),
      zoomBtn('−', 0.8),
      zoomBtn('Fit', 0),
      legend,
    ]),
    el('details', { class: 'deeper floor-mirror' }, [
      el('summary', {}, ['Every exhibit, as a list']),
      ...listSections,
    ]),
  )

  new ResizeObserver(() => resize()).observe(wrap)
  resize()
  raf = requestAnimationFrame(loop)
}

function legendDot(color: string, label: string): HTMLElement {
  return el('span', { class: 'viz-legend-item' }, [
    el('i', { class: 'viz-swatch', style: `background:${color};border-radius:999px` }),
    label,
  ])
}
