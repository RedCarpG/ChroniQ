// The 太阳系's backdrop: a stretch of the real sky behind the planets, as a long-exposure photograph
// shows it. The Milky Way from Cygnus down through Sagittarius to Carina, laid out in galactic
// coordinates (the plane across the window, a little tilted), with its star clouds and dark lanes
// from the same model as the 天象 page's; the catalogue's stars to magnitude 5 where they really
// are along it; and below them a dust of fainter stars, crowding towards the band as real ones do.

import { BRIGHT_STARS, STAR_FIELDS } from '../lib/brightStars'
import { apart, bandBrightness, bandSpread, dustAt, equatorialToGalactic, gaussian, seeded } from '../lib/galaxy'
import { PALETTE, PSF, colourIndex, mixWhite } from './starLight'

/** Where the window's middle looks (galactic longitude), how far across it reaches and its tilt */
const CENTRE_L = 20
const ACROSS = 150
const TILT = -0.42

/** A soft round light, white, drawn once and scaled for every patch of the band */
function softSprite(px: number) {
  const el = document.createElement('canvas')
  el.width = el.height = px
  const g = el.getContext('2d')
  if (g) {
    const grad = g.createRadialGradient(px / 2, px / 2, 0, px / 2, px / 2, px / 2)
    grad.addColorStop(0, 'rgb(255 255 255 / 1)')
    grad.addColorStop(0.35, 'rgb(255 255 255 / 0.55)')
    grad.addColorStop(0.7, 'rgb(255 255 255 / 0.14)')
    grad.addColorStop(1, 'rgb(255 255 255 / 0)')
    g.fillStyle = grad
    g.fillRect(0, 0, px, px)
  }
  return el
}

/** A star's point of light in one of the palette's colours, `px` device pixels across */
function starSprite(colour: number, px: number) {
  const el = document.createElement('canvas')
  el.width = el.height = px
  const g = el.getContext('2d')
  if (g) {
    const grad = g.createRadialGradient(px / 2, px / 2, 0, px / 2, px / 2, px / 2)
    for (const [offset, white, alpha] of PSF) {
      const c = parseInt(mixWhite(PALETTE[colour], white).slice(1), 16)
      grad.addColorStop(offset, `rgb(${c >> 16} ${(c >> 8) & 255} ${c & 255} / ${alpha})`)
    }
    g.fillStyle = grad
    g.fillRect(0, 0, px, px)
  }
  return el
}

/** How the backdrop lays the sky out, for the Milky Way's map (milkyWayMap) */
export const spaceProjection = (w: number, h: number) => ({ kind: 'galactic' as const, cx: w / 2, cy: h / 2, scale: Math.max(w, h) / ACROSS, centreL: CENTRE_L, tilt: TILT })

/**
 * Paint the backdrop on a canvas the size of the window (css pixels w × h, at dpr). With `map` (the
 * real Milky Way from NASA's map, laid out as spaceProjection) it stands for the drawn band, its
 * lanes and its dust of faint stars; the catalogue's stars go over either.
 */
export function paintSpace(ctx: CanvasRenderingContext2D, w: number, h: number, dpr: number, map: HTMLCanvasElement | null = null) {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.globalCompositeOperation = 'source-over'
  ctx.globalAlpha = 1
  ctx.fillStyle = '#03050a'
  ctx.fillRect(0, 0, w, h)
  if (map) ctx.drawImage(map, 0, 0, w, h)

  // Galactic (l, b) → the window: l grows to the left (as the sky is seen from inside), b upwards
  const scale = Math.max(w, h) / ACROSS
  const [cos, sin] = [Math.cos(TILT), Math.sin(TILT)]
  const toScreen = (l: number, b: number): [number, number] => {
    const dl = ((l - CENTRE_L + 540) % 360) - 180
    const x = -dl * scale
    const y = -b * scale
    return [w / 2 + x * cos - y * sin, h / 2 + x * sin + y * cos]
  }
  const reach = Math.hypot(w, h) / 2 / scale + 12
  const inView = (l: number) => Math.abs(((l - CENTRE_L + 540) % 360) - 180) < reach

  // ---- The band's glow: many faint soft patches, adding up where the band is bright ----
  const rand = seeded(4711)
  // Slow waves along and across the band: its star clouds and the gaps between them
  const phase = [rand(), rand(), rand()].map((x) => x * Math.PI * 2)
  const clumps = (l: number, b: number) =>
    0.5 + 0.5 * (0.45 * Math.sin(l * 0.105 + phase[0]) + 0.3 * Math.sin(l * 0.29 + b * 0.35 + phase[1]) + 0.25 * Math.sin(l * 0.71 - b * 0.8 + phase[2]))
  const soft = softSprite(64)
  ctx.globalCompositeOperation = 'lighter'
  const patches = map ? 0 : 5200
  for (let i = 0; i < patches; i++) {
    const l = (CENTRE_L - reach + rand() * 2 * reach + 360) % 360
    const b = gaussian(rand) * bandSpread(l) * 0.9
    const lit = (bandBrightness(l) / 1.6) * (0.25 + 0.75 * clumps(l, b)) * dustAt(l, b)
    if (rand() > lit) continue
    const [x, y] = toScreen(l, b)
    const r = (0.7 + rand() * 1.6 + bandSpread(l) * 0.14) * scale
    if (x < -r || y < -r || x > w + r || y > h + r) continue
    // Towards the centre the bulge's old stars make it warmer; elsewhere a faint blue-white
    const warm = Math.max(0, 1 - apart(l, 0) / 50)
    ctx.globalAlpha = 0.014 + 0.026 * lit
    ctx.drawImage(tinted(soft, warm), x - r, y - r, 2 * r, 2 * r)
  }
  // …and its grain: the star clouds are stars too many to tell apart, a fine speckle over the glow
  const grain = map ? 0 : Math.round((w * h) / 260)
  for (let i = 0; i < grain; i++) {
    const l = (CENTRE_L - reach + rand() * 2 * reach + 360) % 360
    const b = gaussian(rand) * bandSpread(l) * 0.85
    const lit = (bandBrightness(l) / 1.6) * (0.2 + 0.8 * clumps(l, b)) * dustAt(l, b)
    if (rand() > lit) continue
    const [x, y] = toScreen(l, b)
    if (x < 0 || y < 0 || x > w || y > h) continue
    ctx.globalAlpha = 0.12 + 0.3 * rand() * lit
    ctx.fillStyle = rand() < 0.5 ? '#e9ecf6' : '#f6eedf'
    ctx.fillRect(x, y, 0.6, 0.6)
  }

  // ---- The dark lanes: the Great Rift through Cygnus and Aquila, and the Coalsack ----
  ctx.globalCompositeOperation = 'source-over'
  for (let l = 6; l <= 86 && !map; l += 0.8) {
    if (!inView(l)) continue
    const depth = Math.min(1, Math.min(l - 6, 86 - l) / 14)
    const b = 1.8 + 0.6 * Math.sin(l * 0.23 + phase[2]) + gaussian(rand) * 0.5
    const [x, y] = toScreen(l, b)
    const r = (1.4 + rand() * 1.4) * scale
    ctx.globalAlpha = 0.16 * depth
    ctx.drawImage(darkSprite(soft), x - r, y - r, 2 * r, 2 * r)
  }

  // ---- The faint stars: a dust of them, crowding towards the band ----
  ctx.globalCompositeOperation = 'lighter'
  const faint = map ? 0 : Math.round((w * h) / 520)
  for (let i = 0, made = 0; made < faint && i < faint * 6; i++) {
    const x = rand() * w
    const y = rand() * h
    // Back from the window to galactic latitude, to crowd them near the plane
    const dx = x - w / 2
    const dy = y - h / 2
    const gx = dx * cos + dy * sin
    const gy = -dx * sin + dy * cos
    const l = (CENTRE_L - gx / scale + 360) % 360
    const b = -gy / scale
    const near = Math.exp(-((b / (bandSpread(l) * 2.2)) ** 2)) * (bandBrightness(l) / 1.6) * dustAt(l, b)
    if (rand() > 0.22 + 0.78 * near) continue
    made++
    // Magnitudes 5 to 8.5, many more faint than bright
    const mag = 8.5 - 3.5 * rand() ** 2.2
    const colour = rand() < 0.62 ? 3 : rand() < 0.5 ? 2 : rand() < 0.5 ? 4 : 5
    const c = parseInt(PALETTE[colour].slice(1), 16)
    ctx.globalAlpha = Math.max(0.08, Math.min(0.75, 1.55 - 0.17 * mag))
    ctx.fillStyle = `rgb(${c >> 16} ${(c >> 8) & 255} ${c & 255})`
    const r = mag < 6.2 ? 0.75 : 0.55
    ctx.fillRect(x - r, y - r, 2 * r, 2 * r)
  }

  // ---- The catalogue's stars, where they are ----
  const sprites = new Map<number, HTMLCanvasElement>()
  for (let i = 0; i < BRIGHT_STARS.length; i += STAR_FIELDS) {
    const mag = BRIGHT_STARS[i + 3]
    const [l, b] = equatorialToGalactic(BRIGHT_STARS[i + 1], BRIGHT_STARS[i + 2])
    if (!inView(l)) continue
    const [x, y] = toScreen(l, b)
    if (x < -8 || y < -8 || x > w + 8 || y > h + 8) continue
    // Its glow in device pixels, odd so the centre is a pixel's: a bright star a little larger, not much
    const px = Math.max(3, Math.round(dpr * (2.2 + Math.max(0, 4 - mag) * 1.5))) | 1
    const colour = colourIndex(BRIGHT_STARS[i + 4])
    const key = colour * 100 + px
    let sprite = sprites.get(key)
    if (!sprite) sprites.set(key, (sprite = starSprite(colour, px)))
    ctx.globalAlpha = Math.max(0.25, Math.min(1, 1.15 - 0.16 * mag))
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.drawImage(sprite, Math.round(x * dpr) - (px >> 1), Math.round(y * dpr) - (px >> 1))
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  }
  ctx.globalCompositeOperation = 'source-over'
  ctx.globalAlpha = 1
}

/** The soft light tinted: a faint blue-white, or warmer (towards the galactic centre) */
const tints = new Map<string, HTMLCanvasElement>()
function tinted(soft: HTMLCanvasElement, warm: number) {
  const step = Math.round(warm * 4)
  const key = `${soft.width}-${step}`
  let el = tints.get(key)
  if (!el) {
    el = document.createElement('canvas')
    el.width = el.height = soft.width
    const g = el.getContext('2d')
    if (g) {
      g.drawImage(soft, 0, 0)
      g.globalCompositeOperation = 'source-in'
      const t = step / 4
      g.fillStyle = `rgb(${Math.round(196 + 44 * t)} ${Math.round(206 + 14 * t)} ${Math.round(236 - 46 * t)})`
      g.fillRect(0, 0, el.width, el.height)
    }
    tints.set(key, el)
  }
  return el
}

/** The soft light as a shadow, for the dust */
let dark: HTMLCanvasElement | null = null
function darkSprite(soft: HTMLCanvasElement) {
  if (!dark) {
    dark = document.createElement('canvas')
    dark.width = dark.height = soft.width
    const g = dark.getContext('2d')
    if (g) {
      g.drawImage(soft, 0, 0)
      g.globalCompositeOperation = 'source-in'
      g.fillStyle = '#03050a'
      g.fillRect(0, 0, dark.width, dark.height)
    }
  }
  return dark
}
