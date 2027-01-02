// 穹顶视角: the sky drawn as one stands under it, looking one way (lib/domeProjection): the dome of the
// sky overhead, the horizon an arc with the compass points on it, and the ground a see-through shade,
// so the sky under one's feet shows dimly through it. Dragged to look about and pinched to zoom; or,
// in 对准天空, turned by the phone itself (viewRef, written by the sensors, drawn on the next frame).
// One canvas, redrawn whole each frame the view moves, at a lower resolution while it keeps moving.
//
// The stars, figures and Milky Way stay as J2000 directions, worked out once: the moment and place only
// turn the camera (turnCamera), so time running on costs no more than looking about.
import { useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react'
import { BRIGHT_STARS, STAR_FIELDS } from '../lib/brightStars'
import { WESTERN } from '../lib/constellations'
import { XINGGUAN } from '../lib/xingguan'
import { cameraFor, dirOf, FOV_MAX, FOV_MIN, groundOf, markPlace, projectDir, unproject, projectXYZ, turnCamera, viewShift, type Camera, type DomeView, type V3 } from '../lib/domeProjection'
import { CLOUD_CELL, cloudLight, horizonMatrix, milkyWayCloud, STAR_NAMES, vectorsOfStars, type SkyBody } from '../lib/sky'
import type { Constellation } from '../lib/sky'
import { BODY_COLOUR, DSO_COLOUR } from './bodyColours'
import { MESSIER, messierName, type Messier } from '../lib/messier'
import { NEBULAE, NEBULA_V } from '../lib/nebulae'
import { milkyWayMap } from './milkyWayMap'
import { DOME_CLOUD_STEP, domeClouds, type CloudSky } from './skyClouds'
import { starColour } from './skyPaint'
import { PSF, mixWhite } from './starLight'
import { addBloomStops } from './bloom'

const RAD = Math.PI / 180

export interface DomeScene {
  utc: Date
  latitude: number
  longitude: number
  bodies: SkyBody[]
  /** day, twilight or night: how much of the stars and the Milky Way shows */
  light: 'day' | 'twilight' | 'night'
  /** Faintest star drawn */
  limit: number
  figures: 'none' | 'west' | 'china' | 'mansions'
  /** Names in English */
  en: boolean
  /** Name of a body or star in the reader's language */
  name: (zh: string) => string
  /** The ground: a see-through shade (the sky below shows through it), or none at all */
  ground: boolean
  /** The Messier objects (as the map's 深空天体 switch), the equatorial grid and the ecliptic */
  deepSky: boolean
  eqGrid: boolean
  ecliptic: boolean
  /** The forecast's clouds at this moment, drawn over the sky above the horizon; null for a clear sky */
  clouds: CloudSky | null
  /** The day's paths (12 hours either side of now), the chosen one's picked out with its hours named */
  paths: DomePath[] | null
  /** A body's way among the stars over past days (历史轨迹), drawn on this moment's sky, with dates */
  history: { colour: string; line: AzAlt[]; ticks: (AzAlt & { label: string })[] } | null
  /** What is chosen, to be ringed where it is, or pointed to from the screen's edge when out of view */
  mark: { az: number; alt: number; label: string; colour: string } | null
}

type AzAlt = { az: number; alt: number }
export interface DomePath {
  key: string
  colour: string
  /** Where it is at each step through the day; `now` is the step that is now */
  line: AzAlt[]
  now: number
  hours: (AzAlt & { label: string })[]
  lit: boolean
}

interface Props {
  scene: DomeScene
  /** Where one looks; written by a drag here, or by the phone's sensors from outside */
  viewRef: MutableRefObject<DomeView>
  /** Follow a drag and pinch here (off when the phone's sensors turn the view) */
  draggable: boolean
  /** A tap on a body or named star: its key (a body's, or hip + number) */
  onPick?: (key: string) => void
  /** The sky taken in hand: a one-finger drag has begun moving the view (not a pinch) */
  onLook?: () => void
}

// ---- Gliding the view round to something (a search), eased; a drag or another glide stops it ----
const glides = new WeakMap<object, number>()
const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

/** Turn the view to look at a direction (and to a field of view), over ms, the short way round */
export function lookAt(viewRef: MutableRefObject<DomeView>, to: { az: number; alt: number; fov?: number }, ms = 650) {
  stopGlide(viewRef)
  const from = { ...viewRef.current }
  const turn = ((to.az - from.az + 540) % 360) - 180
  const fov = to.fov ?? from.fov
  const at = (e: number): DomeView => ({
    az: (((from.az + turn * e) % 360) + 360) % 360,
    alt: from.alt + (to.alt - from.alt) * e,
    fov: from.fov + (fov - from.fov) * e,
  })
  if (ms <= 0 || reducedMotion()) {
    viewRef.current = at(1)
    return
  }
  const start = performance.now()
  const step = (now: number) => {
    const k = Math.min(1, (now - start) / ms)
    viewRef.current = at(k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2)
    if (k < 1) glides.set(viewRef, requestAnimationFrame(step))
    else glides.delete(viewRef)
  }
  glides.set(viewRef, requestAnimationFrame(step))
}
export function stopGlide(viewRef: MutableRefObject<DomeView>) {
  const frame = glides.get(viewRef)
  if (frame !== undefined) cancelAnimationFrame(frame)
  glides.delete(viewRef)
}
export const gliding = (viewRef: MutableRefObject<DomeView>) => glides.has(viewRef)

/** A direction from right ascension and declination (degrees), J2000 */
function unitOf(ra: number, dec: number, out: Float64Array | V3, at = 0) {
  out[at] = Math.cos(dec * RAD) * Math.cos(ra * RAD)
  out[at + 1] = Math.cos(dec * RAD) * Math.sin(ra * RAD)
  out[at + 2] = Math.sin(dec * RAD)
}

/** A set of figures as J2000 directions: each line packed x, y, z after one another, and the label's */
function figureLines(set: Constellation[]) {
  return set.map((c) => ({
    c,
    lines: c.lines.map((line) => {
      const v = new Float64Array(line.length * 1.5)
      for (let i = 0, j = 0; i < line.length; i += 2, j += 3) unitOf(line[i], line[i + 1], v, j)
      return v
    }),
    label: (() => {
      const v: V3 = [0, 0, 0]
      unitOf(c.label[0], c.label[1], v)
      return v
    })(),
  }))
}
type Figures = ReturnType<typeof figureLines>

/** The bright stars as J2000 directions (packed), with what drawing them needs (made once) */
let starList: { v: Float64Array; hip: Int32Array; mag: Float32Array; colour: string[]; named: number[] } | null = null
function brightStars() {
  if (!starList) {
    const count = BRIGHT_STARS.length / STAR_FIELDS
    const hip = Int32Array.from({ length: count }, (_, i) => BRIGHT_STARS[i * STAR_FIELDS])
    starList = {
      v: vectorsOfStars(BRIGHT_STARS),
      hip,
      mag: Float32Array.from({ length: count }, (_, i) => BRIGHT_STARS[i * STAR_FIELDS + 3]),
      colour: Array.from({ length: count }, (_, i) => starColour(BRIGHT_STARS[i * STAR_FIELDS + 4])),
      named: [...hip.keys()].filter((i) => STAR_NAMES[hip[i]]),
    }
  }
  return starList
}
type Stars = ReturnType<typeof brightStars>

/** The Milky Way's brighter points (as the full view of the map draws them), each with its light */
type Cloud = { v: Float64Array; light: Float32Array; count: number; cells: { v: Float64Array; light: Float32Array; warm: Uint8Array } }

/** The Messier objects as J2000 directions, each with a point a little along its long axis (made once) */
let messierList: { m: Messier; v: V3; axis: V3 | null }[] | null = null
function messierDirs() {
  if (!messierList)
    messierList = MESSIER.map((m) => {
      const v: V3 = [0, 0, 0]
      unitOf(m.ra, m.dec, v)
      if (m.pa === null) return { m, v, axis: null }
      // The sky's east and north at it, and the long axis between them by its position angle
      const e = Math.hypot(v[0], v[1]) || 1
      const east: V3 = [-v[1] / e, v[0] / e, 0]
      const north: V3 = [v[1] * east[2] - v[2] * east[1], v[2] * east[0] - v[0] * east[2], v[0] * east[1] - v[1] * east[0]]
      const [c, s] = [Math.cos(m.pa * RAD), Math.sin(m.pa * RAD)]
      const d = 0.004
      const axis: V3 = [v[0] + d * (c * north[0] + s * east[0]), v[1] + d * (c * north[1] + s * east[1]), v[2] + d * (c * north[2] + s * east[2])]
      return { m, v, axis }
    })
  return messierList
}
/** How faint a Messier object is still drawn at a field of view: more as one zooms in, as on the map */
const messierLimit = (fov: number) => 5 + 2.2 * (Math.max(1, 120 / fov) - 1)

/** The equatorial grid (declination every 30°, right ascension every 2 hours) and the ecliptic, as
 *  J2000 lines (made once) */
const OBLIQUITY = 23.4393
let gridList: { decs: { dec: number; v: Float64Array }[]; hours: { hour: number; v: Float64Array; label: V3 }[]; ecliptic: Float64Array; signs: V3[] } | null = null
function gridLines() {
  if (!gridList) {
    const line = (points: [number, number][]) => {
      const v = new Float64Array(points.length * 3)
      points.forEach(([ra, dec], i) => unitOf(ra, dec, v, i * 3))
      return v
    }
    const steps = (from: number, to: number, by: number) => Array.from({ length: Math.floor((to - from) / by) + 1 }, (_, i) => from + i * by)
    const e = OBLIQUITY * RAD
    const onEcliptic = (lon: number): [number, number] => {
      const l = lon * RAD
      return [((Math.atan2(Math.sin(l) * Math.cos(e), Math.cos(l)) / RAD) + 360) % 360, Math.asin(Math.sin(e) * Math.sin(l)) / RAD]
    }
    gridList = {
      decs: [-60, -30, 0, 30, 60].map((dec) => ({ dec, v: line(steps(0, 360, 3).map((ra) => [ra, dec])) })),
      hours: steps(0, 330, 30).map((ra) => {
        const label: V3 = [0, 0, 0]
        unitOf(ra, 0, label)
        return { hour: ra / 15, v: line(steps(-84, 84, 3).map((dec) => [ra, dec])), label }
      }),
      ecliptic: line(steps(0, 360, 3).map(onEcliptic)),
      signs: steps(0, 330, 30).map((lon) => {
        const v: V3 = [0, 0, 0]
        unitOf(...onEcliptic(lon), v)
        return v
      }),
    }
  }
  return gridList
}

/** A packed J2000 line added to the current path, leaving out what is behind or flung across the screen,
 *  each piece up to `gap` pixels short at both ends */
function traceLine(ctx: CanvasRenderingContext2D, cam: Camera, line: Float64Array, w: number, h: number, gap = 0) {
  const a: [number, number] = [0, 0]
  const b: [number, number] = [0, 0]
  for (let j = 3; j < line.length; j += 3) {
    if (!projectXYZ(cam, line[j - 3], line[j - 2], line[j - 1], a) || !projectXYZ(cam, line[j], line[j + 1], line[j + 2], b)) continue
    const long = Math.hypot(a[0] - b[0], a[1] - b[1])
    if (long > Math.max(w, h) || !long) continue
    const k = Math.min(gap / long, 0.16)
    const [dx, dy] = [(b[0] - a[0]) * k, (b[1] - a[1]) * k]
    ctx.moveTo(a[0] + dx, a[1] + dy)
    ctx.lineTo(b[0] - dx, b[1] - dy)
  }
}

const COMPASS: [string, string, number][] = [
  ['北', 'N', 0],
  ['东北', 'NE', 45],
  ['东', 'E', 90],
  ['东南', 'SE', 135],
  ['南', 'S', 180],
  ['西南', 'SW', 225],
  ['西', 'W', 270],
  ['西北', 'NW', 315],
]

export function SkyDome({ scene, viewRef, draggable, onPick, onLook }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  const stars = useMemo(brightStars, [])
  const figures = useMemo(
    () => (scene.figures === 'none' ? [] : figureLines(scene.figures === 'west' ? WESTERN : scene.figures === 'mansions' ? XINGGUAN.filter((c) => c.rank === 1) : XINGGUAN)),
    [scene.figures],
  )
  // The Milky Way is made once for the whole page (sky.milkyWayCloud keeps it); the first time it
  // takes a moment, so it comes after the first frame
  const [cloud, setCloud] = useState<Cloud | null>(null)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const c = milkyWayCloud()
      setCloud({ v: c.v, light: Float32Array.from(c.weight.subarray(0, c.bright), cloudLight), count: c.bright, cells: c.cells })
    }, 0)
    return () => clearTimeout(timer)
  }, [])

  // The stars from magnitude 5 to 6, loaded as the map loads them (only when the page wants them)
  const [faint, setFaint] = useState<Faint | null>(null)
  useEffect(() => {
    let gone = false
    import('../lib/faintStars').then(({ FAINT_STARS }) => {
      if (gone) return
      const count = FAINT_STARS.length / STAR_FIELDS
      setFaint({
        v: vectorsOfStars(FAINT_STARS),
        mag: Float32Array.from({ length: count }, (_, i) => FAINT_STARS[i * STAR_FIELDS + 3]),
        colour: Array.from({ length: count }, (_, i) => starColour(FAINT_STARS[i * STAR_FIELDS + 4])),
      })
    }).catch(() => {
      // Only detail: the bright stars are enough offline
    })
    return () => { gone = true }
  }, [])

  const dirty = useRef(true)
  // Once the Milky Way's map has loaded, draw again with it
  const [mapReady] = useState(() => () => {
    dirty.current = true
  })
  const sceneRef = useRef<Drawn>({ scene, stars, figures, cloud, faint, mapReady })
  sceneRef.current = { scene, stars, figures, cloud, faint, mapReady }
  dirty.current = true

  // Drawn on the next frame whenever anything changed (the view by a drag or the sensors, the scene).
  // A shift of under a quarter pixel (a phone's sensors trembling) is not drawn at all; while the view
  // keeps moving, or the time keeps running, it is drawn at one pixel to the CSS pixel (a quarter of
  // the work on a phone), and sharp again once it has been still for a moment. Its size comes from a
  // ResizeObserver: reading it off the canvas each frame would make the page lay itself out again
  // straight after every change React makes to it
  useEffect(() => {
    let frame = 0
    const el0 = canvasRef.current
    let [width, height] = el0 ? [el0.clientWidth, el0.clientHeight] : [0, 0]
    const watch =
      el0 && typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(([entry]) => {
            width = entry.contentRect.width
            height = entry.contentRect.height
          })
        : null
    if (el0) watch?.observe(el0)
    // The serif's pieces are fetched as their characters are first written: written again once here
    const lettered = () => { dirty.current = true }
    document.fonts?.addEventListener?.('loadingdone', lettered)
    let last: DomeView | null = null
    let size = ''
    let drawnAt = -Infinity
    let rough = false
    // Where the page's own words lie over the sky (.sky-toolbar), in the canvas's pixels: no name is
    // written there. Measured when it changes size or has moved, not each frame (as the size above)
    const bar = document.querySelector('.sky-toolbar')
    let keepOff: Box | null = null
    const measure = () => {
      const c = canvasRef.current?.getBoundingClientRect()
      const r = bar?.getBoundingClientRect()
      keepOff = c && r && r.width && c.width ? { left: r.left - c.left, top: r.top - c.top, right: r.right - c.left, bottom: r.bottom - c.top } : null
      dirty.current = true
    }
    const barWatch = bar && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null
    if (bar) barWatch?.observe(bar)
    if (el0) barWatch?.observe(el0)
    bar?.addEventListener('transitionend', measure)
    window.addEventListener('scroll', measure, { passive: true })
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick)
      const el = canvasRef.current
      if (!el) return
      const v = viewRef.current
      if (!watch) [width, height] = [el.clientWidth, el.clientHeight]
      const box = `${width} ${height}`
      const shift = last && box === size ? viewShift(last, v, Math.min(width, height)) : Infinity
      const settled = now - drawnAt > SETTLE
      if (!dirty.current && shift < 0.25 && !(rough && settled)) return
      // Moving: a real shift since the last frame, or the scene changing again straight after the last
      rough = (shift >= 1 && shift !== Infinity) || (dirty.current && !settled && last !== null)
      dirty.current = false
      last = { ...v }
      size = box
      drawnAt = now
      const sharp = Math.min(2, window.devicePixelRatio || 1)
      draw(el, width, height, v, sceneRef.current, rough ? Math.min(sharp, 1) : sharp, rough, keepOff)
    }
    frame = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(frame)
      watch?.disconnect()
      document.fonts?.removeEventListener?.('loadingdone', lettered)
      barWatch?.disconnect()
      bar?.removeEventListener('transitionend', measure)
      window.removeEventListener('scroll', measure)
    }
  }, [viewRef])

  // Looking about: one finger (or the mouse) drags the sky along under it, two pinch, the wheel zooms
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const gesture = useRef<{ x: number; y: number; view: DomeView; dist?: number; moved: boolean } | null>(null)
  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!draggable) return
    e.currentTarget.setPointerCapture?.(e.pointerId)
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const pts = [...pointers.current.values()]
    gesture.current = {
      x: e.clientX,
      y: e.clientY,
      view: { ...viewRef.current },
      dist: pts.length === 2 ? Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) : undefined,
      moved: false,
    }
  }
  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const g = gesture.current
    if (!g || !pointers.current.has(e.pointerId)) return
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const el = canvasRef.current!
    const pts = [...pointers.current.values()]
    if (pts.length === 2 && g.dist) {
      const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y)
      stopGlide(viewRef)
      viewRef.current = { ...viewRef.current, fov: Math.min(FOV_MAX, Math.max(FOV_MIN, (g.view.fov * g.dist) / Math.max(1, d))) }
      g.moved = true
      return
    }
    const dx = e.clientX - g.x
    const dy = e.clientY - g.y
    if (!g.moved && Math.hypot(dx, dy) < 5) return
    if (!g.moved) {
      // The drag starts from the view as it is now (a glide, or the phone's sensors, may have moved it)
      g.moved = true
      stopGlide(viewRef)
      onLook?.()
      g.view = { ...viewRef.current }
      g.x = e.clientX
      g.y = e.clientY
      return
    }
    // Degrees per pixel at the middle of the view
    const per = g.view.fov / Math.min(el.clientWidth, el.clientHeight)
    viewRef.current = {
      ...viewRef.current,
      az: (((g.view.az - dx * per) % 360) + 360) % 360,
      alt: Math.max(-90, Math.min(90, g.view.alt + dy * per)),
    }
  }
  const onPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const g = gesture.current
    pointers.current.delete(e.pointerId)
    if (pointers.current.size) {
      // A finger left of two: carry on dragging from the one still down
      const [p] = [...pointers.current.values()]
      gesture.current = { x: p.x, y: p.y, view: { ...viewRef.current }, moved: true }
      return
    }
    gesture.current = null
    if (g && !g.moved && onPick) pick(e.clientX, e.clientY)
  }
  // A tap: the body or named star nearest it on the screen, if close enough
  const pick = (cx: number, cy: number) => {
    const el = canvasRef.current
    if (!el) return
    const box = el.getBoundingClientRect()
    const cam = cameraFor(viewRef.current, box.width, box.height)
    const { scene: sc, stars: st } = sceneRef.current
    const sky = turnCamera(cam, horizonMatrix(sc.utc, sc.latitude, sc.longitude))
    const at: [number, number] = [0, 0]
    let best: { key: string; d: number } | null = null
    const near = (key: string, ok: boolean) => {
      if (!ok) return
      const d = Math.hypot(at[0] - (cx - box.left), at[1] - (cy - box.top))
      if (d < 28 && (!best || d < best.d)) best = { key, d }
    }
    for (const b of sc.bodies) near(b.key, projectDir(cam, dirOf(b.az, b.alt), at))
    for (const i of st.named) near(`hip${st.hip[i]}`, projectXYZ(sky, st.v[i * 3], st.v[i * 3 + 1], st.v[i * 3 + 2], at))
    if (sc.deepSky && sc.light !== 'day')
      for (const d of messierDirs()) if (d.m.mag <= messierLimit(viewRef.current.fov)) near(`dso${d.m.n}`, projectDir(sky, d.v, at))
    if (best) onPick?.((best as { key: string }).key)
  }
  useEffect(() => {
    const el = canvasRef.current
    if (!el || !draggable) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const v = viewRef.current
      viewRef.current = { ...v, fov: Math.min(FOV_MAX, Math.max(FOV_MIN, v.fov * Math.exp(e.deltaY * 0.0012))) }
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [draggable, viewRef])

  return (
    <canvas
      ref={canvasRef}
      className={`sky-dome${draggable ? ' draggable' : ''}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      aria-label={scene.en ? 'The sky as seen standing under it' : '穹顶视角的星空'}
      role="img"
    />
  )
}

type Drawn = { scene: DomeScene; stars: Stars; figures: Figures; cloud: Cloud | null; faint: Faint | null; mapReady: () => void }
/** The fainter stars (5 to 6): directions, magnitudes and colours */
type Faint = { v: Float64Array; mag: Float32Array; colour: string[] }

/** How long the view must stay still before it is drawn sharp again, ms */
const SETTLE = 160

/** A soft round light for the Milky Way's points, made once per pixel ratio, tinted a pale grey */
const softLights = new Map<string, HTMLCanvasElement>()
function softLight(dpr: number, warm: boolean | 'red' = false) {
  const key = `${dpr}${warm}`
  let el = softLights.get(key)
  if (!el) {
    el = document.createElement('canvas')
    el.width = el.height = Math.round(32 * dpr)
    const g = el.getContext('2d')
    if (g) {
      const c = el.width / 2
      const grad = g.createRadialGradient(c, c, 0, c, c, c)
      // Towards the galactic centre the old stars of the bulge make the light warmer
      // (and the hydrogen clouds glow a dull red, as long exposures show them)
      const [r0, g0, b0] = warm === 'red' ? [200, 112, 108] : warm ? [222, 200, 170] : [190, 195, 210]
      // Close to a Gaussian, so that neighbours overlapping add up to one smooth light
      for (let k = 0; k <= 8; k++) {
        const t = k / 8
        grad.addColorStop(t, `rgb(${r0 - 20 * t} ${g0 - 19 * t} ${b0 - 16 * t} / ${(Math.exp(-6 * t * t) - Math.exp(-6) * t).toFixed(3)})`)
      }
      g.fillStyle = grad
      g.fillRect(0, 0, el.width, el.height)
    }
    softLights.set(key, el)
  }
  return el
}
/** A star's point of light (the map's PSF) in its colour, `size` css pixels across (to half a pixel) */
const points = new Map<string, HTMLCanvasElement>()
function pointOfLight(colour: string, size: number, dpr: number) {
  const px = Math.max(3, Math.round(size * dpr)) | 1
  const key = `${colour}${px}`
  let el = points.get(key)
  if (!el) {
    if (points.size > 400) points.clear()
    el = document.createElement('canvas')
    el.width = el.height = px
    const g = el.getContext('2d')
    if (g) {
      const grad = g.createRadialGradient(px / 2, px / 2, 0, px / 2, px / 2, px / 2)
      for (const [offset, white, alpha] of PSF) {
        const n = parseInt(mixWhite(colour, white).slice(1), 16)
        grad.addColorStop(offset, `rgb(${n >> 16} ${(n >> 8) & 255} ${n & 255} / ${alpha})`)
      }
      g.fillStyle = grad
      g.fillRect(0, 0, px, px)
    }
    points.set(key, el)
  }
  return el
}

/** The soft light in the air round a bright star, in its colour (one size, scaled as drawn) */
const hazes = new Map<string, HTMLCanvasElement>()
function starHaze(colour: string) {
  let el = hazes.get(colour)
  if (!el) {
    el = document.createElement('canvas')
    el.width = el.height = 64
    const g = el.getContext('2d')
    if (g) {
      const n = parseInt(colour.slice(1), 16)
      const light = g.createRadialGradient(32, 32, 0, 32, 32, 32)
      for (let k = 0; k <= 8; k++) light.addColorStop(k / 8, `rgb(${n >> 16} ${(n >> 8) & 255} ${n & 255} / ${(Math.exp(-4.5 * (k / 8)) - Math.exp(-4.5) * (k / 8)).toFixed(3)})`)
      g.fillStyle = light
      g.fillRect(0, 0, 64, 64)
    }
    hazes.set(colour, el)
  }
  return el
}

interface Box {
  left: number
  top: number
  right: number
  bottom: number
}

/** The sky's lettering: the page's own serif, not the device's plain face */
const SERIF = "'Noto Serif SC', 'Songti SC', serif"
/** A body's colour paled for its name, so that it reads on the dark */
const nameColour = (hex: string) => mixWhite(hex, 0.45)
/** How high above the horizon a place on the screen is, degrees */
const unprojectedAlt = (cam: Camera, at: [number, number]) => {
  const v = unproject(cam, at[0], at[1])
  return v ? Math.asin(Math.max(-1, Math.min(1, v[2]))) / RAD : 90
}

function draw(el: HTMLCanvasElement, w: number, h: number, view: DomeView, { scene, stars, figures, cloud, faint, mapReady }: Drawn, dpr: number, rough: boolean, keepOff: Box | null) {
  if (w < 4 || h < 4) return
  if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) {
    el.width = Math.round(w * dpr)
    el.height = Math.round(h * dpr)
  }
  const ctx = el.getContext('2d')
  if (!ctx) return
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  const cam = cameraFor(view, w, h)
  // The same camera for J2000 directions (the stars, figures and Milky Way)
  const sky: Camera = turnCamera(cam, horizonMatrix(scene.utc, scene.latitude, scene.longitude))
  const at: [number, number] = [0, 0]
  // How big a degree is in the middle of the view, in pixels: things grow as one zooms in
  const deg = cam.scale * RAD
  const zoom = Math.sqrt(Math.max(0.6, 60 / view.fov))

  // ---- The sky: dark overhead, paler towards the horizon (by day blue, at dusk deep blue) ----
  const tone = scene.light === 'day' ? ['#5a8fd0', '#a9cbea'] : scene.light === 'twilight' ? ['#12163a', '#47406f'] : ['#04050d', '#121029']
  const zen: [number, number] = [0, 0]
  const hor: [number, number] = [0, 0]
  const zenOk = projectDir(cam, [0, 0, 1], zen)
  projectDir(cam, dirOf(view.az, 0), hor)
  const grad = zenOk ? ctx.createLinearGradient(zen[0], zen[1], hor[0], hor[1]) : ctx.createLinearGradient(0, 0, 0, h)
  grad.addColorStop(0, tone[0])
  grad.addColorStop(1, tone[1])
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, w, h)

  const starsShow = scene.light === 'day' ? 0.25 : 1
  ctx.globalCompositeOperation = 'lighter'

  // ---- The Milky Way: the real one, from NASA's map of the sky (milkyWayMap), as fine as the map;
  // until it has loaded (or without WebGL 2) the drawn one: soft cells and grain ----
  const map =
    scene.light === 'day'
      ? null
      : milkyWayMap(w, h, dpr, { kind: 'dome', cx: sky.cx, cy: sky.cy, scale: sky.scale, r: sky.r, u: sky.u, f: sky.f }, { strength: scene.light === 'night' ? 1.15 : 0.35 }, mapReady)
  if (map) ctx.drawImage(map, 0, 0, w, h)
  // It is about half the work of a frame, so while the view moves every other point is drawn, twice
  // as bright (as the map thins its own while it moves); all of them once it is still
  if (!map && cloud && scene.light !== 'day') {
    // Each point adds only a little light (as on the map, cloudLight), so where they crowd the band
    // glows and where they thin it fades, rather than each point standing out as a blot
    // First its glow: each cell of the star clouds (CLOUD_CELL across) as a soft light reaching
    // over its neighbours, so the band is one continuous light; then its brighter points over it,
    // small and soft, as its grain. (Drawn as large hard discs, the points alone piled up into white
    // clumps with dark sky between them.)
    const step = rough ? 2 : 1
    const strength = scene.light === 'night' ? 1 : 0.35
    const glow = softLight(dpr)
    const warmGlow = softLight(dpr, true)
    // Each cell's light reaches over its neighbours (1.3 cells; at 2.4 the band went to a blur), sized
    // by the projection's scale where it lies, which grows towards the edges of a wide view (at one
    // size there the cells drew apart as a grid of dots)
    const cellDeg = 1.3 * CLOUD_CELL * RAD * sky.scale
    const { cells } = cloud
    const { f } = sky
    for (let i = 0; i < cells.light.length; i++) {
      const x = cells.v[i * 3], y = cells.v[i * 3 + 1], z = cells.v[i * 3 + 2]
      if (!projectXYZ(sky, x, y, z, at)) continue
      const cellR = Math.max(4, (2 / (1 + x * f[0] + y * f[1] + z * f[2])) * cellDeg)
      if (at[0] < -cellR || at[1] < -cellR || at[0] > w + cellR || at[1] > h + cellR) continue
      ctx.globalAlpha = Math.min(0.85, cells.light[i] * 0.3 * strength)
      ctx.drawImage(cells.warm[i] ? warmGlow : glow, at[0] - cellR, at[1] - cellR, 2 * cellR, 2 * cellR)
    }
    const r = Math.max(1, 0.18 * deg)
    for (let i = 0; i < cloud.count; i += step) {
      if (!projectXYZ(sky, cloud.v[i * 3], cloud.v[i * 3 + 1], cloud.v[i * 3 + 2], at)) continue
      if (at[0] < -r || at[1] < -r || at[0] > w + r || at[1] > h + r) continue
      ctx.globalAlpha = Math.min(1, cloud.light[i] * 1.8 * strength * step)
      ctx.drawImage(glow, at[0] - r, at[1] - r, 2 * r, 2 * r)
    }
    ctx.globalAlpha = 1
  }

  // The glowing hydrogen clouds along the band, a dull red as a long exposure shows them (the NASA
  // map, made from Gaia's stars, has none): what the eye sees there is grey or nothing
  if (scene.light === 'night') {
    const red = softLight(dpr, 'red')
    const { f } = sky
    for (let i = 0; i < NEBULAE.length; i++) {
      const x = NEBULA_V[i * 3], y = NEBULA_V[i * 3 + 1], z = NEBULA_V[i * 3 + 2]
      if (!projectXYZ(sky, x, y, z, at)) continue
      const nr = Math.max(3, (2 / (1 + x * f[0] + y * f[1] + z * f[2])) * NEBULAE[i][2] * 2.8 * RAD * sky.scale)
      if (at[0] < -nr || at[1] < -nr || at[0] > w + nr || at[1] > h + nr) continue
      ctx.globalAlpha = Math.min(1, 0.3 * NEBULAE[i][3])
      ctx.drawImage(red, at[0] - nr, at[1] - nr, 2 * nr, 2 * nr)
    }
    ctx.globalAlpha = 1
  }

  // ---- The equatorial grid and the ecliptic, under the figures (as on the map) ----
  if (scene.eqGrid || scene.ecliptic) {
    ctx.globalCompositeOperation = 'source-over'
    const grid = gridLines()
    if (scene.eqGrid) {
      ctx.lineWidth = 0.9
      ctx.strokeStyle = 'rgba(110,165,255,0.34)'
      ctx.beginPath()
      for (const d of grid.decs) if (d.dec !== 0) traceLine(ctx, sky, d.v, w, h)
      for (const hr of grid.hours) traceLine(ctx, sky, hr.v, w, h)
      ctx.stroke()
      ctx.lineWidth = 1.3
      ctx.strokeStyle = 'rgba(120,175,255,0.65)'
      ctx.beginPath()
      traceLine(ctx, sky, grid.decs.find((d) => d.dec === 0)!.v, w, h)
      ctx.stroke()
      ctx.font = `12.5px ${SERIF}`
      ctx.fillStyle = 'rgba(150,190,255,0.8)'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      for (const hr of grid.hours) if (projectDir(sky, hr.label, at)) ctx.fillText(`${hr.hour}h`, at[0] + 3, at[1] - 6)
    }
    if (scene.ecliptic) {
      ctx.lineWidth = 1.4
      ctx.strokeStyle = 'rgba(255,190,90,0.75)'
      ctx.setLineDash([10, 4])
      ctx.beginPath()
      traceLine(ctx, sky, grid.ecliptic, w, h)
      ctx.stroke()
      ctx.setLineDash([])
      ctx.fillStyle = 'rgba(255,190,90,0.9)'
      for (const v of grid.signs) {
        if (!projectDir(sky, v, at)) continue
        ctx.beginPath()
        ctx.arc(at[0], at[1], 2, 0, Math.PI * 2)
        ctx.fill()
      }
    }
    ctx.globalCompositeOperation = 'lighter'
  }

  // ---- Constellation figures ----
  if (figures.length) {
    ctx.globalCompositeOperation = 'source-over'
    // Hairs of light from star to star, stopping short of each, so the stars carry the figure
    ctx.strokeStyle = scene.figures === 'west' ? 'rgba(206,198,240,0.3)' : 'rgba(226,202,160,0.34)'
    ctx.lineWidth = 0.7
    ctx.beginPath()
    for (const f of figures) for (const line of f.lines) traceLine(ctx, sky, line, w, h, 4)
    ctx.stroke()
    ctx.globalCompositeOperation = 'lighter'
  }

  // ---- The fainter stars, as fine points: a dark sky is crowded with them ----
  if (faint && !rough && scene.light === 'night') {
    for (let i = 0; i < faint.mag.length; i++) {
      const mag = faint.mag[i]
      if (mag > scene.limit) continue
      if (!projectXYZ(sky, faint.v[i * 3], faint.v[i * 3 + 1], faint.v[i * 3 + 2], at)) continue
      if (at[0] < -4 || at[1] < -4 || at[0] > w + 4 || at[1] > h + 4) continue
      const size = 2.6 * zoom
      ctx.globalAlpha = Math.max(0.14, 1.5 - 0.22 * mag)
      ctx.drawImage(pointOfLight(faint.colour[i], size, dpr), at[0] - size / 2, at[1] - size / 2, size, size)
    }
    ctx.globalAlpha = 1
  }

  // ---- Stars, as bright and as large as their magnitude; the faintest only zoomed in ----
  const limit = Math.min(scene.limit, 4 + 1.5 * Math.log2(Math.max(1, 90 / view.fov)) + 1)
  for (let i = 0; i < stars.mag.length; i++) {
    const mag = stars.mag[i]
    if (mag > limit) continue
    if (!projectXYZ(sky, stars.v[i * 3], stars.v[i * 3 + 1], stars.v[i * 3 + 2], at)) continue
    if (at[0] < -10 || at[1] < -10 || at[0] > w + 10 || at[1] > h + 10) continue
    // A point of light with its glow (as the map draws its stars), not a flat disc; the steps between the
    // magnitudes wide, as to the eye: a few stars blaze, most are only just there
    const size = (2.6 + 2.5 * Math.max(0, 4.7 - mag) ** 1.12) * zoom
    ctx.globalAlpha = Math.min(1, Math.max(0.3, 1.2 - 0.19 * mag)) * starsShow
    ctx.drawImage(pointOfLight(stars.colour[i], size, dpr), at[0] - size / 2, at[1] - size / 2, size, size)
    // The brightest light the air round them, in their own colour
    if (mag < 1.7 && scene.light === 'night') {
      const wide = size * (3.4 - 0.5 * mag)
      ctx.globalAlpha = 0.2 - 0.05 * mag
      ctx.drawImage(starHaze(stars.colour[i]), at[0] - wide / 2, at[1] - wide / 2, wide, wide)
    }
  }
  ctx.globalAlpha = 1

  // ---- The Messier objects, marked as on the map: by kind, at their true size, galaxies turned ----
  const dsos = scene.deepSky && scene.light !== 'day' ? messierDirs().filter((d) => d.m.mag <= messierLimit(view.fov)) : []
  if (dsos.length) {
    ctx.globalCompositeOperation = 'source-over'
    ctx.lineWidth = 0.8
    for (const { m, v, axis } of dsos) {
      if (!projectDir(sky, v, at)) continue
      const r = Math.max(4, (m.size[0] / 60 / 2) * deg)
      if (at[0] < -r || at[1] < -r || at[0] > w + r || at[1] > h + r) continue
      const colour = DSO_COLOUR[m.kind]
      let turn = 0
      if (axis) {
        const b: [number, number] = [0, 0]
        if (projectDir(sky, axis, b)) turn = Math.atan2(b[1] - at[1], b[0] - at[0])
      }
      drawMessier(ctx, m, at[0], at[1], r, turn, colour)
    }
    ctx.globalCompositeOperation = 'lighter'
  }

  // ---- The day's paths and the history track, in the horizon's own frame (they are where things
  // stand at other moments, not fixed among the stars) ----
  if (scene.paths?.length || scene.history) drawPaths(ctx, cam, scene, w, h)

  // ---- The Sun, the Moon (lit towards the Sun) and the planets ----
  const sun = scene.bodies.find((b) => b.key === 'sun')
  for (const b of [...scene.bodies].sort((x, y) => (x.key === 'moon' ? 1 : y.key === 'moon' ? -1 : 0))) {
    const v = dirOf(b.az, b.alt)
    if (!projectDir(cam, v, at)) continue
    const colour = BODY_COLOUR[b.key] ?? '#ffffff'
    if (b.key === 'sun' || b.key === 'moon') {
      // As large as they are (about half a degree), but never too small to see
      const r = Math.max(b.key === 'sun' ? 7 : 6, 0.26 * deg)
      const halo = ctx.createRadialGradient(at[0], at[1], r * 0.6, at[0], at[1], r * 4)
      halo.addColorStop(0, b.key === 'sun' ? 'rgba(255,240,200,0.55)' : 'rgba(220,230,255,0.28)')
      halo.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = halo
      ctx.beginPath()
      ctx.arc(at[0], at[1], r * 4, 0, Math.PI * 2)
      ctx.fill()
      ctx.globalCompositeOperation = 'source-over'
      if (b.key === 'moon' && sun) drawMoon(ctx, cam, at, r, b, sun)
      else {
        ctx.fillStyle = '#fff4d6'
        ctx.beginPath()
        ctx.arc(at[0], at[1], r, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.globalCompositeOperation = 'lighter'
      // and the bloom close round the disc (bloom.ts, as on 观月), a few pixels at the least
      const reach = r + Math.max(0.45 * r, 5)
      const bloom = ctx.createRadialGradient(at[0], at[1], r, at[0], at[1], reach)
      addBloomStops(bloom, b.key === 'sun' ? '255,240,214' : '226,232,255', b.key === 'sun' ? 0.6 : 0.2 + 0.3 * b.lit)
      ctx.fillStyle = bloom
      ctx.beginPath()
      ctx.arc(at[0], at[1], reach, 0, Math.PI * 2)
      ctx.arc(at[0], at[1], r, 0, Math.PI * 2, true)
      ctx.fill()
    } else {
      // A steady point of light in the planet's colour, as the stars', and its light in the air
      const size = Math.max(7, (8.6 - 1.5 * b.mag) * 1.7) * zoom
      ctx.globalAlpha = b.mag > 5 ? 0.75 : 1
      ctx.drawImage(pointOfLight(colour, size, dpr), at[0] - size / 2, at[1] - size / 2, size, size)
      if (b.mag < 2) {
        const wide = size * 3.2
        ctx.globalAlpha = 0.24
        ctx.drawImage(starHaze(colour), at[0] - wide / 2, at[1] - wide / 2, wide, wide)
      }
      ctx.globalAlpha = 1
    }
  }
  ctx.globalCompositeOperation = 'source-over'

  // ---- The clouds, over the sky and under the names (a small canvas laid over smoothed) ----
  if (scene.clouds) {
    const step = rough ? DOME_CLOUD_STEP.moving : DOME_CLOUD_STEP.still
    const layer = domeClouds(w, h, (x, y) => unproject(cam, x, y), scene.clouds, step)
    if (layer) {
      ctx.imageSmoothingEnabled = true
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(layer, 0, 0, layer.width * step, layer.height * step)
    }
  }

  // ---- Names: what is chosen first, the bodies, the brighter stars, the deep sky, the figures; each in
  // the first free place round its mark, or not written at all: none over another, none under the page's words ----
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'left'
  ctx.shadowColor = 'rgba(4,5,14,0.9)'
  ctx.shadowBlur = 3
  const taken: Box[] = keepOff ? [keepOff] : []
  const put = (text: string, x: number, y: number, off: number, font: string, colour: string, centred = false) => {
    if (x < -20 || y < -20 || x > w + 20 || y > h + 20) return
    ctx.font = font
    const wide = ctx.measureText(text).width
    const half = 8
    const places: [number, number][] = centred
      ? [[x - wide / 2, y], [x - wide / 2, y + 16], [x - wide / 2, y - 16]]
      : [[x + off, y - 7], [x + off, y + 9], [x - off - wide, y - 7], [x - off - wide, y + 9]]
    for (const [left, mid] of places) {
      const box = { left: left - 3, right: left + wide + 3, top: mid - half, bottom: mid + half }
      if (box.left < 2 || box.right > w - 2) continue
      if (taken.some((b) => box.left < b.right && box.right > b.left && box.top < b.bottom && box.bottom > b.top)) continue
      taken.push(box)
      ctx.fillStyle = colour
      ctx.fillText(text, left, mid)
      return
    }
  }
  // The land covers what has set: no name of it is written over the ground
  const hidden = (alt: number) => scene.ground && scene.light !== 'day' && alt < 0.5
  for (const b of scene.bodies) {
    // The chosen one is named by its ring or arrow (drawMark)
    if (scene.mark?.label === scene.name(b.name)) continue
    if (hidden(b.alt) || !projectDir(cam, dirOf(b.az, b.alt), at)) continue
    put(scene.name(b.name), at[0], at[1], b.key === 'sun' || b.key === 'moon' ? Math.max(11, 0.34 * deg) : 9, `14px ${SERIF}`, nameColour(BODY_COLOUR[b.key] ?? '#ffffff'))
  }
  // Seen wide, only the stars everyone knows; more of them as one zooms in
  const nameTo = 1.5 + 1.6 * Math.log2(Math.max(1, 100 / view.fov))
  const up = () => !hidden(unprojectedAlt(cam, at))
  for (const i of [...stars.named].sort((a, b) => stars.mag[a] - stars.mag[b])) {
    if (stars.mag[i] > Math.min(limit, nameTo)) break
    if (!projectXYZ(sky, stars.v[i * 3], stars.v[i * 3 + 1], stars.v[i * 3 + 2], at) || !up()) continue
    put(scene.name(STAR_NAMES[stars.hip[i]]), at[0], at[1], 8, `12.5px ${SERIF}`, 'rgba(232,228,246,0.82)')
  }
  // The Messier objects' numbers (with their names zoomed in), the brighter first
  for (const { m, v } of [...dsos].sort((a, b) => a.m.mag - b.m.mag)) {
    if (!(view.fov <= 67 || m.mag <= 1.7) || !projectDir(sky, v, at) || !up()) continue
    const name = view.fov <= 45 && (scene.en ? m.en : m.zh)
    put(name ? `M${m.n} ${messierName(m, scene.en)}` : `M${m.n}`, at[0], at[1], Math.max(4, (m.size[0] / 60 / 2) * deg) + 4, `12px ${SERIF}`, nameColour(DSO_COLOUR[m.kind]))
  }
  if ('letterSpacing' in ctx) ctx.letterSpacing = scene.en ? '1px' : '3px'
  for (const rank of [1, 2]) {
    if (rank === 2 && view.fov > 75) break
    for (const f of figures) {
      if (f.c.rank !== rank || !projectDir(sky, f.label, at) || !up()) continue
      put(scene.figures === 'west' && scene.en ? f.c.en : f.c.name, at[0], at[1], 0, `12px ${SERIF}`, 'rgba(196,188,232,0.86)', true)
    }
  }
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px'
  ctx.shadowBlur = 0

  // ---- The land: the glow low round the sky, a far ridge pale with distance and a near one black ----
  if (scene.ground && scene.light !== 'day') drawLand(ctx, cam, view, scene.light === 'night' ? 1 : 0.6)

  // ---- The ground: a see-through shade over the sky below, so it shows dimly through ----
  if (scene.ground) {
    const g = groundOf(cam, view)
    ctx.beginPath()
    if (g.kind === 'line') ctx.rect(-10, g.y, w + 20, h - g.y + 10)
    else if (g.inside) ctx.arc(g.x, g.y, g.r, 0, Math.PI * 2)
    else {
      ctx.rect(-10, -10, w + 20, h + 20)
      ctx.arc(g.x, g.y, g.r, 0, Math.PI * 2, true)
    }
    ctx.fillStyle = scene.light === 'day' ? 'rgba(46,58,40,0.72)' : 'rgba(4,4,12,0.97)'
    ctx.fill('evenodd')
  }

  // ---- The horizon, with the compass round it ----
  ctx.strokeStyle = scene.ground && scene.light !== 'day' ? 'rgba(230,205,152,0.16)' : 'rgba(230,205,152,0.6)'
  ctx.lineWidth = 0.8
  ctx.beginPath()
  let pen = false
  const prev: [number, number] = [0, 0]
  for (let az = 0; az <= 360; az += 2) {
    if (!projectDir(cam, dirOf(az, 0), at)) {
      pen = false
      continue
    }
    if (pen && Math.hypot(at[0] - prev[0], at[1] - prev[1]) < Math.max(w, h)) ctx.lineTo(at[0], at[1])
    else ctx.moveTo(at[0], at[1])
    pen = true
    prev[0] = at[0]
    prev[1] = at[1]
  }
  ctx.stroke()
  ctx.textAlign = 'center'
  for (const [zh, en, az] of COMPASS) {
    if (!projectDir(cam, dirOf(az, 0), at)) continue
    const major = az % 90 === 0
    ctx.font = `${major ? 18 : 13}px ${SERIF}`
    ctx.fillStyle = major ? '#e6cd98' : 'rgba(214,202,226,0.7)'
    // One half off the screen's edge is left out
    if (at[0] < 24 || at[0] > w - 24) continue
    ctx.fillText(scene.en ? en : zh, at[0], at[1] + (major ? 18 : 16))
  }
  // Where the middle of the view is: a faint cross
  ctx.strokeStyle = 'rgba(255,255,255,0.14)'
  ctx.beginPath()
  ctx.moveTo(cam.cx - 8, cam.cy)
  ctx.lineTo(cam.cx + 8, cam.cy)
  ctx.moveTo(cam.cx, cam.cy - 8)
  ctx.lineTo(cam.cx, cam.cy + 8)
  ctx.stroke()

  if (scene.mark) drawMark(ctx, cam, scene.mark, w, h)
}

/** A smooth wandering value along the horizon, the same every time: a few sines of their own phases */
function ridge(az: number, waves: [number, number, number][]) {
  let h = 0
  for (const [f, a, p] of waves) h += a * Math.sin((az * f * Math.PI) / 180 + p)
  return h
}
const FAR: [number, number, number][] = [[2, 0.9, 0.3], [5, 0.55, 2.1], [11, 0.3, 4.4], [23, 0.12, 1.7]]
const NEAR: [number, number, number][] = [[3, 1.1, 5.2], [7, 0.6, 0.9], [17, 0.28, 3.3], [41, 0.1, 2.6]]
/** The far ridge's height (degrees) at an azimuth */
const farAt = (az: number) => 2.6 + 1.5 * ridge(az, FAR)
/** The near ridge's, with a stand of pines here and there along it */
function nearAt(az: number) {
  const base = Math.max(0.5, 1.3 + 1.7 * ridge(az, NEAR))
  // Pines: narrow spires on the parts of the ridge where a stand grows
  const stand = Math.sin((az * 4 * Math.PI) / 180 + 1.3) + 0.6 * Math.sin((az * 9 * Math.PI) / 180 + 4.1)
  if (stand < 0.5) return base
  const cell = 0.55
  const i = Math.floor(az / cell)
  const seed = Math.sin(i * 12.9898) * 43758.5453
  const r = seed - Math.floor(seed)
  const d = Math.abs(az - (i + 0.5) * cell) / (cell / 2)
  return base + (1 + 2.2 * r) * Math.max(0, 1 - d) * Math.min(1, (stand - 0.5) * 2)
}

/**
 * The land round the dome view, as a night photograph under the Milky Way shows it: a glow low over
 * the horizon all round (airglow, violet, and a little gold close to the land), a far ridge greyed by the air between, and a near
 * ridge with pines, black. Each is a band between the horizon and its height, so the ground below
 * (the see-through shade) stays as it was. Only the half of the horizon one faces is worked through.
 */
function drawLand(ctx: CanvasRenderingContext2D, cam: Camera, view: DomeView, light: number) {
  const at: [number, number] = [0, 0]
  const band = (lo: (az: number) => number, hi: (az: number) => number, step: number) => {
    const top: [number, number][] = []
    const bottom: [number, number][] = []
    for (let az = view.az - 95; az <= view.az + 95; az += step) {
      const a = ((az % 360) + 360) % 360
      if (projectDir(cam, dirOf(a, hi(a)), at)) top.push([at[0], at[1]])
      if (projectDir(cam, dirOf(a, lo(a)), at)) bottom.push([at[0], at[1]])
    }
    if (top.length < 2 || bottom.length < 2) return false
    ctx.beginPath()
    ctx.moveTo(top[0][0], top[0][1])
    for (const [x, y] of top) ctx.lineTo(x, y)
    for (let i = bottom.length - 1; i >= 0; i--) ctx.lineTo(bottom[i][0], bottom[i][1])
    ctx.closePath()
    return true
  }
  ctx.save()
  ctx.globalCompositeOperation = 'source-over'
  // The glow of the air: violet high up, a little gold low over the land, in rings of a degree
  for (let a = 0; a < 30; a += 0.6) {
    if (!band(() => a, () => a + 0.62, 3)) continue
    const t = (1 - a / 30) ** 2
    ctx.fillStyle = `rgba(104, 88, 178, ${(0.2 * t * light).toFixed(3)})`
    ctx.fill()
    if (a < 11) {
      ctx.fillStyle = `rgba(222, 170, 112, ${(0.2 * (1 - a / 11) ** 2 * light).toFixed(3)})`
      ctx.fill()
    }
  }
  if (band(() => -0.5, farAt, 0.5)) {
    ctx.fillStyle = 'rgba(20, 17, 38, 0.97)'
    ctx.fill()
  }
  if (band(() => -0.5, nearAt, 0.2)) {
    ctx.fillStyle = '#04040c'
    ctx.fill()
  }
  // Just below the horizon the ground is solid; further down the see-through shade takes over
  if (band(() => -6, () => -0.4, 2)) {
    ctx.fillStyle = 'rgba(4, 4, 12, 0.9)'
    ctx.fill()
  }
  ctx.restore()
}

/** A line of azimuths and altitudes added to the current path, as traceLine */
function traceAzAlt(ctx: CanvasRenderingContext2D, cam: Camera, points: AzAlt[], w: number, h: number) {
  const a: [number, number] = [0, 0]
  const b: [number, number] = [0, 0]
  let ok = false
  for (let i = 0; i < points.length; i++) {
    const was = ok
    ;[a[0], a[1]] = [b[0], b[1]]
    ok = projectDir(cam, dirOf(points[i].az, points[i].alt), b)
    if (!ok || !was || Math.hypot(a[0] - b[0], a[1] - b[1]) > Math.max(w, h)) continue
    ctx.moveTo(a[0], a[1])
    ctx.lineTo(b[0], b[1])
  }
}

/** The day's paths, as the map draws them: the way gone dashed and faint, the way to come solid, a
 *  dot at each whole hour; the chosen one's bolder with its hours named, the others faded by it.
 *  And the history track: the line, a dot on each date mark (named), a ring where it began. */
function drawPaths(ctx: CanvasRenderingContext2D, cam: Camera, scene: DomeScene, w: number, h: number) {
  const at: [number, number] = [0, 0]
  ctx.save()
  ctx.globalCompositeOperation = 'source-over'
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  const paths = scene.paths ?? []
  const anyLit = paths.some((p) => p.lit)
  // The chosen one last, over the others
  for (const p of [...paths].sort((x, y) => Number(x.lit) - Number(y.lit))) {
    const fade = anyLit && !p.lit ? 0.25 : 1
    ctx.strokeStyle = p.colour
    ctx.fillStyle = p.colour
    ctx.lineWidth = p.lit ? 1.4 : 0.9
    ctx.setLineDash([1.5, 5])
    ctx.globalAlpha = (p.lit ? 0.6 : 0.35) * fade
    ctx.beginPath()
    traceAzAlt(ctx, cam, p.line.slice(0, p.now + 1), w, h)
    ctx.stroke()
    ctx.setLineDash([])
    ctx.globalAlpha = (p.lit ? 0.9 : 0.5) * fade
    ctx.beginPath()
    traceAzAlt(ctx, cam, p.line.slice(p.now), w, h)
    ctx.stroke()
    ctx.globalAlpha = 0.75 * fade
    for (const hr of p.hours) {
      if (!projectDir(cam, dirOf(hr.az, hr.alt), at)) continue
      ctx.beginPath()
      ctx.arc(at[0], at[1], p.lit ? 1.9 : 1.2, 0, Math.PI * 2)
      ctx.fill()
    }
    if (p.lit) {
      ctx.font = `12.5px ${SERIF}`
      ctx.globalAlpha = 0.9
      const here = p.line[p.now]
      const now: [number, number] = [0, 0]
      const hereOk = here && projectDir(cam, dirOf(here.az, here.alt), now)
      for (const hr of p.hours) {
        if (!projectDir(cam, dirOf(hr.az, hr.alt), at)) continue
        // None right on the body, where its name is
        if (hereOk && Math.hypot(at[0] - now[0], at[1] - now[1]) < 48) continue
        ctx.fillText(hr.label, at[0] + 5, at[1] - 6)
      }
    }
  }
  const hist = scene.history
  if (hist) {
    ctx.strokeStyle = hist.colour
    ctx.fillStyle = hist.colour
    ctx.lineWidth = 2
    ctx.globalAlpha = 0.8
    ctx.beginPath()
    traceAzAlt(ctx, cam, hist.line, w, h)
    ctx.stroke()
    ctx.font = `12.5px ${SERIF}`
    for (const tick of hist.ticks) {
      if (!projectDir(cam, dirOf(tick.az, tick.alt), at)) continue
      ctx.globalAlpha = 0.9
      ctx.beginPath()
      ctx.arc(at[0], at[1], 2.2, 0, Math.PI * 2)
      ctx.fill()
      ctx.globalAlpha = 0.8
      ctx.fillText(tick.label, at[0] + 5, at[1] + 5)
    }
    const start = hist.line[0]
    if (start && projectDir(cam, dirOf(start.az, start.alt), at)) {
      ctx.globalAlpha = 0.9
      ctx.beginPath()
      ctx.arc(at[0], at[1], 3.5, 0, Math.PI * 2)
      ctx.stroke()
    }
  }
  ctx.restore()
}

/** A Messier object's mark, as the map draws it: a galaxy an ellipse along its long axis, a globular
 *  cluster a crossed circle, an open cluster a dashed one, a planetary nebula a small circle with
 *  ticks, other nebulae a rounded square; galaxies and nebulae on a faint glow */
function drawMessier(ctx: CanvasRenderingContext2D, m: Messier, x: number, y: number, r: number, turn: number, colour: string) {
  const flat = Math.max(0.45, m.size[1] / m.size[0])
  ctx.save()
  ctx.translate(x, y)
  ctx.strokeStyle = colour
  ctx.fillStyle = colour
  if (m.kind !== 'oc' && m.kind !== 'asterism') {
    ctx.save()
    ctx.rotate(turn)
    ctx.scale(1, flat)
    ctx.globalAlpha = Math.min(0.22, Math.max(0.06, (11 - m.mag) / 40))
    ctx.beginPath()
    ctx.arc(0, 0, r * 1.1, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }
  ctx.globalAlpha = 0.9
  ctx.beginPath()
  switch (m.kind) {
    case 'galaxy':
      ctx.rotate(turn)
      ctx.ellipse(0, 0, r, r * flat, 0, 0, Math.PI * 2)
      break
    case 'gc':
      ctx.arc(0, 0, r, 0, Math.PI * 2)
      ctx.moveTo(-r, 0)
      ctx.lineTo(r, 0)
      ctx.moveTo(0, -r)
      ctx.lineTo(0, r)
      break
    case 'oc':
    case 'asterism':
      ctx.setLineDash([3, 2.5])
      ctx.arc(0, 0, r, 0, Math.PI * 2)
      break
    case 'pn':
      ctx.arc(0, 0, r * 0.6, 0, Math.PI * 2)
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        ctx.moveTo(dx * r, dy * r)
        ctx.lineTo(dx * r * 0.6, dy * r * 0.6)
      }
      break
    default:
      if (ctx.roundRect) ctx.roundRect(-r, -r, 2 * r, 2 * r, r * 0.2)
      else ctx.rect(-r, -r, 2 * r, 2 * r)
  }
  ctx.stroke()
  ctx.restore()
}

/** The chosen one: a ring round it with its name, or an arrow at the edge pointing the way to it */
function drawMark(ctx: CanvasRenderingContext2D, cam: Camera, mark: NonNullable<DomeScene['mark']>, w: number, h: number) {
  const m = markPlace(cam, dirOf(mark.az, mark.alt), w, h)
  ctx.save()
  ctx.globalAlpha = 1
  ctx.lineWidth = 1
  ctx.strokeStyle = 'rgba(244,206,128,0.95)'
  ctx.fillStyle = 'rgba(244,206,128,0.95)'
  ctx.font = `14px ${SERIF}`
  ctx.textBaseline = 'middle'
  if (m.inView) {
    ctx.beginPath()
    ctx.arc(m.x, m.y, 15, 0, Math.PI * 2)
    ctx.stroke()
    // Four short ticks, as a sight
    for (const a of [0, 0.5, 1, 1.5]) {
      const [c, s] = [Math.cos(a * Math.PI), Math.sin(a * Math.PI)]
      ctx.beginPath()
      ctx.moveTo(m.x + c * 15, m.y + s * 15)
      ctx.lineTo(m.x + c * 21, m.y + s * 21)
      ctx.stroke()
    }
  } else {
    // An arrowhead pointing out towards it, its name on the inner side
    ctx.save()
    ctx.translate(m.x, m.y)
    ctx.rotate(m.angle)
    ctx.beginPath()
    ctx.moveTo(14, 0)
    ctx.lineTo(-6, -9)
    ctx.lineTo(-2, 0)
    ctx.lineTo(-6, 9)
    ctx.closePath()
    ctx.fill()
    ctx.restore()
  }
  // The name: beside the ring, or inside the arrow, kept on the screen
  const text = mark.label
  const width = ctx.measureText(text).width
  // Above the ring (a star's or body's own name sits to its right), or inside the arrow
  let [tx, ty] = m.inView ? [m.x, m.y - 32] : [m.x - Math.cos(m.angle) * 26, m.y - Math.sin(m.angle) * 22]
  ctx.textAlign = 'left'
  tx -= width / 2
  tx = Math.max(6, Math.min(w - 6 - width, tx))
  ty = Math.max(10, Math.min(h - 10, ty))
  ctx.shadowColor = 'rgba(0,0,0,0.8)'
  ctx.shadowBlur = 4
  ctx.fillText(text, tx, ty)
  ctx.restore()
}

/** The Moon's disc, lit on the side towards the Sun as much as it is */
function drawMoon(ctx: CanvasRenderingContext2D, cam: ReturnType<typeof cameraFor>, at: [number, number], r: number, moon: SkyBody, sun: SkyBody) {
  const s: [number, number] = [0, 0]
  // Which way the Sun lies on the screen from the Moon: a step from the Moon towards it
  const mv = dirOf(moon.az, moon.alt)
  const sv = dirOf(sun.az, sun.alt)
  const step: V3 = [mv[0] + (sv[0] - mv[0]) * 0.02, mv[1] + (sv[1] - mv[1]) * 0.02, mv[2] + (sv[2] - mv[2]) * 0.02]
  const len = Math.hypot(...step)
  projectDir(cam, [step[0] / len, step[1] / len, step[2] / len], s)
  const turn = Math.atan2(s[1] - at[1], s[0] - at[0])
  ctx.save()
  ctx.translate(at[0], at[1])
  ctx.rotate(turn)
  // The dark disc, then the lit part: a half towards the Sun, and the terminator's ellipse
  ctx.fillStyle = '#2a2e3a'
  ctx.beginPath()
  ctx.arc(0, 0, r, 0, Math.PI * 2)
  ctx.fill()
  const k = 1 - 2 * moon.lit
  ctx.fillStyle = '#f2efe4'
  ctx.beginPath()
  ctx.arc(0, 0, r, -Math.PI / 2, Math.PI / 2)
  ctx.ellipse(0, 0, Math.abs(k) * r, r, 0, Math.PI / 2, -Math.PI / 2, k > 0)
  ctx.fill()
  ctx.restore()
}
