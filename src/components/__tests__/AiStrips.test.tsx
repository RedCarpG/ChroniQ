// @vitest-environment happy-dom
import './dom'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { buildBazi } from '../../lib/bazi'
import { baziSteps } from '../../lib/baziSteps'
import { pickDays } from '../../lib/pickDays'
import { MonthStrip, PickCalendar, monthOf } from '../AiStrips'

// 样例 A（虚构）
const A = buildBazi({ year: 1992, month: 3, day: 8, hour: 14, minute: 20, gender: 0 })

describe('流月色条', () => {
  const s = baziSteps(A, { kind: 'year', year: 2026 }, '事业', undefined, new Date(2026, 11, 6))
  it('puts the twelve in order, the past grey and this month outlined', () => {
    render(<MonthStrip year={2026} months={s.months!} />)
    const cells = [...document.querySelectorAll<HTMLButtonElement>('.ai-month')]
    expect(cells.map((c) => c.querySelector('.mo')!.textContent)).toEqual(['2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月', '1月'])
    // 12月6日 is in 己亥月 (from 11月7日): nine over (寅 to 戌), 亥 now, 子 and 丑 ahead
    expect(cells.filter((c) => c.classList.contains('past'))).toHaveLength(9)
    expect(cells.findIndex((c) => c.classList.contains('current'))).toBe(9)
    // a month not past wears its 方向's tone
    expect(cells[10].className).toMatch(/\bt-(p2|p1|z0|n1|n2)\b/)
  })
  it('shows a month’s reasons when tapped, and reads it on its own from there', () => {
    const onMonth = vi.fn()
    render(<MonthStrip year={2026} months={s.months!} onMonth={onMonth} />)
    const dec = document.querySelectorAll<HTMLButtonElement>('.ai-month')[10]
    fireEvent.click(dec)
    const m = s.months!.find((x) => x.period === '2026/m11')!
    expect(document.querySelector('.ai-strip-detail p')?.textContent).toBe(m.because)
    fireEvent.click(screen.getByText('换成 2026 年 12 月看'))
    expect(onMonth).toHaveBeenCalledWith({ year: 2026, month: 12 })
    // the twelfth 流月 is in January of the next year
    expect(monthOf(2026, s.months!.find((x) => x.period === '2026/m12')!)).toEqual({ year: 2027, month: 1 })
  })
})

describe('择日日历', () => {
  const r = pickDays({ from: { year: 2026, month: 12, day: 3 }, to: { year: 2026, month: 12, day: 13 }, matter: '签约' }, { today: { year: 2026, month: 12, day: 6 }, aspect: '事业' })
  it('lays the days out by week, the days over greyed, the picks marked', () => {
    render(<PickCalendar pick={r} />)
    // 12月3日 is a Thursday: three blanks first
    const grid = document.querySelector('.ai-cal-grid')!
    expect([...grid.children].slice(7, 10).every((c) => c.textContent === '')).toBe(true)
    expect(document.querySelectorAll('.ai-day.past')).toHaveLength(3)
    expect(document.querySelectorAll('.ai-day.best')).toHaveLength(r.best.length)
    expect(document.querySelectorAll('.ai-day.avoid')).toHaveLength(r.avoid.length)
    expect(r.best.length).toBeGreaterThan(0)
  })
  it('shows a day’s reasons when tapped', () => {
    render(<PickCalendar pick={r} />)
    fireEvent.click(document.querySelector('.ai-day.best')!)
    const first = [...r.best].sort((a, b) => a.date.day - b.date.day)[0]
    expect([...document.querySelectorAll('.ai-strip-detail li')].map((li) => li.textContent)).toEqual(first.reasons)
    expect(document.querySelector('.ai-strip-detail .verdict-badge')?.textContent).toBe('较好')
    // no calendar to open from here
    expect(document.querySelector('.ai-strip-detail .ai-chart-link')).toBeNull()
  })
  it('opens a day in the calendar when asked (今日), never by itself', () => {
    const openDay = vi.fn()
    render(<PickCalendar pick={r} openDay={openDay} />)
    expect(openDay).not.toHaveBeenCalled()
    fireEvent.click(document.querySelector('.ai-day.best')!)
    const first = [...r.best].sort((a, b) => a.date.day - b.date.day)[0]
    fireEvent.click(screen.getByText('在日历里看这天 →'))
    expect(openDay).toHaveBeenCalledWith(first.date)
  })
})
