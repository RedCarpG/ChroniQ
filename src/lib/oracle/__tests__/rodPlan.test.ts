import { describe, expect, it } from 'vitest'
import { huBits } from '../meihua'
import { BAR, laidNumber, MAX_DIGITS, piecePose, planRods, readBars, type Piece } from '../rodPlan'

const overlap = (a: Piece, b: Piece) =>
  Math.abs(a.p[0] - b.p[0]) < (a.sx + b.sx) / 2 - 1e-9 && Math.abs(a.p[2] - b.p[2]) < (a.sz + b.sz) / 2 - 1e-9

describe('rodPlan', () => {
  it('lays every hexagram × moving line readably, nothing overlapping, the felt not left', () => {
    for (let ben = 0; ben < 64; ben++) {
      for (let moving = 1; moving <= 6; moving++) {
        const bian = ben ^ (1 << (moving - 1))
        const plan = planRods({ sums: [ben + 3, ben + 17, 66], ben, hu: huBits(ben), bian, moving })
        expect(readBars(plan, 'ben')).toBe(ben)
        expect(readBars(plan, 'hu')).toBe(huBits(ben))
        expect(readBars(plan, 'bian')).toBe(bian)
        const ps = plan.pieces
        for (let i = 0; i < ps.length; i++) {
          expect(Math.abs(ps[i].p[0]) + ps[i].sx / 2).toBeLessThan(5.1)
          expect(ps[i].p[2] - ps[i].sz / 2).toBeGreaterThan(-3.8)
          expect(ps[i].p[2] + ps[i].sz / 2).toBeLessThan(4.2)
          for (let j = i + 1; j < ps.length; j++) expect(overlap(ps[i], ps[j]), `${i} ${j}`).toBe(false)
        }
        // the moving line is marked in the 本卦 and the changed one in the 變卦
        const z = 2.5 - (moving - 1) * BAR.step
        expect(ps.filter((p) => p.group === 'ben' && Math.abs(p.p[2] - z) < 1e-6).every((p) => p.kind === 'moving')).toBe(true)
        expect(ps.filter((p) => p.group === 'bian' && Math.abs(p.p[2] - z) < 1e-6).every((p) => p.kind === 'changed')).toBe(true)
        expect(ps.filter((p) => p.kind === 'moving' || p.kind === 'changed').length).toBeLessThanOrEqual(4)
      }
    }
  })

  it('counting rods: 縱橫 by place, a five as one rod, 0 left empty', () => {
    const rods = (n: number) => planRods({ sums: [n, 1, 1], ben: 0, hu: 0, bian: 1, moving: 1 }).pieces.filter((p) => p.group === 'sum0')
    expect(rods(3)).toHaveLength(3)
    expect(rods(7)).toHaveLength(3) // a five and two ones
    expect(rods(10)).toHaveLength(1) // one across in the tens, nothing in the units
    expect(rods(43)).toHaveLength(7)
    expect(rods(3).every((p) => p.sz > p.sx)).toBe(true) // units upright
    expect(rods(20).every((p) => p.sx > p.sz)).toBe(true) // tens across
  })

  it('a sum too long to lay is laid as its last digits', () => {
    expect(laidNumber(43)).toEqual([4, 3])
    expect(laidNumber(123456)).toHaveLength(MAX_DIGITS)
  })

  it('timing: groups in order, every piece down by the end, hidden before it drops', () => {
    const plan = planRods({ sums: [34, 43, 43], ben: 0b011101, hu: huBits(0b011101), bian: 0b011100, moving: 1 })
    const order = ['sum0', 'sum1', 'sum2', 'ben', 'hu', 'bian']
    for (let i = 1; i < plan.pieces.length; i++) {
      expect(plan.pieces[i].at).toBeGreaterThanOrEqual(plan.pieces[i - 1].at)
      expect(order.indexOf(plan.pieces[i].group)).toBeGreaterThanOrEqual(order.indexOf(plan.pieces[i - 1].group))
    }
    expect(plan.duration).toBeGreaterThan(2)
    expect(plan.duration).toBeLessThan(6)
    for (const p of plan.pieces) {
      expect(piecePose(p, p.at - 0.01).visible).toBe(false)
      expect(piecePose(p, plan.duration).p).toEqual(p.p)
      expect(piecePose(p, p.at + 0.05).p[1]).toBeGreaterThan(p.p[1])
    }
  })
})
