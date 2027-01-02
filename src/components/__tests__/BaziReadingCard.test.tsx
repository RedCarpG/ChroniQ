// @vitest-environment happy-dom
import './dom'
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { BaziReadingCard } from '../BaziReadingCard'
import { buildBazi } from '../../lib/bazi'
import { TEN_STAR_CAUTION, TEN_STAR_NOTE, baziReading } from '../../lib/baziReading'
import { baziSteps, decadeVerdict } from '../../lib/baziSteps'
import { DEFAULT_SCHOOLS } from '../../lib/schools'

const NOW = new Date(2026, 11, 22)
const charts = Array.from({ length: 24 }, (_, i) =>
  buildBazi({ year: 1970 + i, month: (i % 12) + 1, day: 5 + i, hour: (i * 5) % 24, minute: 0, gender: i % 2 ? 1 : 0 }, DEFAULT_SCHOOLS),
)

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('the 大运 line of the 白话解读', () => {
  it('has words of caution for every 十神, on the same matter as the plain ones', () => {
    expect(Object.keys(TEN_STAR_CAUTION)).toEqual(Object.keys(TEN_STAR_NOTE))
    for (const k of Object.keys(TEN_STAR_NOTE)) {
      expect(TEN_STAR_CAUTION[k].split('：')[0]).toBe(TEN_STAR_NOTE[k].split('：')[0])
      expect(TEN_STAR_CAUTION[k]).not.toContain('适合')
    }
  })

  it('goes by the 方向 the step reading gives the same decade', () => {
    for (const chart of charts) {
      const layer = baziSteps(chart, { kind: 'year', year: 2026 }, '整体', DEFAULT_SCHOOLS, NOW).layers.find((l) => l.kind === '大运')!
      expect(decadeVerdict(chart, layer.ganzhi!, DEFAULT_SCHOOLS)).toBe(layer.verdict)
    }
  })

  it('cautions in a decade against the chart, and keeps the plain words otherwise', () => {
    vi.useFakeTimers({ now: NOW, toFake: ['Date'] })
    const seen = new Set<boolean>()
    for (const chart of charts) {
      const d = baziReading(chart, 2026).decade!
      const against = decadeVerdict(chart, d.ganzhi, DEFAULT_SCHOOLS).endsWith('阻力')
      seen.add(against)
      const { container, unmount } = render(<BaziReadingCard chart={chart} schools={DEFAULT_SCHOOLS} />)
      expect(container.textContent).toContain((against ? TEN_STAR_CAUTION : TEN_STAR_NOTE)[d.tenStar!])
      unmount()
    }
    expect(seen.size).toBe(2)
  })
})
