// @vitest-environment happy-dom
// A birth whose 时辰 is not known, on the form and the pages
import './dom'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { buildBazi, type BaziInput } from '../../lib/bazi'
import { jieTurn } from '../../lib/birth'
import { everyHour } from '../../lib/hourUnknown'
import { DEFAULT_SCHOOLS } from '../../lib/schools'
import { DEFAULT_ZIWEI_SCHOOLS } from '../../lib/ziweiSchools'
import { BaziHero } from '../BaziHero'
import { BirthForm } from '../BirthForm'
import { ZiweiHours } from '../ZiweiHours'

const birth: BaziInput = { year: 1990, month: 5, day: 17, hour: 12, minute: 0, gender: 1, hourUnknown: true }
const hero = (input: BaziInput) =>
  render(<BaziHero chart={buildBazi(input)} hours={everyHour(input).slice(0, 12).map((i) => buildBazi(i))} turn={jieTurn(input)} schools={DEFAULT_SCHOOLS} onMore={() => {}} place="北京" cast={false} />).container.textContent!

describe('the 时辰 not known', () => {
  it('is a choice on the birth form, and a time picked takes it back', () => {
    const change = vi.fn()
    const { hourUnknown: _, ...known } = birth
    const view = render(<BirthForm input={{ ...known, hour: 9, minute: 40 }} onChange={change} schoolsPanel={null} />)
    fireEvent.click(screen.getByLabelText('不知道时辰'))
    expect(change).toHaveBeenLastCalledWith(expect.objectContaining({ hour: 12, minute: 0, hourUnknown: true }))
    view.rerender(<BirthForm input={birth} onChange={change} schoolsPanel={null} />)
    expect(view.container.querySelector('input[type=time]')).toBeNull()
    fireEvent.click(screen.getByLabelText('不知道时辰'))
    expect(change.mock.lastCall![0].hourUnknown).toBeFalsy()
  })

  it('says of the 八字 only what every 时辰 agrees on', () => {
    expect(hero(birth)).toMatch(/旺衰看时辰/)
    expect(hero(birth)).toMatch(/三柱无/)
    expect(hero({ ...birth, day: 16 })).toMatch(/日主偏旺/)
  })

  it('tells of the 节 a birth may be on the other side of', () => {
    expect(hero({ ...birth, day: 6 })).toMatch(/北京时间 \d\d:\d\d 交立夏，在那之前出生，就是月柱庚辰/)
  })

  it('lists the 紫微 charts the day could give, and charts one as a supposition', () => {
    const tried = vi.fn()
    const view = render(<ZiweiHours input={birth} onChange={() => {}} schools={DEFAULT_ZIWEI_SCHOOLS} onSchoolsChange={() => {}} onTry={tried} />)
    const cards = view.container.querySelectorAll('li button')
    expect(cards).toHaveLength(13)
    fireEvent.click(cards[5])
    expect(tried).toHaveBeenCalledWith(expect.objectContaining({ year: 1990, month: 5, day: 17, hour: 10 }))
  })
})
