// @vitest-environment happy-dom
import './dom'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { BirthAsk } from '../BirthAsk'

describe('BirthAsk', () => {
  it('waits for a date to be chosen, then hands over the birth', () => {
    const done = vi.fn()
    const view = render(<BirthAsk onDone={done} onNow={() => {}} />)
    const go = screen.getByText('请先选出生日期') as HTMLButtonElement
    expect(go.disabled).toBe(true)
    // the hour or the gender alone does not make the date somebody's
    fireEvent.click(screen.getByText('女'))
    expect(go.disabled).toBe(true)
    fireEvent.change(view.container.querySelector('.year-input')!, { target: { value: '1998' } })
    fireEvent.click(screen.getByText('看我的命盘'))
    expect(done).toHaveBeenCalledWith({ year: 1998, month: 1, day: 1, hour: 12, minute: 0, gender: 0 })
  })
  it('lets someone born on the very date it starts at through, once they have been at it', () => {
    const done = vi.fn()
    const view = render(<BirthAsk onDone={done} onNow={() => {}} />)
    const day = view.container.querySelectorAll<HTMLSelectElement>('.date-parts select')[1]
    fireEvent.focusIn(day)
    fireEvent.focusOut(day)
    fireEvent.click(view.container.querySelector('.birth-ask-go')!)
    expect(done).toHaveBeenCalledWith({ year: 1995, month: 1, day: 1, hour: 12, minute: 0, gender: 1 })
  })
  it('offers the chart of this moment', () => {
    const now = vi.fn()
    render(<BirthAsk onDone={() => {}} onNow={now} />)
    fireEvent.click(screen.getByText('先看看此刻的盘'))
    expect(now).toHaveBeenCalled()
  })
})
