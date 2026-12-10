// How the 小六壬 counter moves on the finger board (RFC-oracle-lab §13.3): from 大安 it hops the
// month's count, rests, the day's, rests, the hour's, and stays on the palace reached. Pure, like
// tossPlan.ts. A long count (numbers in the thousands) is played as its last few rounds: it lands the
// same, the page says the full count.

import { MAT_Y } from './tossPlan'

export type Vec3 = [number, number, number]

/** The six palaces as the fingers hold them: 大安 at the root of the index finger, then up and round
 *  clockwise to 空亡 at the root of the middle finger. Felt coordinates (z towards the viewer) */
export const CELLS: [number, number][] = [
  [-2.4, 1.5],
  [-2.4, -0.5],
  [0, -0.5],
  [2.4, -0.5],
  [2.4, 1.5],
  [0, 1.5],
]
export const CELL = { w: 2.1, d: 1.7 }
export const BOARD = { w: 7.6, d: 4.0, h: 0.12, z: 0.5 }
export const TOKEN = { r: 0.3, h: 0.16 }
const REST_Y = MAT_Y + BOARD.h + 0.03 + TOKEN.h / 2
const PAUSE = 0.45
const MAX_HOPS = 18

export interface Hop {
  from: number
  to: number
  t0: number
  t1: number
}

export interface PalmPlan {
  hops: Hop[]
  /** When each of the three counts is done, and the cell it landed on */
  stages: { at: number; cell: number }[]
  duration: number
}

/** Hops played for a count: n − 1, or its last rounds when that is long */
export function hopsFor(count: number): number {
  const n = count - 1
  return n <= MAX_HOPS ? n : (n % 6) + 12
}

export function planPalm(counts: [number, number, number]): PalmPlan {
  const hops: Hop[] = []
  const stages: PalmPlan['stages'] = []
  let cell = 0
  let t = 0.2
  for (const c of counts) {
    const n = hopsFor(c)
    const each = n ? Math.min(0.2, Math.max(0.05, 1.4 / n)) : 0
    for (let k = 0; k < n; k++) {
      const to = (cell + 1) % 6
      hops.push({ from: cell, to, t0: t, t1: t + each })
      cell = to
      t += each
    }
    stages.push({ at: t, cell })
    t += PAUSE
  }
  return { hops, stages, duration: t - PAUSE + 0.1 }
}

export function cellPos(cell: number): Vec3 {
  const [x, z] = CELLS[cell]
  // in the cell's far left corner, clear of its name
  return [x - 0.72, REST_Y, z - 0.52]
}

/** The counter at time t: hopping in an arc between cells, still between counts */
export function tokenPose(plan: PalmPlan, t: number): Vec3 {
  let last = 0
  for (const h of plan.hops) {
    if (t < h.t0) return cellPos(h.from)
    if (t <= h.t1) {
      const u = (t - h.t0) / (h.t1 - h.t0)
      const a = cellPos(h.from)
      const b = cellPos(h.to)
      return [a[0] + (b[0] - a[0]) * u, a[1] + Math.sin(Math.PI * u) * 0.5, a[2] + (b[2] - a[2]) * u]
    }
    last = h.to
  }
  return cellPos(last)
}
