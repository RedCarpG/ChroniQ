// @vitest-environment jsdom
import { Scene } from 'three'
import { describe, expect, it, vi } from 'vitest'
import { huBits } from '../../../../lib/oracle/meihua'
import { planRods } from '../../../../lib/oracle/rodPlan'
import { coinProps } from '../coinProps'
import type { StageContext } from '../props'
import { palmProps } from '../palmProps'
import { rodProps } from '../rodProps'
import { shiPanProps } from '../shiPanProps'

function stage(still: boolean): StageContext & { clock: { t: number } } {
  const clock = { t: 0 }
  return { scene: new Scene(), reducedMotion: still, still: () => still, now: () => clock.t, requestFrame: vi.fn(), fontReady: new Promise(() => {}), clock }
}

const input = { sums: [34, 43, 43] as [number, number, number], ben: 0b011101, hu: huBits(0b011101), bian: 0b011100, moving: 1 }

describe('props on the stage (O-13)', () => {
  it('rods: laid at once when still, taken off and freed on unmount', async () => {
    const ctx = stage(true)
    const rods = rodProps()
    rods.mount(ctx)
    await rods.lay(input)
    const n = planRods(input).pieces.length
    expect(ctx.scene.children).toHaveLength(n)
    expect(ctx.scene.children.every((m) => m.visible)).toBe(true)
    rods.unmount()
    expect(ctx.scene.children).toHaveLength(0)
  })

  it('rods: played over the frame clock, cut() finishes at once', async () => {
    const ctx = stage(false)
    const rods = rodProps()
    rods.mount(ctx)
    const done = rods.lay(input)
    expect(rods.tick(0)).toBe(true)
    expect(ctx.scene.children.some((m) => !m.visible)).toBe(true)
    ctx.clock.t = 100
    rods.tick(100)
    await done
    expect(ctx.scene.children.every((m) => m.visible)).toBe(true)
    expect(rods.tick(101)).toBe(false)
    const again = rods.lay(input)
    rods.cut()
    await again
    rods.reset()
    expect(ctx.scene.children).toHaveLength(0)
    rods.unmount()
  })

  it('coins: three on the felt, gone after unmount; a toss waited on ends when cut', async () => {
    const ctx = stage(false)
    const coins = coinProps()
    coins.mount(ctx)
    expect(ctx.scene.children).toHaveLength(3)
    const toss = coins.toss([true, false, true], 7)
    coins.cut()
    await toss
    coins.unmount()
    expect(ctx.scene.children).toHaveLength(0)
  })

  it('palm: the counter hops to the palace reached, which lights; freed on unmount', async () => {
    const ctx = stage(false)
    const palm = palmProps(['大安', '留连', '速喜', '赤口', '小吉', '空亡'])
    palm.mount(ctx)
    const n = ctx.scene.children.length
    expect(n).toBe(1)
    const done = palm.count([3, 5, 7])
    expect(palm.tick(0)).toBe(true)
    ctx.clock.t = 100
    palm.tick(100)
    await done
    palm.settle([1, 1, 1])
    palm.reset()
    palm.unmount()
    expect(ctx.scene.children).toHaveLength(0)
  })

  it('式盤: the 天盤 turns and rests at the 月將 on the hour; freed on unmount', async () => {
    const ctx = stage(false)
    const pan = shiPanProps(['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'])
    pan.mount(ctx)
    expect(ctx.scene.children).toHaveLength(1)
    const done = pan.turn(3)
    expect(pan.tick(0)).toBe(true)
    ctx.clock.t = 100
    pan.tick(100)
    await done
    const turner = ctx.scene.children[0].children[1]
    expect(((turner.rotation.y - Math.PI * 2 - (3 * Math.PI) / 6) % (Math.PI * 2)) === 0 || Math.abs(Math.sin(turner.rotation.y) - Math.sin(Math.PI / 2)) < 1e-9).toBe(true)
    pan.settle(0)
    expect(turner.rotation.y).toBe(0)
    pan.unmount()
    expect(ctx.scene.children).toHaveLength(0)
  })
})
