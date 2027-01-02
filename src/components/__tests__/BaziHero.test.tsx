// @vitest-environment happy-dom
import './dom'
import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { buildBazi } from '../../lib/bazi'
import { DEFAULT_SCHOOLS } from '../../lib/schools'
import { BaziHero } from '../BaziHero'
import { BaziReadingCard } from '../BaziReadingCard'

describe('BaziHero in plain words', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2027, 0, 2, 12))
  })
  afterEach(() => vi.useRealTimers())
  it('says the same of the character and the decade as the reading in the drawer', () => {
    const chart = buildBazi({ year: 1998, month: 3, day: 12, hour: 7, minute: 30, gender: 1 }, DEFAULT_SCHOOLS)
    const more = vi.fn()
    const scene = render(<BaziHero chart={chart} schools={DEFAULT_SCHOOLS} onMore={more} place="北京" cast={false} />)
    const [nature, decade] = [...scene.container.querySelectorAll('.bz-plain dd')].map((d) => d.textContent!)
    const card = render(<BaziReadingCard chart={chart} schools={DEFAULT_SCHOOLS} />).container.textContent!
    for (const part of nature.split('；')) expect(card).toContain(part)
    expect(card).toContain(decade)
    fireEvent.click(screen.getByText('看完整解读'))
    expect(more).toHaveBeenCalled()
  })
})
