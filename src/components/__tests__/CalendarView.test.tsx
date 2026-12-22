// @vitest-environment happy-dom
import './dom'
import { fireEvent, render } from '@testing-library/react'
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

describe('周 view', () => {
  it('says how many 宜忌 items the preview leaves out', () => {
    // 2027-01-09: 忌 has nine items and 入宅 is the eighth, past the four shown
    const { container, getByText } = render(<CalendarView {...props} startDay={{ year: 2027, month: 1, day: 9 }} />)
    fireEvent.click(getByText('周'))
    const [yi, ji] = container.querySelectorAll('.week-day.selected .wd-list')
    expect(ji.textContent).not.toContain('入宅')
    expect(yi.textContent).toMatch(/ \+5$/)
    expect(ji.textContent).toMatch(/ \+5$/)
  })

  it('adds nothing to a list shown whole', () => {
    // 2027-01-07: 宜 has three items, 忌 one
    const { container, getByText } = render(<CalendarView {...props} startDay={{ year: 2027, month: 1, day: 7 }} />)
    fireEvent.click(getByText('周'))
    for (const list of container.querySelectorAll('.week-day.selected .wd-list')) expect(list.textContent).not.toContain('+')
  })
})
