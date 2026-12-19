// @vitest-environment happy-dom
import './dom'
import { fireEvent, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_PLACE } from '../../lib/place'
import { MoonPage } from '../MoonPage'

// No WebGL in the test DOM: the Moon is drawn flat
beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  vi.useFakeTimers({ toFake: ['Date'] })
  // The full Moon of 3 March 2026, 19:38 in 北京
  vi.setSystemTime(new Date('2026-03-03T11:38:00Z'))
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

const setUp = () => {
  const { container } = render(<MoonPage fallbackPlace={DEFAULT_PLACE} />)
  const fact = (name: string) => {
    const dts = [...container.querySelectorAll('.moon-facts dt')]
    return dts.find((d) => d.textContent === name)?.nextElementSibling?.textContent
  }
  const time = () => container.querySelector<HTMLInputElement>('.moon-page input[type=time]')!.value
  // 此刻的月亮, folded at first: its height curve is in the strip only while it is open
  const openPanel = () => fireEvent.click(container.querySelector('.imm-panel-tab')!)
  return { container, fact, time, openPanel }
}

describe('观月', () => {
  it('shows the Moon of the moment: its phase, 农历 day, age and times', () => {
    const { container, fact } = setUp()
    expect(container.querySelector('.moon-name')!.textContent).toBe('满月正月十五')
    expect(fact('月龄')).toBe('14.0 天')
    expect(fact('照亮')).toBe('100%')
    expect(fact('月出')).toMatch(/^1[78]:\d\d$/)
    expect(fact('宿')).toMatch(/^月离.宿$/)
    // Flat, without WebGL: the lit part turned towards the Sun
    // (the Moon is drawn behind the page, put into <body>)
    expect(document.querySelector('.moon-globe svg .moon-globe-lit')).not.toBeNull()
  })

  it('folds its panel at first, saying the gist under the Moon’s name, and keeps it open once opened', () => {
    const { container, openPanel } = setUp()
    expect(container.querySelector('.moon-page.calm')).not.toBeNull()
    const caption = container.querySelector('.moon-caption')!.textContent!
    expect(caption).toMatch(/月出 1[78]:\d\d　中天 /)
    expect(caption).toMatch(/距地球约 3\d\.\d 万公里/)
    expect(container.querySelector('.imm-bottom .moon-heights')).toBeNull()
    // The 月海's names are off at first
    expect(container.querySelector('.moon-page [role=switch]')!.getAttribute('aria-checked')).toBe('false')
    openPanel()
    expect(container.querySelector('.moon-page.calm')).toBeNull()
    expect(container.querySelector('.moon-caption')).toBeNull()
    expect(container.querySelector('.imm-bottom .moon-heights')).not.toBeNull()
    expect(localStorage.getItem('chroniq-moon-panel')).toBe('on')
  })

  it('moves the time along the heights with the arrow keys', () => {
    const { container, time, openPanel } = setUp()
    openPanel()
    const slider = container.querySelector<SVGElement>('.moon-heights svg')!
    expect(time()).toBe('19:38')
    fireEvent.keyDown(slider, { key: 'ArrowRight' })
    expect(time()).toBe('19:53')
    fireEvent.keyDown(slider, { key: 'ArrowLeft', shiftKey: true })
    expect(time()).toBe('18:53')
  })

  it('keeps a drag within the day shown, where the keys go on into the next', () => {
    // A chart laid out 720 px wide (the test DOM lays nothing out)
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 720, 168))
    const { container, time, openPanel } = setUp()
    openPanel()
    const slider = container.querySelector<SVGElement>('.moon-heights svg')!
    const name = () => container.querySelector('.moon-name')!.textContent
    fireEvent.pointerDown(slider, { pointerId: 1, clientX: 300 })
    // Past the right edge, and on: a minute before the next noon, the day shown still the same
    fireEvent.pointerMove(slider, { pointerId: 1, clientX: 900 })
    expect(time()).toBe('11:59')
    expect(name()).toBe('满月正月十六')
    fireEvent.pointerMove(slider, { pointerId: 1, clientX: 1200 })
    fireEvent.pointerMove(slider, { pointerId: 1, clientX: 1500 })
    expect(time()).toBe('11:59')
    expect(name()).toBe('满月正月十六')
    fireEvent.pointerUp(slider, { pointerId: 1, clientX: 1500 })
    // The keys step on past noon, and the chart follows
    fireEvent.keyDown(slider, { key: 'ArrowRight' })
    expect(time()).toBe('12:14')
  })

  it('lists the lunation’s quarters and goes to a day of it', () => {
    const { container, fact } = setUp()
    expect([...container.querySelectorAll('.moon-quarters b')].map((b) => b.textContent)).toEqual(['朔', '上弦', '望', '下弦', '朔'])
    const days = [...container.querySelectorAll<HTMLButtonElement>('.moon-day')]
    expect(days.find((d) => d.classList.contains('on'))!.textContent).toContain('3/3')
    fireEvent.click(days.find((d) => d.textContent!.includes('3/10'))!)
    expect(container.querySelector('.moon-name')!.textContent).toMatch(/正月廿二$/)
    expect(Number(fact('月龄')!.split(' ')[0])).toBeCloseTo(21, 0)
  })

  it('moves the time when the sky is dragged across, and zooms out and back', () => {
    const { container, time } = setUp()
    const sky = document.querySelector<HTMLCanvasElement>('.moon-sky-canvas')!
    fireEvent.pointerDown(sky, { pointerId: 1, clientX: 100, clientY: 100 })
    // Zoomed in, five minutes a pixel
    fireEvent.pointerMove(sky, { pointerId: 1, clientX: 112, clientY: 100 })
    fireEvent.pointerUp(sky, { pointerId: 1, clientX: 112, clientY: 100 })
    expect(time()).toBe('20:38')
    const [zoomIn, zoomOut, reset] = [...container.querySelectorAll<HTMLButtonElement>('.imm-zoom button')]
    expect(reset.disabled).toBe(true)
    fireEvent.click(zoomOut)
    expect(reset.disabled).toBe(false)
    expect(zoomIn.disabled).toBe(false)
    fireEvent.click(reset)
    expect(reset.disabled).toBe(true)
  })

  it('pinches without moving the time', () => {
    const { container, time } = setUp()
    const sky = document.querySelector<HTMLCanvasElement>('.moon-sky-canvas')!
    const touch = (id: number, x: number) => ({ pointerId: id, pointerType: 'touch', clientX: x, clientY: 300 })
    const reset = [...container.querySelectorAll<HTMLButtonElement>('.imm-zoom button')][2]
    fireEvent.pointerDown(sky, touch(1, 200))
    fireEvent.pointerDown(sky, touch(2, 260))
    fireEvent.pointerMove(sky, touch(2, 330))
    expect(reset.disabled).toBe(false)
    fireEvent.pointerUp(sky, touch(2, 330))
    fireEvent.pointerMove(sky, touch(1, 120))
    fireEvent.pointerUp(sky, touch(1, 120))
    expect(time()).toBe('19:38')
  })

  it('opens on a day picked elsewhere (日历), that evening', () => {
    const { container } = render(<MoonPage fallbackPlace={DEFAULT_PLACE} day={{ year: 2026, month: 3, day: 10 }} />)
    expect(container.querySelector<HTMLInputElement>('.moon-page input[type=time]')!.value).toBe('21:00')
    expect(container.querySelector('.moon-name')!.textContent).toMatch(/正月廿二$/)
  })

  it('opens on a moment of birth, seen from the birthplace', () => {
    const tokyo = { name: '东京', latitude: 35.68, longitude: 139.69, timeZone: 'Asia/Tokyo' }
    // 1990-05-15 22:30 in Tokyo
    const { container } = render(<MoonPage fallbackPlace={DEFAULT_PLACE} day={Date.UTC(1990, 4, 15, 13, 30)} birthPlace={tokyo} />)
    expect(container.querySelector<HTMLInputElement>('.moon-page input[type=time]')!.value).toBe('22:30')
    expect(container.querySelector<HTMLSelectElement>('.moon-place select')!.value).toContain('东京')
  })
})
