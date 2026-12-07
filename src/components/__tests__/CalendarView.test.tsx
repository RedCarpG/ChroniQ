// @vitest-environment happy-dom
import './dom'
import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { DEFAULT_PLACE } from '../../lib/place'
import { CalendarView } from '../CalendarView'

const props = { onPickBazi: () => {}, onShow: () => {}, onWeekStart: () => {}, skyPlace: DEFAULT_PLACE, onViewSky: () => {}, onViewMoon: () => {} }

describe('CalendarView opened at a day (今日 择日 → 日历)', () => {
  it('picks that day, in its month', () => {
    const { container } = render(<CalendarView {...props} startDay={{ year: 2027, month: 3, day: 15 }} />)
    expect(container.querySelector('.day.selected')?.textContent).toContain('15初八')
    expect(container.querySelector('.big')?.textContent).toBe('15')
    expect(container.textContent).toContain('2027')
  })

  it('picks today without one', () => {
    const { container } = render(<CalendarView {...props} />)
    expect(container.querySelector('.big')?.textContent).toBe(String(new Date().getDate()))
  })
})
