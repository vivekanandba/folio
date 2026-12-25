import { prefersReducedMotion } from '../a11y'
import { loadContentIndex } from '../content'
import { el } from '../dom'
import { nameBetween, packHalls, wrapWords, type Footprint } from '../floor-layout'
import { floorLabel, floorOfHall, floorRoute, type Floor } from '../floors'
import { hallCategory, hallTone, type HallTone } from '../halls'
import { onPage } from '../on-page'
import { getConceptState } from '../progress'
import { href } from '../router'
import { isDue, masteryBand, today } from '../srs'
import { conceptTitle } from '../titles'
import { shortTitles, type HallOnFloor } from './tiles'

/**
 * The map of a floor (specs/048) — navigation as space. Every concept of the
 * floor's halls is a lamp on a pannable, zoomable canvas: dark = unvisited,
 * warm = shaky, blue = developing, bright teal = solid; a pulsing ring means
 * it's due for review. Halls (packs) are radial clusters; brass wires are the
 * cross-links written inside concept markdown, and a link to another floor is a
 * stair at its lamp. Click a lamp to walk into the exhibit.
 *
 * A11y: the canvas is aria-hidden; a full list-of-links mirror lives beneath
 * it ("Every exhibit, as a list"), which is also the keyboard path.
 */

interface Lamp {
  packId: string
  conceptId: string
  /** The note's title. */
  label: string
  /** The title's first half, wrapped to at most LABEL_MAX world units a line. */
  lines: string[]
  x: number
  y: number
  band: 'unvisited' | 'shaky' | 'developing' | 'solid'
  due: boolean
  /** The floors its links lead to, the lowest first. */
  stairs: Floor[]
}

interface HallRing {
  packId: string
  title: string
  /** The title's first half, where no other hall has the same. */
  short: string
  stopped: boolean
  num: string
  tone: HallTone
  x: number
  y: number
  r: number
  /** From the centre up to where the plaque stands: over the ring, and over a mark that reaches past it. */
  rise: number
  /** Its lamps. */
  lamps: Lamp[]
  /** What the hall occupies with every name drawn, from its centre. */
  foot: Footprint
  /** The plaque, wrapped to the hall's width. */
  lines: string[]
}

/**
 * Which names the map draws at a zoom (specs/016). Zoomed out — a whole floor
 * is 0.30–0.35 on a phone and 0.38–0.63 at 1280px — a concept's name would be a
 * few pixels high: only the halls are named, by number and, where it fits
 * between the lamps, by the short name (specs/048). Concept names come with
 * zoom, and the halls are packed so that from this scale up no name reaches
 * another hall's.
 */
export const NAMES_MIN_SCALE = 0.75
export function labelPolicy(scale: number): { hallTitle: boolean; conceptNames: boolean } {
  const near = scale >= NAMES_MIN_SCALE
  return { hallTitle: near, conceptNames: near }
}

/** "Quantization — fewer bits, same answers" and "Function calling: the model asks" by their first half. */
export function lampName(title: string): string {
  return title.split(/ — |: /)[0]
}

/** What the map says of the hall the learner last worked in, as the tiles do. */
const STOPPED = 'you stopped here'
/** Its size and the size of a short name, on screen. */
const FAR_PX = 10.5
/** A stair's mark on screen: "↑7" in a box above the lamp, `up` clear of it, `apart` from the next. */
const STEP = { w: 24, h: 14, up: 12, apart: 32 }
/** A finger's reach: a press opens the nearest lamp or mark within this many px. */
const REACH = 24
/** A finger never holds quite still: a press that goes further is a drag. */
const SLIP = 8
/** From a lamp's edge down to the baseline of its name. */
const nameDrop = (px: number): number => 1.2 * px + 2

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

const BAND_FILL: Record<Lamp['band'], string> = {
  unvisited: '#3a352f',
  shaky: '#e5b567',
  developing: '#8ab4f8',
  solid: '#4fd1c5',
}
const BAND_GLOW: Record<Lamp['band'], number> = {
  unvisited: 0,
  shaky: 10,
  developing: 14,
  solid: 20,
}


/**
 * The map of these halls: its elements. It is laid out when they come onto
 * the page. `whole` is what the chip that shows everything is called. Links
 * that leave `floor` are its stairs.
 */
export async function hallMap(shown: HallOnFloor[], whole: string, floors: Floor[] = [], floor?: Floor): Promise<HTMLElement[]> {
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

  // ---- links that leave the floor ------------------------------------------
  // The wires were once found by fetching every concept's markdown: 73 requests
  // and ~500 KB, to draw a few dozen lines. The index ships them in ~4 KB.
  const index = await loadContentIndex()
  const packOf = (key: string): string => key.slice(0, key.indexOf('::'))
  /** From a concept here to one on another floor. */
  const leaving: { from: string; to: string; floor: Floor }[] = []
  for (const [a, b] of index.edges) {
    for (const [from, to] of [[a, b], [b, a]]) {
      const there = floorOfHall(floors, packOf(to))
      if (floor && there && there.id !== floor.id && floor.halls.includes(packOf(from))) leaving.push({ from, to, floor: there })
    }
  }
  const stairsOf = (key: string): Floor[] =>
    floors.filter((f) => leaving.some((l) => l.from === key && l.floor.id === f.id))

  // ---- layout: concepts on a ring per hall, halls packed by footprint -----
  // Text width in WORLD units at the names threshold. That is the worst case:
  // below it no concept is named, and above it the font grows no faster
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
  const halls: HallRing[] = []
  const nodes: Lamp[] = []
  const t = today()
  const local: { hall: number; dx: number; dy: number; node: Lamp }[] = []

  const shorts = shortTitles(shown.map((h) => h.meta.title))
  shown.forEach(({ meta, num, stopped }, i) => {
    const conceptR = 68 + meta.concepts.length * 9
    const r = conceptR + 34
    const pPx = plaquePx(S)
    const lPx = labelPx(S)
    const lines = wrapWords(`HALL ${num} — ${meta.title.toUpperCase()}`, 2 * r, (s) => worldWidth(s, plaqueFont(pPx), pPx))
    if (stopped) lines.push(STOPPED.toUpperCase())
    const plaqueW = Math.max(...lines.map((l) => worldWidth(l, plaqueFont(pPx), pPx)))
    // The height of a mark's top over its lamp's centre.
    const markTop = 10 + (STEP.up + STEP.h) / S
    const angle = (j: number): number => (j / meta.concepts.length) * Math.PI * 2 - Math.PI / 2 + i
    const rise = Math.max(r, ...meta.concepts.map((cid, j) =>
      (stairsOf(`${meta.id}::${cid}`).length ? markTop - Math.sin(angle(j)) * conceptR : 0)))
    const foot: Footprint = {
      left: Math.max(r, plaqueW / 2),
      right: Math.max(r, plaqueW / 2),
      // Last line's baseline 8px above the circle; earlier lines above it.
      top: rise + (8 + (lines.length - 1) * LINE_GAP * pPx + pPx) / S,
      bottom: r,
    }
    meta.concepts.forEach((cid, j) => {
      const a = angle(j)
      const dx = Math.cos(a) * conceptR
      const dy = Math.sin(a) * conceptR
      const label = conceptTitle(meta.id, cid)
      const stairs = stairsOf(`${meta.id}::${cid}`)
      const lines = wrapWords(lampName(label), LABEL_MAX, (w) => worldWidth(w, labelFont(lPx), lPx))
      // A name is drawn centred nameDrop() below its lamp, a line per LINE_GAP;
      // the lamp is at its largest when hovered.
      const half = Math.max(...lines.map((l) => worldWidth(l, labelFont(lPx), lPx)), ((stairs.length - 1) * STEP.apart + STEP.w) / S) / 2
      foot.left = Math.max(foot.left, half - dx)
      foot.right = Math.max(foot.right, dx + half)
      foot.bottom = Math.max(foot.bottom, dy + LAMP_R_HOVER + (nameDrop(lPx) + (lines.length - 1) * LINE_GAP * lPx + 0.3 * lPx) / S)
      const st = getConceptState(meta.id, cid)
      const band = st?.learnedAt || (st?.reviewCount ?? 0) > 0 ? masteryBand(st!.mastery) : 'unvisited'
      const node: Lamp = {
        packId: meta.id,
        conceptId: cid,
        label,
        lines,
        x: 0,
        y: 0,
        band,
        due: isDue(st, t),
        stairs,
      }
      nodes.push(node)
      local.push({ hall: i, dx, dy, node })
    })
    halls.push({ packId: meta.id, title: meta.title, short: shorts[i], stopped, num, tone: hallTone(hallCategory(meta)), x: 0, y: 0, r, rise, lamps: nodes.slice(-meta.concepts.length), foot, lines })
  })
  packHalls(halls.map((h) => h.foot), HALL_GAP).forEach((p, i) => {
    halls[i].x = p.x
    halls[i].y = p.y
  })
  for (const { hall, dx, dy, node } of local) {
    node.x = halls[hall].x + dx
    node.y = halls[hall].y + dy
  }

  // ---- wires between two lamps of this floor --------------------------------
  const edges: [Lamp, Lamp][] = []
  const nodeIndex = new Map(nodes.map((n) => [`${n.packId}::${n.conceptId}`, n]))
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
  let hovered: Lamp | null = null
  /** Which of its stairs, if it is not the lamp itself. */
  let hoveredStair: number | undefined
  let laidOut = false
  /** The width last laid out for. */
  let width = 0


  const wrap = el('div', { class: 'floor-wrap' })
  const tip = el('div', { class: 'floor-tip', hidden: 'true' })

  /** The whole floor in view: the scale and offsets fitAll would set. */
  function fitView(): { scale: number; ox: number; oy: number } {
    const pad = 30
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
    showing(wholeChip)
    const v = fitView()
    scale = v.scale
    ox = v.ox
    oy = v.oy
  }
  /** Zooming out stops at the whole floor: further out there is nothing more
   *  to see. */
  const minScale = (): number => Math.min(0.3, fitView().scale)

  /** Fly the view to one hall — the phone way to walk the floor. */
  function focusHall(hall: HallRing): void {
    showing(hall)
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
      // On a narrow screen, open INSIDE a hall instead of an unreadable
      // fit-all: where the learner stopped, or the first with due lamps, or
      // the first. Wide screens see the whole floor.
      if (w < 520 && halls.length) {
        const stopped = shown.findIndex((h2) => h2.stopped)
        const due = shown.findIndex((h2) => h2.due > 0)
        focusHall(halls[Math.max(0, stopped >= 0 ? stopped : due)])
      } else {
        fitAll()
      }
    } else if (w !== width) {
      // Another size: show again what was shown, unless it was moved by hand.
      if (at === wholeChip) fitAll()
      else if (at) focusHall(at as HallRing)
    }
    width = w
    draw(performance.now())
  }

  const stepText = (to: Floor): string => `${floor && to.no < floor.no ? '↓' : '↑'}${to.no}`
  /** Where the mark of a lamp's k-th stair is, on the canvas, up close. */
  function stepBox(n: Lamp, k: number): { x: number; y: number } {
    return {
      x: n.x * scale + ox + (k - (n.stairs.length - 1) / 2) * STEP.apart - STEP.w / 2,
      y: n.y * scale + oy - 10 * scale - STEP.up - STEP.h,
    }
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

    // hall rings: each hall's region in its subject's colour, a faint wash and a ring
    const names = labelPolicy(scale)
    for (const hall of halls) {
      ctx.beginPath()
      ctx.arc(sx(hall.x), sy(hall.y), hall.r * scale, 0, Math.PI * 2)
      ctx.fillStyle = hallRgba(hall.tone, 0.06, wrap)
      ctx.fill()
      ctx.strokeStyle = hallRgba(hall.tone, 0.45, wrap)
      ctx.setLineDash([5, 7])
      ctx.lineWidth = 1
      ctx.stroke()
      ctx.setLineDash([])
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

    // stairs: a line up from the lamp to the floors its links lead to. Zoomed out
    // it is a tick, up or down; the list under the map says where it goes.
    ctx.strokeStyle = '#c9a86a'
    ctx.lineWidth = 1.4
    for (const n of nodes) {
      const x = sx(n.x)
      const y = sy(n.y)
      n.stairs.forEach((to, k) => {
        const box = names.conceptNames ? stepBox(n, k) : null
        const down = !box && !!floor && to.no < floor.no
        ctx.beginPath()
        ctx.moveTo(x, y)
        if (box) ctx.lineTo(box.x + STEP.w / 2, box.y + STEP.h)
        else ctx.lineTo(x + (k - (n.stairs.length - 1) / 2) * 6, y + (10 * scale + 6) * (down ? 1 : -1))
        ctx.stroke()
      })
    }

    // hall names, over the wires
    ctx.textAlign = 'center'
    for (const hall of halls) {
      const x = sx(hall.x)
      const px = plaquePx(scale)
      if (names.hallTitle) {
        // Up close, the plaque, wrapped to the hall's width at layout. It is not
        // nudged into view: its place is part of the hall's footprint, and moving
        // it would carry it onto a neighbour's names (review of PR #87).
        const y = sy(hall.y - hall.rise) - 8
        ctx.font = plaqueFont(px)
        hall.lines.forEach((line, k) => {
          ctx.fillStyle = hall.stopped && k === hall.lines.length - 1 ? '#f2ede4' : hallRgba(hall.tone, 0.95, wrap)
          ctx.fillText(line, x, y - (hall.lines.length - 1 - k) * LINE_GAP * px)
        })
        continue
      }
      // Zoomed out, the number in the middle of the hall, and the short name
      // under it if it fits between the lamps.
      const lead = FAR_PX * 1.15
      // A due lamp has its pulse around it.
      const dots = hall.lamps.map((n) => ({ x: (n.x - hall.x) * scale, y: (n.y - hall.y) * scale, r: 10 * scale + (n.due ? 10 : 3) }))
      ctx.font = labelFont(FAR_PX)
      const name = nameBetween(hall.short, hall.r * scale - 2, dots, lead, px * 0.6, (s) => ctx.measureText(s).width) ?? []
      const top = sy(hall.y) - (name.length * lead) / 2 + px * 0.6
      ctx.fillStyle = '#d9d2c7'
      name.forEach((line, k) => ctx.fillText(line, x, top + (k + 0.8) * lead))
      ctx.font = plaqueFont(px)
      ctx.fillStyle = hallRgba(hall.tone, 0.95, wrap)
      ctx.fillText(hall.num, x, name.length ? top - 2 : sy(hall.y) + px * 0.35)
      if (hall.stopped) {
        ctx.font = labelFont(FAR_PX)
        ctx.fillStyle = '#f2ede4'
        ctx.fillText(STOPPED, x, sy(hall.y + hall.r) + FAR_PX + 1)
      }
    }

    // lamps
    for (const n of nodes) {
      const r = (n === hovered && hoveredStair === undefined ? LAMP_R_HOVER : 10) * scale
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
        for (let k = 0; k < n.lines.length; k++) ctx.fillText(n.lines[k], x, y + r + nameDrop(px) + k * LINE_GAP * px)
        ctx.font = plaqueFont(FAR_PX)
        n.stairs.forEach((to, k) => {
          const box = stepBox(n, k)
          ctx.fillStyle = '#2c2418'
          ctx.fillRect(box.x + 1, box.y, STEP.w - 2, STEP.h)
          ctx.strokeStyle = '#c9a86a'
          ctx.lineWidth = 1
          ctx.strokeRect(box.x + 1, box.y, STEP.w - 2, STEP.h)
          ctx.fillStyle = '#e3c88d'
          ctx.fillText(stepText(to), box.x + STEP.w / 2, box.y + STEP.h - 3.5)
        })
      }
    }
  }

  // gentle pulse loop only when due lamps exist and motion is allowed
  const hasDue = nodes.some((n) => n.due)
  onPage(wrap, (signal) => {
    resize()
    let raf = 0
    const loop = (now: number): void => {
      raf = 0
      if (signal.aborted || document.hidden) return
      draw(now)
      if (hasDue && !reduced) raf = requestAnimationFrame(loop)
    }
    const wake = (): void => { if (!document.hidden && !raf) raf = requestAnimationFrame(loop) }
    document.addEventListener('visibilitychange', wake, { signal })
    const sized = new ResizeObserver(() => resize())
    sized.observe(wrap)
    signal.addEventListener('abort', () => sized.disconnect())
    wake()
  })

  // ---- interactions -------------------------------------------------------
  function toCanvas(e: PointerEvent): { x: number; y: number } {
    const rect = canvas.getBoundingClientRect()
    return { x: e.clientX - rect.left, y: e.clientY - rect.top }
  }

  /** What a press at a point of the canvas means: the nearest lamp or, up close, stair. */
  function targetAt(px: number, py: number): { lamp: Lamp; stair?: number } | null {
    let best: { lamp: Lamp; stair?: number } | null = null
    // In SCREEN pixels (finger-sized): zoomed out, lamps would otherwise be
    // impossible to tap.
    let bestD = REACH
    const near = labelPolicy(scale).conceptNames
    for (const lamp of nodes) {
      const d = Math.hypot(lamp.x * scale + ox - px, lamp.y * scale + oy - py)
      if (d < bestD) { best = { lamp }; bestD = d }
      if (near) lamp.stairs.forEach((_, stair) => {
        const box = stepBox(lamp, stair)
        const ds = Math.hypot(box.x + STEP.w / 2 - px, box.y + STEP.h / 2 - py)
        if (ds < bestD) { best = { lamp, stair }; bestD = ds }
      })
    }
    return best
  }

  let dragging = false
  let moved = false
  let lastX = 0
  let lastY = 0
  // Where the press began: a slow drag is made of steps too small to tell.
  let downX = 0
  let downY = 0
  // two-finger pinch state
  const pointers = new Map<number, { x: number; y: number }>()
  let pinchDist = 0

  const applyZoom = (factor: number, cx: number, cy: number): void => {
    // Never let the floor push a zoom the other way: after a rotation the
    // whole-floor scale can sit above where the learner already is.
    const next = Math.max(Math.min(minScale(), scale), Math.min(3.5, scale * factor))
    const applied = next / scale
    if (applied !== 1) showing(null)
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
    lastX = downX = e.clientX
    lastY = downY = e.clientY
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
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > SLIP) moved = true
      if (moved) showing(null)
      ox += dx
      oy += dy
      lastX = e.clientX
      lastY = e.clientY
      draw(performance.now())
    } else {
      const p = toCanvas(e)
      const hit = targetAt(p.x, p.y)
      if (hit?.lamp !== hovered || hit?.stair !== hoveredStair) {
        hovered = hit?.lamp ?? null
        hoveredStair = hit?.stair
        canvas.style.cursor = hit ? 'pointer' : 'grab'
        if (hit) {
          const { lamp, stair } = hit
          const mark = stair === undefined ? null : stepBox(lamp, stair)
          tip.textContent = stair === undefined
            ? `${lamp.label} — ${lamp.due ? 'due for review' : lamp.band}`
            : floorLabel(lamp.stairs[stair])
          tip.removeAttribute('hidden')
          tip.style.left = `${mark ? mark.x + STEP.w / 2 : lamp.x * scale + ox}px`
          tip.style.top = `${mark ? mark.y - 30 : lamp.y * scale + oy - 34}px`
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
      const p = toCanvas(e)
      const hit = targetAt(p.x, p.y)
      // Zoomed out, a finger covers half a hall and no lamp has a name: the
      // tap opens the hall. A mouse has seen the lamp's name in the tooltip.
      const hall = halls.find((h2) => Math.hypot(h2.x * scale + ox - p.x, h2.y * scale + oy - p.y) <= h2.r * scale)
      if (hall && !labelPolicy(scale).conceptNames && (!hit || e.pointerType === 'touch')) focusHall(hall)
      else if (hit) {
        location.hash = href(hit.stair === undefined
          ? { name: 'concept', packId: hit.lamp.packId, conceptId: hit.lamp.conceptId }
          : floorRoute(hit.lamp.stairs[hit.stair], 'map')).slice(1)
      }
    }
  })
  canvas.addEventListener('pointercancel', (e) => {
    pointers.delete(e.pointerId)
    if (pointers.size < 2) pinchDist = 0
    dragging = false
  })
  canvas.addEventListener('pointerleave', () => {
    hovered = null
    hoveredStair = undefined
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
  const wholeChip = el('button', { class: 'ghost floor-chip', type: 'button' }, [whole])
  wholeChip.addEventListener('click', () => { fitAll(); draw(performance.now()) })
  const chipOf = new Map(halls.map((hall) => {
    const chip = el('button', { class: `ghost floor-chip hall-${hall.tone}`, type: 'button', title: hall.title }, [
      el('span', { class: 'floor-chip-num' }, [hall.num]),
      ' ',
      el('span', { class: 'floor-chip-title' }, [hall.title]),
    ])
    chip.addEventListener('click', () => focusHall(hall))
    return [hall, chip]
  }))
  const hallChips = el('div', { class: 'floor-chips', role: 'group', 'aria-label': 'Show on the map' }, [wholeChip, ...chipOf.values()])
  /** What the map shows; null once the learner has moved it by hand. */
  let at: HallRing | typeof wholeChip | null = null
  function showing(what: HallRing | typeof wholeChip | null): void {
    at = what
    const on = what === null || what === wholeChip ? what : chipOf.get(what as HallRing)
    for (const chip of [wholeChip, ...chipOf.values()]) chip.setAttribute('aria-pressed', chip === on ? 'true' : 'false')
    // Along the row only: scrollIntoView would move the page as well.
    if (on instanceof HTMLElement) hallChips.scrollLeft = on.offsetLeft - hallChips.offsetLeft - 48
  }

  // ---- a11y/keyboard mirror ----------------------------------------------
  const listSections = shown.map(({ meta, num, stopped }) => {
    const items = meta.concepts.map((cid) => {
      const n = nodeIndex.get(`${meta.id}::${cid}`)
      const status = n?.due ? ' — due for review' : n && n.band !== 'unvisited' ? ` — ${n.band}` : ' — unvisited'
      return el('li', {}, [
        el('a', { href: href({ name: 'concept', packId: meta.id, conceptId: cid }) }, [conceptTitle(meta.id, cid)]),
        el('span', { class: 'muted small' }, [status]),
      ])
    })
    return el('div', {}, [
      el('h3', {}, [`Hall ${num} — ${meta.title}${stopped ? ` · ${STOPPED}` : ''}`]),
      el('ul', { class: 'floor-list' }, items),
    ])
  })

  // ---- the stairs, in words -------------------------------------------------
  const stairs = [...floors].reverse().flatMap((to) => {
    const links = leaving.filter((l) => l.floor.id === to.id)
    if (!links.length || !floor) return []
    const name = (key: string): string => conceptTitle(packOf(key), key.slice(packOf(key).length + 2))
    return [el('details', {}, [
      el('summary', {}, [`${stepText(to)[0]} ${floorLabel(to)} `, el('span', { class: 'muted small' }, [`${links.length} link${links.length === 1 ? '' : 's'}`])]),
      el('ul', { class: 'floor-list' }, [
        el('li', {}, [el('a', { href: href(floorRoute(to, 'map')) }, [`Go to floor ${to.no}`])]),
        ...links.map((l) => el('li', {}, [
          `${name(l.from)} → `,
          el('a', { href: href({ name: 'concept', packId: packOf(l.to), conceptId: l.to.slice(packOf(l.to).length + 2) }) }, [name(l.to)]),
        ])),
      ]),
    ])]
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
    ...(leaving.length ? [el('span', { class: 'viz-legend-item' }, [el('i', { class: 'floor-stair-swatch' }), 'stairs to another floor'])] : []),
  ])

  wrap.append(canvas, tip)
  return [
    hallChips,
    wrap,
    el('div', { class: 'floor-controls' }, [
      zoomBtn('+', 1.25),
      zoomBtn('−', 0.8),
      zoomBtn('Fit', 0),
      legend,
    ]),
    el('p', { class: 'muted small' }, ['Every concept is a lamp. Drag to move, pinch or scroll to zoom, tap a lamp to open it.']),
    ...(stairs.length ? [el('section', { class: 'floor-stairs' }, [el('h3', {}, ['Stairs from this floor']), ...stairs])] : []),
    el('details', { class: 'deeper floor-mirror' }, [
      el('summary', {}, ['Every exhibit, as a list']),
      ...listSections,
    ]),
  ]
}

function legendDot(color: string, label: string): HTMLElement {
  return el('span', { class: 'viz-legend-item' }, [
    el('i', { class: 'viz-swatch', style: `background:${color};border-radius:999px` }),
    label,
  ])
}
