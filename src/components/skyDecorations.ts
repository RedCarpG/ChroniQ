import { C, R, project } from './skyGeometry'

/** A small seeded random generator (mulberry32): the same hills every time */
function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let x = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296
  }
}

/** A ring of ground from the given inner line out far past any screen's corners (fill even-odd) */
const groundFrom = (inner: string) => `M${C - 4 * R} ${C}a${4 * R} ${4 * R} 0 1 0 ${8 * R} 0a${4 * R} ${4 * R} 0 1 0 ${-8 * R} 0Z${inner}`

/**
 * The skyline round the horizon, as an all-sky camera sees it: low rolling hills, a third of a
 * degree to about three degrees up, then dark ground beyond. (Stands of trees were tried: drawn this small
 * their round crowns read as bites out of the sky.) In map units, made once.
 */
export const SKYLINE = (() => {
  const rand = seeded(20261024)
  const waves = [2, 3, 5, 9].map((f, i) => ({ f, a: [0.9, 0.6, 0.4, 0.25][i], p: rand() * Math.PI * 2 }))
  const points: string[] = []
  for (let i = 0; i < 1440; i++) {
    const az = i / 4
    const h = 1.2 + 0.6 * waves.reduce((sum, w) => sum + w.a * Math.sin((az * w.f * Math.PI) / 180 + w.p), 0)
    const [x, y] = project(az, Math.max(0.3, h))
    points.push(`${x.toFixed(1)} ${y.toFixed(1)}`)
  }
  return groundFrom(`M${points.join('L')}Z`)
})()
/** Under one's feet there is no skyline: the ground starts at the horizon itself */
export const GROUND = groundFrom(`M${C - R} ${C}a${R} ${R} 0 1 0 ${2 * R} 0a${R} ${R} 0 1 0 ${-2 * R} 0Z`)
/** Azimuth ticks just outside the horizon, every 5° (longer every 30°) */
export const TICKS = Array.from({ length: 72 }, (_, i) => {
  const a = (i * 5 * Math.PI) / 180
  const [r0, r1] = [R + 2, R + (i % 6 === 0 ? 9 : 5)]
  return `M${(C - r0 * Math.sin(a)).toFixed(1)} ${(C - r0 * Math.cos(a)).toFixed(1)}L${(C - r1 * Math.sin(a)).toFixed(1)} ${(C - r1 * Math.cos(a)).toFixed(1)}`
}).join('')
/** The sky's colours from the zenith (first) out to the horizon, by how much sunlight there is */
export const SKY_STOPS: Record<string, [number, string][]> = {
  night: [[0, '#03050b'], [0.55, '#060913'], [0.85, '#0a0d19'], [1, '#121623']],
  twilight: [[0, '#0b1433'], [0.55, '#182553'], [0.85, '#2c3a6e'], [1, '#4a5486']],
  day: [[0, '#325a8c'], [0.7, '#4f78ab'], [1, '#8eaed0']],
  below: [[0, '#0b0806'], [0.7, '#15100c'], [1, '#221a14']],
}
/** The glow low in the sky all round (airglow, a town's light): its colour and strength */
export const HORIZON_GLOW: Record<string, [string, number]> = {
  night: ['#5c6478', 0.13],
  twilight: ['#7d84c4', 0.4],
  day: ['#e8f1ff', 0.26],
  below: ['#6a4a30', 0.25],
}
