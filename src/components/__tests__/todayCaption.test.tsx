// @vitest-environment happy-dom
import './dom'
import { fireEvent, render } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { buildDayDetail } from '../../lib/calendar'
import { moonOf } from '../../lib/moon'
import { SolarDay } from 'tyme4ts'
import { loadEnglish, translate } from '../../i18n'
import type { Tonight, TonightBody } from '../../lib/tonight'
import { tonightLine } from '../todayCaption'
import { TodayScene } from '../TodayScene'

const H = 3600_000
const dusk = Date.UTC(2026, 11, 10, 9)
const dawn = dusk + 14 * H
const body = (key: string, from: number, to: number): TonightBody => ({ key: key as TonightBody['key'], from, to, best: from, altitude: 30, azimuth: 120, mag: 0 })
const night = (planets: TonightBody[], moon: TonightBody | null = null): Tonight => ({ sunset: dusk, sunrise: dawn, moon, moonLit: 0.5, planets })
const hours = (ms: number) => `${(ms - dusk) / H}h`

describe('今日 subtitles', () => {
  it('says each body up tonight from when, till when, or all night, the first three', () => {
    const zh = (text: string, vars?: Record<string, string | number>) => translate('zh', text, vars)
    const line = tonightLine(
      night([body('jupiter', dusk, dawn), body('venus', dusk + 10 * H, dawn), body('mars', dusk, dusk + 4 * H), body('saturn', dusk, dusk + 2 * H)], body('moon', dusk + 5 * H, dawn)),
      hours,
      zh,
      false,
    )
    expect(line).toBe('今夜　月亮 5h 起，木星整夜，金星 10h 起')
    expect(tonightLine(night([body('mars', dusk, dusk + 4 * H)]), hours, zh, false)).toBe('今夜　火星 4h 前')
    expect(tonightLine(night([]), hours, zh, false)).toBe('今晚这里看不到月亮和行星。')
  })

  it('reads in English', async () => {
    await loadEnglish()
    const en = (text: string, vars?: Record<string, string | number>) => translate('en', text, vars)
    expect(tonightLine(night([body('jupiter', dusk, dawn), body('venus', dusk + 10 * H, dawn)]), hours, en, true)).toBe('Tonight: Jupiter all night, Venus from 10h')
  })

  it('sets them at the foot of the scene, with a way down to the sections under it', () => {
    const today = SolarDay.fromYmd(2026, 12, 10)
    const onMore = vi.fn()
    const { container } = render(
      <TodayScene
        date={{ year: 2026, month: 12, day: 10 }}
        detail={buildDayDetail(today)}
        moon={moonOf(today)}
        onViewMoon={() => {}}
        caption={{ lines: ['今夜　木星整夜', '5 天后　双子座流星雨'], more: '往下 · 今晚的天空', onMore }}
      />,
    )
    expect([...container.querySelectorAll('.td-caption p')].map((p) => p.textContent)).toEqual(['今夜　木星整夜', '5 天后　双子座流星雨'])
    fireEvent.click(container.querySelector('.td-more')!)
    expect(onMore).toHaveBeenCalledOnce()
  })
})
