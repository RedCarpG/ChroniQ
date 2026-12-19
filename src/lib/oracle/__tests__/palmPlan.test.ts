import { describe, expect, it } from 'vitest'
import { DEFAULT_MEIHUA_SCHOOLS } from '../meihuaSchools'
import { BOARD, CELL, CELLS, cellPos, hopsFor, planPalm, tokenPose } from '../palmPlan'
import { castXiaoliuren } from '../xiaoliuren'

describe('palmPlan', () => {
  it('lands where the reckoning does, for every month, day and hour, and for long numbers', () => {
    const at = { year: 2025, month: 6, day: 1, hour: 12, minute: 0 }
    for (const counts of [...Array(12 * 30)].map((_, k) => [1 + (k % 12), 1 + (k % 30), 1 + ((k * 7) % 12)] as [number, number, number]).concat([[123456, 789, 1000000]])) {
      const plan = planPalm(counts)
      const cast = castXiaoliuren({ method: 'numbers', at, numbers: counts }, DEFAULT_MEIHUA_SCHOOLS)
      expect(plan.stages.map((s) => s.cell)).toEqual(cast.landings)
      expect(tokenPose(plan, plan.duration)).toEqual(cellPos(cast.landings[2]))
      expect(plan.duration).toBeLessThan(6)
    }
    expect(hopsFor(1)).toBe(0)
    expect(hopsFor(19)).toBe(18)
    expect(hopsFor(1000) % 6).toBe(999 % 6)
  })

  it('moves one cell at a time, the cells on the board and apart', () => {
    const plan = planPalm([12, 30, 12])
    for (const h of plan.hops) expect(h.to).toBe((h.from + 1) % 6)
    for (let t = 0; t < plan.duration; t += 0.01) {
      const a = tokenPose(plan, t)
      const b = tokenPose(plan, t + 0.01)
      expect(Math.hypot(a[0] - b[0], a[2] - b[2])).toBeLessThan(1)
    }
    for (const [x, z] of CELLS) {
      expect(Math.abs(x) + CELL.w / 2).toBeLessThanOrEqual(BOARD.w / 2)
      expect(Math.abs(z - BOARD.z) + CELL.d / 2).toBeLessThanOrEqual(BOARD.d / 2)
    }
  })
})
