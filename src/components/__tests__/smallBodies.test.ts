import { describe, expect, it } from 'vitest'
import { Group, SMALL_BODY_COUNT, SMALL_BODY_GROUP, smallBodiesAt } from '../smallBodies'

const DAY = 86400000
const t0 = Date.UTC(2026, 11, 10)
const lonOf = (p: Float32Array, b: number) => (Math.atan2(p[b * 3 + 1], p[b * 3]) * 180) / Math.PI
const distOf = (p: Float32Array, b: number) => Math.hypot(p[b * 3], p[b * 3 + 1], p[b * 3 + 2])
const turn = (d: number) => ((d % 360) + 540) % 360 - 180
const members = (g: Group) => [...Array(SMALL_BODY_COUNT).keys()].filter((b) => SMALL_BODY_GROUP[b] === g)

describe('the small bodies of the 太阳系 page', () => {
  it('keeps the asteroid belt between Mars and Jupiter and the Kuiper belt past Neptune', () => {
    const p = smallBodiesAt(t0, 0)
    for (const b of members(Group.Belt)) expect(distOf(p, b)).toBeGreaterThan(1.4)
    for (const b of members(Group.Belt)) expect(distOf(p, b)).toBeLessThan(4.3)
    for (const b of members(Group.Kuiper)) expect(distOf(p, b)).toBeGreaterThan(17)
  })

  it("gathers the Trojans 60° ahead of and behind Jupiter, following it round", () => {
    for (const jupiter of [10, 200]) {
      const p = smallBodiesAt(t0, jupiter)
      const trojans = members(Group.Trojan)
      const near = trojans.filter((b) => {
        const off = Math.abs(turn(lonOf(p, b) - jupiter))
        return off > 20 && off < 100
      })
      expect(near.length / trojans.length).toBeGreaterThan(0.95)
      // As many ahead as behind
      const ahead = trojans.filter((b) => turn(lonOf(p, b) - jupiter) > 0).length
      expect(Math.abs(ahead - trojans.length / 2)).toBeLessThan(trojans.length * 0.1)
    }
  })

  it('turns the inner belt faster than the outer (Kepler’s third law)', () => {
    const [a, b] = [smallBodiesAt(t0, 0), smallBodiesAt(t0 + 100 * DAY, 0)]
    const moved = (inner: boolean) => {
      const list = members(Group.Belt).filter((n) => (inner ? distOf(a, n) < 2.3 : distOf(a, n) > 3))
      return list.reduce((sum, n) => sum + turn(lonOf(b, n) - lonOf(a, n)), 0) / list.length
    }
    // About 100 / (365.25 · a^1.5) of a turn: some 26° at 2.2 AU, 18° at 3.1
    expect(moved(true)).toBeGreaterThan(22)
    expect(moved(false)).toBeLessThan(21)
    expect(moved(false)).toBeGreaterThan(14)
  })
})
