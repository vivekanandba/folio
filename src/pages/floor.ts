import { prefersReducedMotion } from '../a11y'
import { loadCatalog, loadContentIndex, loadPackMeta } from '../content'
import { arrivalLine, loadingLine } from '../curator'
import { el, prettyId } from '../dom'
import { hallCategory, hallTone, type HallTone } from '../halls'
import { getConceptState, loadProgress } from '../progress'
import { href } from '../router'
import { buildToday, masteryBand, today, type ConceptRef } from '../srs'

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
}

/**
 * Which names the floor draws at a zoom (specs/016). Zoomed out — a phone's
 * fit-all is ~0.3, a desktop's ~0.43 — fifteen hall circles overlap, their
 * centres ~63px apart on screen, so no name fits: a hall is its number, in its
 * colour, and the chips under the canvas say which number is which. Names
 * come with zoom.
 */
export const NAMES_MIN_SCALE = 0.75
export function labelPolicy(scale: number): { hallTitle: boolean; conceptNames: boolean } {
  const near = scale >= NAMES_MIN_SCALE
  return { hallTitle: near, conceptNames: near }
}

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
  root.replaceChildren(el('p', { class: 'muted' }, [loadingLine('floor')]))
  const catalog = await loadCatalog()
  const metas = await Promise.all(catalog.packs.map((ref) => loadPackMeta(ref.path)))

  // ---- layout: halls on a ring, concepts on rings around their hall ------
  const halls: Hall[] = []
  const nodes: FloorNode[] = []
  const t = today()
  // Wide enough that one hall's plaque doesn't caption a neighbour's lamps.
  const hallRingR = metas.length > 1 ? 350 : 0

  metas.forEach((meta, i) => {
    const angle = (i / metas.length) * Math.PI * 2 - Math.PI / 2
    const hx = Math.cos(angle) * hallRingR
    const hy = Math.sin(angle) * hallRingR
    const conceptR = 68 + meta.concepts.length * 9
    halls.push({
      packId: meta.id,
      title: meta.title,
      num: String(i + 1).padStart(2, '0'),
      tone: hallTone(hallCategory(meta)),
      x: hx,
      y: hy,
      r: conceptR + 34,
    })
    meta.concepts.forEach((cid, j) => {
      const a = (j / meta.concepts.length) * Math.PI * 2 - Math.PI / 2 + i
      const st = getConceptState(meta.id, cid)
      const band = st?.learnedAt || (st?.reviewCount ?? 0) > 0 ? masteryBand(st!.mastery) : 'unvisited'
      nodes.push({
        packId: meta.id,
        conceptId: cid,
        label: prettyId(cid),
        x: hx + Math.cos(a) * conceptR,
        y: hy + Math.sin(a) * conceptR,
        band,
        due: !!st && (st.reviewCount > 0 || !!st.learnedAt) && st.due <= t,
      })
    })
  })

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
  const canvas = document.createElement('canvas')
  canvas.className = 'floor-canvas'
  canvas.setAttribute('aria-hidden', 'true')
  const ctx = canvas.getContext('2d')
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

  function fitAll(): void {
    const pad = 60
    const xs = [...nodes.map((n) => n.x), ...halls.map((h) => h.x - h.r), ...halls.map((h) => h.x + h.r)]
    const ys = [...nodes.map((n) => n.y), ...halls.map((h) => h.y - h.r), ...halls.map((h) => h.y + h.r)]
    const minX = Math.min(...xs) - pad
    const maxX = Math.max(...xs) + pad
    const minY = Math.min(...ys) - pad
    const maxY = Math.max(...ys) + pad
    const w = canvas.width / dpr
    const h = canvas.height / dpr
    scale = Math.min(w / (maxX - minX), h / (maxY - minY))
    ox = w / 2 - ((minX + maxX) / 2) * scale
    oy = h / 2 - ((minY + maxY) / 2) * scale
  }

  /** Fly the view to one hall — the phone way to walk the museum. */
  function focusHall(hall: Hall): void {
    const w = canvas.width / dpr
    const h = canvas.height / dpr
    const pad = 44
    const fit = Math.min((w - pad) / (hall.r * 2), (h - pad) / (hall.r * 2))
    // Opening a hall is asking to read it: never below the names threshold.
    // The biggest hall (r≈192) fits a 360px phone at 0.73, which would have
    // opened it nameless; at 0.75 its 288px diameter still fits the canvas.
    scale = Math.min(Math.max(fit, NAMES_MIN_SCALE), 2.2)
    ox = w / 2 - hall.x * scale
    oy = h / 2 - hall.y * scale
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
    ctx.clearRect(0, 0, canvas.width / dpr, canvas.height / dpr)
    const sx = (x: number): number => x * scale + ox
    const sy = (y: number): number => y * scale + oy

    // hall rings + plaques
    const cw = canvas.width / dpr
    const names = labelPolicy(scale)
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
      ctx.font = `500 ${Math.max(10, 11 * scale)}px "IBM Plex Mono", ui-monospace, monospace`
      ctx.textAlign = 'center'
      // Zoomed out, a hall is its number (labelPolicy); nudge the plaque
      // inside the canvas when its hall is in view, but never drag a far-off
      // hall's plaque into the frame (it would caption someone else's lamps).
      const plaque = names.hallTitle ? `HALL ${hall.num} — ${hall.title.toUpperCase()}` : `HALL ${hall.num}`
      const tw = ctx.measureText(plaque).width
      const anchorX = sx(hall.x)
      const anchorY = sy(hall.y - hall.r) - 8
      const tx = Math.min(Math.max(anchorX, tw / 2 + 6), cw - tw / 2 - 6)
      const ch = canvas.height / dpr
      if (Math.abs(tx - anchorX) < 90 && anchorY > -20 && anchorY < ch + 20) {
        ctx.fillText(plaque, tx, anchorY)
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
      const r = (n === hovered ? 13 : 10) * scale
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
      // label — culled when zoomed out (the lamps stay; names come with zoom)
      if (names.conceptNames || n === hovered) {
        ctx.fillStyle = n === hovered ? '#f2ede4' : 'rgba(197, 189, 177, 0.85)'
        ctx.font = `600 ${Math.max(9, 11 * scale)}px "DM Sans", system-ui, sans-serif`
        ctx.textAlign = 'center'
        ctx.fillText(n.label, x, y + r + 13)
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
    const next = Math.max(0.3, Math.min(3.5, scale * factor))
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
  const dueCount = queue.filter((q) => q.status !== 'new').length
  const homeStrip = el('div', { class: 'floor-strip' }, [
    el('a', { class: 'primary', href: href({ name: 'review' }) }, [
      dueCount > 0 ? `Review ${dueCount} due concept${dueCount === 1 ? '' : 's'}` : 'Start a review',
    ]),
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
