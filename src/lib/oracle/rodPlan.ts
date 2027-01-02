// How the 梅花 props are laid on the felt (RFC-oracle-lab §3.2): the three sums of the reckoning in
// counting rods (算筹, 縱橫 notation), then 本卦, 互卦, 變卦 as wooden bars, line by line from the
// bottom. The cast is worked out first; this only says where each piece ends up and when it drops.
// Pure, like tossPlan.ts, so the layout is tested without three.js.
//
// Felt coordinates as in tossPlan.ts: x to the right, z towards the viewer, y up; the felt's top is
// MAT_Y. A hexagram's bottom line is nearest the viewer.

import { MAT_Y } from './tossPlan'

export type Vec3 = [number, number, number]

export type PieceKind = 'rod' | 'bar' | 'moving' | 'changed'

export interface Piece {
  kind: PieceKind
  /** Which group it belongs to: the three sums, then the three hexagrams */
  group: 'sum0' | 'sum1' | 'sum2' | 'ben' | 'hu' | 'bian'
  /** Where its centre ends up */
  p: Vec3
  /** Size along x and z once down (rods and bars lie flat) */
  sx: number
  sz: number
  /** When it starts to drop, in seconds from the start */
  at: number
}

export interface RodPlan {
  pieces: Piece[]
  /** When the last piece is down */
  duration: number
}

export interface RodInput {
  /** Upper sum, lower sum, moving sum (as the reckoning shows them) */
  sums: [number, number, number]
  ben: number
  hu: number
  bian: number
  /** 1–6 */
  moving: number
}

export const ROD = { len: 0.5, thick: 0.045, gap: 0.11, cell: 0.62 }
export const BAR = { len: 1.8, half: 0.78, depth: 0.2, height: 0.07, step: 0.36 }
const COLUMNS = [-3.2, 0, 3.2]
const SUM_Z = -1.9
const HEX_BOTTOM_Z = 2.5
const DROP = 0.32
const ROD_EVERY = 0.045
const BAR_EVERY = 0.11
/** At most this many digits are laid; a longer sum is laid as its remainder (the panel shows all) */
export const MAX_DIGITS = 4

/** The rods of one digit centred at (x, z): 縱 (rods along z) or 橫 (rods along x) */
function digitRods(d: number, x: number, z: number, upright: boolean): { p: Vec3; sx: number; sz: number }[] {
  const out: { p: Vec3; sx: number; sz: number }[] = []
  if (d === 0) return out
  const five = d >= 6
  const ones = five ? d - 5 : d
  const y = MAT_Y + ROD.thick / 2
  const along = (k: number, n: number) => (k - (n - 1) / 2) * ROD.gap
  if (upright) {
    // 縱: ones as upright rods side by side; a five is one rod across the top
    const z0 = five ? z + 0.08 : z
    const len = five ? ROD.len - 0.12 : ROD.len
    for (let k = 0; k < ones; k++) out.push({ p: [x + along(k, ones), y, z0], sx: ROD.thick, sz: len })
    if (five) out.push({ p: [x, y, z - ROD.len / 2 + 0.02], sx: ROD.len * 0.9, sz: ROD.thick })
  } else {
    // 橫: ones as rods lying across, stacked; a five is one upright rod above them
    const z0 = five ? z + 0.1 : z
    for (let k = 0; k < ones; k++) out.push({ p: [x, y, z0 + along(k, ones)], sx: ROD.len, sz: ROD.thick })
    if (five) out.push({ p: [x, y, z0 - (ones * ROD.gap) / 2 - 0.2], sx: ROD.thick, sz: 0.32 })
  }
  return out
}

/** The digits laid for a sum: its decimal digits, units upright (縱), tens across (橫), alternating */
export function laidNumber(n: number): number[] {
  const shown = String(n).length > MAX_DIGITS ? n % 10 ** MAX_DIGITS : n
  return String(shown).split('').map(Number)
}

function hexBars(bits: number, x: number, group: 'ben' | 'hu' | 'bian', mark: number, markKind: PieceKind): Omit<Piece, 'at'>[] {
  const out: Omit<Piece, 'at'>[] = []
  const y = MAT_Y + BAR.height / 2
  for (let i = 0; i < 6; i++) {
    const z = HEX_BOTTOM_Z - i * BAR.step
    const kind: PieceKind = i + 1 === mark ? markKind : 'bar'
    if ((bits >> i) & 1) out.push({ kind, group, p: [x, y, z], sx: BAR.len, sz: BAR.depth })
    else {
      const off = (BAR.len - BAR.half) / 2
      out.push({ kind, group, p: [x - off, y, z], sx: BAR.half, sz: BAR.depth }, { kind, group, p: [x + off, y, z], sx: BAR.half, sz: BAR.depth })
    }
  }
  return out
}

export function planRods(input: RodInput): RodPlan {
  const pieces: Piece[] = []
  let at = 0
  input.sums.forEach((sum, s) => {
    const digits = laidNumber(sum)
    digits.forEach((d, k) => {
      const place = digits.length - 1 - k // 0 = units
      const x = COLUMNS[s] + (k - (digits.length - 1) / 2) * ROD.cell
      for (const r of digitRods(d, x, SUM_Z, place % 2 === 0)) {
        pieces.push({ kind: 'rod', group: `sum${s}` as Piece['group'], ...r, at })
        at += ROD_EVERY
      }
    })
    at += 0.18
  })
  const hexes: [number, 'ben' | 'hu' | 'bian', number, PieceKind][] = [
    [input.ben, 'ben', input.moving, 'moving'],
    [input.hu, 'hu', 0, 'bar'],
    [input.bian, 'bian', input.moving, 'changed'],
  ]
  hexes.forEach(([bits, group, mark, kind], h) => {
    let line = -1
    for (const piece of hexBars(bits, COLUMNS[h], group, mark, kind)) {
      const thisLine = Math.round((HEX_BOTTOM_Z - piece.p[2]) / BAR.step)
      if (thisLine !== line) {
        if (line >= 0) at += BAR_EVERY
        line = thisLine
      }
      pieces.push({ ...piece, at })
    }
    at += 0.3
  })
  const last = pieces.reduce((m, p) => Math.max(m, p.at), 0)
  return { pieces, duration: last + DROP }
}

/** Where a piece is at time t: hidden before it drops, falling with an ease, then still */
export function piecePose(piece: Piece, t: number): { visible: boolean; p: Vec3 } {
  const u = (t - piece.at) / DROP
  if (u < 0) return { visible: false, p: piece.p }
  if (u >= 1) return { visible: true, p: piece.p }
  const k = 1 - (1 - u) ** 3
  return { visible: true, p: [piece.p[0], piece.p[1] + (1 - k) * 1.1, piece.p[2]] }
}

/** Lines (0 = 初爻) read back from the laid bars of one hexagram: for the tests */
export function readBars(plan: RodPlan, group: 'ben' | 'hu' | 'bian'): number {
  let bits = 0
  for (let i = 0; i < 6; i++) {
    const z = HEX_BOTTOM_Z - i * BAR.step
    const n = plan.pieces.filter((p) => p.group === group && Math.abs(p.p[2] - z) < 1e-6).length
    if (n === 1) bits |= 1 << i
  }
  return bits
}
