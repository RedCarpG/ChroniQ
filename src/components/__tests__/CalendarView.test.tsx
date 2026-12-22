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

describe('a day tapped while the day panel is off the screen (a phone)', () => {
  /** Puts the day panel's top at a height on the window */
  const panelAt = (container: HTMLElement, top: number) => {
    const panel = container.querySelector<HTMLElement>('aside.detail')!
    panel.getBoundingClientRect = () => ({ top }) as DOMRect
    return panel
  }
  const open = () => render(<CalendarView {...props} startDay={{ year: 2027, month: 1, day: 7 }} />)
  const day = (container: HTMLElement, n: number) => [...container.querySelectorAll<HTMLElement>('.day:not(.out)')][n - 1]

  it('brings up its 宜忌 with how many are left out, and goes to the panel', () => {
    const { container } = open()
    const panel = panelAt(container, window.innerHeight + 200)
    expect(container.querySelector('.day-peek')).toBeNull()
    fireEvent.click(day(container, 9))
    const peek = container.querySelector('.day-peek')!
    expect(peek.querySelector('.day-peek-num')?.textContent).toBe('9')
    const [yi, ji] = peek.querySelectorAll('.day-peek-line')
    expect(yi.textContent).toMatch(/^宜 .+ \+6$/)
    expect(ji.textContent).toMatch(/^忌 .+ \+6$/)
    let went = 0
    panel.scrollIntoView = () => void went++
    fireEvent.click(peek.querySelector('.day-peek-more')!)
    expect(went).toBe(1)
  })

  it('goes away once the panel is on the screen, on ✕, and in another month', () => {
    const { container, getByLabelText } = open()
    panelAt(container, window.innerHeight + 200)
    fireEvent.click(day(container, 9))
    panelAt(container, 100)
    fireEvent.scroll(window)
    expect(container.querySelector('.day-peek')).toBeNull()

    panelAt(container, window.innerHeight + 200)
    fireEvent.click(day(container, 10))
    fireEvent.click(container.querySelector('.day-peek-close')!)
    expect(container.querySelector('.day-peek')).toBeNull()

    fireEvent.click(day(container, 11))
    expect(container.querySelector('.day-peek')).not.toBeNull()
    fireEvent.click(getByLabelText('下个月'))
    expect(container.querySelector('.day-peek')).toBeNull()
  })

  it('stays away where the panel is in view', () => {
    const { container } = open()
    panelAt(container, 80)
    fireEvent.click(day(container, 9))
    expect(container.querySelector('.day-peek')).toBeNull()
  })
})
