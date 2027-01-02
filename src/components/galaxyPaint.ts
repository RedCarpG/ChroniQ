// The night behind the pages: a stretch of the real sky, the Milky Way across it from NASA's map
// (milkyWayMap) with the catalogue's stars where they are and a dust of fainter ones crowding towards
// the band. One look for the whole app: the 天书 pages (GalaxyBackdrop) each face a part of the sky of
// their own, and the 太阳系 looks down through the ecliptic and turns as its view tilts. Until the map has
// loaded, or without WebGL 2, the band is drawn soft from the model of it (lib/galaxy).
import { BRIGHT_STARS, STAR_FIELDS } from '../lib/brightStars'
import { bandBrightness, bandSpread, dustAt, galacticToEquatorial, gaussian, seeded } from '../lib/galaxy'
import { milkyWayMap, type MapProjection } from './milkyWayMap'
import { PALETTE, PSF, colourIndex, mixWhite } from './starLight'

const RAD = Math.PI / 180
type V3 = [number, number, number]

/** A view of the stars: its right, up and forward axes among them (J2000) and how wide it sees */
export interface GalaxyCamera {
  r: V3
  u: V3
  f: V3
  /** Degrees across the window's longer side */
  fov: number
}

const direction = (ra: number, dec: number): V3 => [Math.cos(dec * RAD) * Math.cos(ra * RAD), Math.cos(dec * RAD) * Math.sin(ra * RAD), Math.sin(dec * RAD)]
const galactic = (l: number, b: number) => direction(...galacticToEquatorial(l, b))
const combine = (a: V3, x: number, b: V3, y: number): V3 => [a[0] * x + b[0] * y, a[1] * x + b[1] * y, a[2] * x + b[2] * y]
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]

/** Looking towards galactic longitude l and latitude b, turned by `roll` degrees */
export function galacticCamera(l: number, b: number, roll: number, fov: number): GalaxyCamera {
  const f = galactic(l, b)
  const north = combine(galactic(l, b + 1), 1, f, -dot(galactic(l, b + 1), f))
  const size = Math.hypot(...north)
  const up = combine(north, 1 / size, f, 0)
  const right = cross(f, up)
  const [c, s] = [Math.cos(roll * RAD), Math.sin(roll * RAD)]
  return { r: combine(right, c, up, s), u: combine(up, c, right, -s), f, fov }
}

const OBLIQUITY = 23.4393 * RAD
const EQUINOX: V3 = [1, 0, 0]
const ECLIPTIC_90: V3 = [0, Math.cos(OBLIQUITY), Math.sin(OBLIQUITY)]
const ECLIPTIC_POLE: V3 = [0, -Math.sin(OBLIQUITY), Math.cos(OBLIQUITY)]
/** Looking down through the 太阳系 from above the ecliptic, the equinox to the right, tipped by `tilt` degrees */
export function eclipticCamera(tilt: number, fov = 105): GalaxyCamera {
  const [c, s] = [Math.cos(tilt * RAD), Math.sin(tilt * RAD)]
  return { r: EQUINOX, u: combine(ECLIPTIC_90, c, ECLIPTIC_POLE, s), f: combine(ECLIPTIC_90, s, ECLIPTIC_POLE, -c), fov }
}

/** A star's point of light in one of the palette's colours, `px` device pixels across */
const sprites = new Map<number, HTMLCanvasElement>()
function starSprite(colour: number, px: number) {
  const key = colour * 1000 + px
  let el = sprites.get(key)
  if (el) return el
  el = document.createElement('canvas')
  el.width = el.height = px
  const g = el.getContext('2d')
  if (g) {
    const light = g.createRadialGradient(px / 2, px / 2, 0, px / 2, px / 2, px / 2)
    for (const [offset, white, alpha] of PSF) {
      const c = parseInt(mixWhite(PALETTE[colour], white).slice(1), 16)
      light.addColorStop(offset, `rgb(${c >> 16} ${(c >> 8) & 255} ${c & 255} / ${alpha})`)
    }
    g.fillStyle = light
    g.fillRect(0, 0, px, px)
  }
  sprites.set(key, el)
  return el
}

/**
 * Paint the night on `canvas`, w × h css pixels, the camera's axis at (cx, cy). Painted again by itself
 * once the map has loaded (`again`, which the caller may leave out to have the call repeated as it was).
 */
export function paintGalaxy(canvas: HTMLCanvasElement, w: number, h: number, camera: GalaxyCamera, { cx = w / 2, cy = h / 2, strength = 1, again }: { cx?: number; cy?: number; strength?: number; again?: () => void } = {}) {
  const ctx = canvas.getContext('2d')
  if (!ctx || w < 4 || h < 4) return
  const dpr = Math.min(2, window.devicePixelRatio || 1)
  const [pw, ph] = [Math.round(w * dpr), Math.round(h * dpr)]
  if (canvas.width !== pw || canvas.height !== ph) {
    canvas.width = pw
    canvas.height = ph
  }
  const scale = Math.max(w, h) / (4 * Math.tan((camera.fov * RAD) / 4))
  const view: MapProjection = { kind: 'dome', cx, cy, scale, r: camera.r, u: camera.u, f: camera.f }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.globalCompositeOperation = 'source-over'
  ctx.globalAlpha = 1
  ctx.fillStyle = '#0c0b1d'
  ctx.fillRect(0, 0, w, h)
  const map = milkyWayMap(w, h, dpr, view, { strength }, again ?? (() => paintGalaxy(canvas, w, h, camera, { cx, cy, strength })))
  if (map) ctx.drawImage(map, 0, 0, w, h)

  /** Where a direction falls on the window, or null behind the view or off it */
  const place = (v: V3): [number, number] | null => {
    const z = dot(v, camera.f)
    if (z < -0.6) return null
    const k = (2 * scale) / (1 + z)
    const x = cx + dot(v, camera.r) * k
    const y = cy - dot(v, camera.u) * k
    return x < -12 || y < -12 || x > w + 12 || y > h + 12 ? null : [x, y]
  }
  const rand = seeded(4711)
  ctx.globalCompositeOperation = 'lighter'
  if (!map) {
    for (let i = 0; i < 2600; i++) {
      const l = rand() * 360
      const b = gaussian(rand) * bandSpread(l) * 0.9
      const light = (bandBrightness(l) / 1.6) * dustAt(l, b)
      const at = rand() < light && place(galactic(l, b))
      if (!at) continue
      const r = scale * 0.07
      const soft = ctx.createRadialGradient(at[0], at[1], 0, at[0], at[1], r)
      soft.addColorStop(0, `rgb(122 112 205 / ${0.07 * light * strength})`)
      soft.addColorStop(1, 'rgb(122 112 205 / 0)')
      ctx.fillStyle = soft
      ctx.fillRect(at[0] - r, at[1] - r, 2 * r, 2 * r)
    }
  }
  // The dust of faint stars: a part all over the sky, the rest along the band
  const count = Math.round((w * h) / 110)
  ctx.fillStyle = '#dfe6ff'
  for (let i = 0; i < count; i++) {
    const near = i % 3 > 0
    const l = rand() * 360
    const b = near ? gaussian(rand) * bandSpread(l) * 1.5 : Math.asin(2 * rand() - 1) / RAD
    const a = (0.06 + 0.5 * rand() ** 5) * (near ? 1 : 0.8)
    if (near && rand() > (bandBrightness(l) / 1.3) * dustAt(l, b)) continue
    const at = place(galactic(l, b))
    if (!at) continue
    ctx.globalAlpha = a
    ctx.fillRect(at[0], at[1], 0.7, 0.7)
  }
  // The catalogue's stars, where they are; a bright one larger, not much
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  for (let i = 0; i < BRIGHT_STARS.length; i += STAR_FIELDS) {
    const at = place(direction(BRIGHT_STARS[i + 1], BRIGHT_STARS[i + 2]))
    if (!at) continue
    const mag = BRIGHT_STARS[i + 3]
    const px = Math.max(3, Math.round(dpr * (2.4 + Math.max(0, 4.2 - mag) * 1.9))) | 1
    ctx.globalAlpha = Math.max(0.16, Math.min(1, 0.95 - 0.16 * mag))
    ctx.drawImage(starSprite(colourIndex(BRIGHT_STARS[i + 4]), px), Math.round(at[0] * dpr) - (px >> 1), Math.round(at[1] * dpr) - (px >> 1))
  }
  ctx.globalCompositeOperation = 'source-over'
  ctx.globalAlpha = 1
}
