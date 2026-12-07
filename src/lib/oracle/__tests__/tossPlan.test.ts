import { describe, expect, it } from 'vitest'
import { clearOfEachOther, coinPose, faceUp, flipPose, planFlip, planSettle, planToss, restsAfter, startRest, CLEARANCE, REST_Y, type Rest } from '../tossPlan'

const ALL: [boolean, boolean, boolean][] = [0, 1, 2, 3, 4, 5, 6, 7].map((n) => [!!(n & 1), !!(n & 2), !!(n & 4)])
const SEEDS = 300

describe('tossPlan', () => {
  it('lands every coin on the face it was given, apart, in time, for all 8 casts × many seeds', () => {
    let fallbacks = 0
    for (const backs of ALL) {
      for (let seed = 1; seed <= SEEDS; seed++) {
        const plan = planToss(backs, seed * 7919 + 13)
        for (let i = 0; i < 3; i++) {
          const end = coinPose(plan, i, plan.duration + 0.01)
          // 字 is the +y face: up for 字, down for 背
          expect(faceUp(end.q)).toBeCloseTo(backs[i] ? -1 : 1, 6)
          expect(end.p[1]).toBeCloseTo(REST_Y, 9)
          expect(end.flying).toBe(false)
        }
        expect(clearOfEachOther(plan)).toBe(true)
        expect(plan.duration).toBeGreaterThan(1.8)
        expect(plan.duration).toBeLessThan(3.2)
        expect(plan.doneAt).toBeLessThan(plan.duration)
        expect(plan.doneAt).toBeGreaterThan(1.5)
        if (plan.coins[0].t0 === plan.coins[1].t0 && plan.coins[1].t0 === plan.coins[2].t0) fallbacks++
      }
    }
    // the lively paths are the rule; rising together in place is the rare way out
    expect(fallbacks).toBeLessThan(ALL.length * SEEDS * 0.05)
  })

  it('keeps the coins apart toss after toss, from wherever they lay', () => {
    for (let seed = 1; seed <= 60; seed++) {
      let from: [Rest, Rest, Rest] = startRest()
      for (let line = 0; line < 6; line++) {
        const backs = ALL[(seed + line * 3) % 8]
        const plan = planToss(backs, seed * 100 + line, from)
        expect(clearOfEachOther(plan)).toBe(true)
        // each coin starts where it lay
        for (let i = 0; i < 3; i++) expect(coinPose(plan, i, 0).p).toEqual(from[i].p)
        from = restsAfter(plan)
      }
    }
  })

  it('falls back to rising in place when the coins lie awkwardly, still apart and on the right face', () => {
    // three coins in a tight diagonal right where the hands would be
    const q: Rest['q'] = [0, 0, 0, 1]
    const from: [Rest, Rest, Rest] = [
      { p: [-0.2, REST_Y, -2.4], q },
      { p: [0, REST_Y, -0.2], q },
      { p: [0.2, REST_Y, 2.0], q },
    ]
    for (let seed = 1; seed <= 40; seed++) {
      const plan = planToss([true, false, true], seed, from)
      expect(clearOfEachOther(plan)).toBe(true)
      expect(faceUp(coinPose(plan, 0, plan.duration).q)).toBeCloseTo(-1, 6)
      expect(faceUp(coinPose(plan, 1, plan.duration).q)).toBeCloseTo(1, 6)
    }
  })

  it('gives the same toss for the same seed', () => {
    const a = planToss([true, false, false], 42)
    const b = planToss([true, false, false], 42)
    expect(b).toEqual(a)
    expect(planToss([true, false, false], 43)).not.toEqual(a)
    for (const t of [0.3, 0.9, 1.4, 2.2]) expect(coinPose(b, 1, t)).toEqual(coinPose(a, 1, t))
  })

  it('moves without jumps: each coin’s path is continuous', () => {
    const plan = planToss([false, true, true], 9)
    for (let i = 0; i < 3; i++) {
      let prev = coinPose(plan, i, 0).p
      for (let t = 1 / 240; t <= plan.duration + 0.05; t += 1 / 240) {
        const p = coinPose(plan, i, t).p
        // ≤ ~16 units a second at the fastest
        expect(Math.hypot(p[0] - prev[0], p[1] - prev[1], p[2] - prev[2])).toBeLessThan(0.07)
        prev = p
      }
    }
  })

  it('lays coins straight down apart and on their faces without a toss', () => {
    for (const backs of ALL) {
      for (let seed = 1; seed <= 50; seed++) {
        const rests = planSettle(backs, seed)
        rests.forEach((r, i) => expect(faceUp(r.q)).toBeCloseTo(backs[i] ? -1 : 1, 6))
        for (let i = 0; i < 3; i++)
          for (let j = i + 1; j < 3; j++) expect(Math.hypot(rests[i].p[0] - rests[j].p[0], rests[i].p[2] - rests[j].p[2])).toBeGreaterThan(CLEARANCE)
      }
    }
  })

  it('turns coins over where they lie to the faces given (手里掷), rims clear of the felt, flat at the end', () => {
    for (const from of [startRest(), planSettle([true, false, true], 5)])
      for (const backs of ALL)
        for (let seed = 1; seed <= 20; seed++) {
          const plan = planFlip(from, backs, seed)
          plan.to.forEach((r, i) => {
            expect(faceUp(r.q)).toBeCloseTo(backs[i] ? -1 : 1, 6)
            expect(r.p).toEqual(from[i].p)
          })
          // the ones already right stay put
          from.forEach((r, i) => (faceUp(r.q) > 0) === !backs[i] && expect(plan.axes[i]).toBeNull())
          for (let i = 0; i < 3; i++) {
            expect(flipPose(plan, i, 0)).toEqual(from[i])
            const end = flipPose(plan, i, plan.duration + 0.01)
            expect(faceUp(end.q)).toBeCloseTo(backs[i] ? -1 : 1, 6)
            for (let t = 0; t <= plan.duration; t += 1 / 120) {
              const pose = flipPose(plan, i, t)
              // the rim's lowest point: the centre's height less the radius times how far the disk stands up
              const tilt = Math.sqrt(Math.max(0, 1 - faceUp(pose.q) ** 2))
              expect(pose.p[1] - tilt * 1 + 1e-9).toBeGreaterThanOrEqual(REST_Y - 0.06)
            }
          }
          expect(plan.duration).toBeLessThan(1)
        }
  })
})
