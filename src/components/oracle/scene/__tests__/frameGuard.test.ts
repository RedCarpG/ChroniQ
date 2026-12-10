import { describe, expect, it } from 'vitest'
import { frameGuard } from '../frameGuard'

// Feed `seconds` of frames `dt` apart; the frame at which the guard trips, or -1
const run = (guard: (dt: number) => boolean, dt: number, seconds: number) => {
  for (let i = 0; i * dt < seconds; i++) if (guard(dt)) return i
  return -1
}

describe('问事: the slow-frame guard', () => {
  it('lets a smooth table go on', () => {
    expect(run(frameGuard(), 1 / 60, 30)).toBe(-1)
    // 30 fps (a battery saver) is not slow
    expect(run(frameGuard(), 1 / 30, 30)).toBe(-1)
  })

  it('trips after two seconds of frames slower than 40 ms, past the first two seconds', () => {
    const i = run(frameGuard(), 0.05, 10)
    // about two seconds of warm-up (40 frames), then two seconds (40 frames)
    expect(i).toBeGreaterThanOrEqual(77)
    expect(i).toBeLessThanOrEqual(80)
  })

  it('does not count the slow frames while the scene starts', () => {
    const guard = frameGuard()
    // shaders compiling: a few very slow frames in the first second
    expect(guard(0.4)).toBe(false)
    expect(guard(0.4)).toBe(false)
    expect(run(guard, 1 / 60, 30)).toBe(-1)
  })

  it('looks at the usual frame, not a few long ones', () => {
    const guard = frameGuard()
    run(guard, 1 / 60, 1.2)
    // the page loading beside the scene: five frames of 0.3 s, which alone put the average past 40 ms
    for (let i = 0; i < 5; i++) expect(guard(0.3)).toBe(false)
    expect(run(guard, 1 / 60, 30)).toBe(-1)
  })

  it('waits for enough frames: a stall while the page loads is one frame', () => {
    const guard = frameGuard()
    run(guard, 1 / 60, 1.2)
    // seen in Chromium: the page busy for 1.7 s, then a slow frame, then smooth again
    expect(guard(1.7)).toBe(false)
    expect(guard(0.43)).toBe(false)
    expect(run(guard, 1 / 60, 30)).toBe(-1)
  })

  it('still trips on a machine drawing a few frames a second', () => {
    expect(run(frameGuard(), 0.25, 30)).toBeGreaterThan(0)
  })

  it('trips when most frames are slow, though some are quick', () => {
    const guard = frameGuard()
    let at = -1
    for (let i = 0; i < 400 && at < 0; i++) if (guard(i % 3 === 0 ? 1 / 60 : 0.06)) at = i
    expect(at).toBeGreaterThan(0)
  })

  it('trips once, and ignores what it cannot use', () => {
    const guard = frameGuard()
    expect(run(guard, 0.05, 10)).toBeGreaterThan(0)
    expect(run(guard, 0.05, 10)).toBe(-1)
    const other = frameGuard()
    expect(other(Number.NaN)).toBe(false)
    expect(other(-1)).toBe(false)
  })
})
