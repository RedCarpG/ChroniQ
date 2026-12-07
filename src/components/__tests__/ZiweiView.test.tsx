// @vitest-environment happy-dom
import './dom'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fakeModel, narrowScreen } from './aiFake'
import { DEFAULT_SETTINGS } from '../../lib/settings'
import { DEFAULT_ZIWEI_SCHOOLS } from '../../lib/ziweiSchools'
import { SettingsContext } from '../../settingsContext'
import { ZiweiView } from '../ZiweiView'

const input = { year: 1990, month: 5, day: 15, hour: 10, minute: 30, gender: 1 } as const

/** The 运限 rows (大限, 流年, 流月, 流日, 流时), the 叠加 buttons and the layers on the board */
function setUp() {
  // 经典: in 天书's 简洁 the 运限 are left for 详细
  const { container } = render(
    <SettingsContext.Provider value={{ ...DEFAULT_SETTINGS, uiStyle: 'classic' }}>
      <ZiweiView input={input} onChange={() => {}} schools={DEFAULT_ZIWEI_SCHOOLS} onSchoolsChange={() => {}} onColourChange={() => {}} />
    </SettingsContext.Provider>,
  )
  const card = container.querySelector<HTMLElement>('#ziwei-fortune')!
  const rows = [...card.querySelectorAll<HTMLElement>('.fortune-group')]
  const [decade, year, month, day, hour] = rows
  const row = {
    isOpen: (r: HTMLElement) => r.classList.contains('open'),
    picked: (r: HTMLElement) => r.querySelector<HTMLElement>('.fortune.selected'),
    chips: (r: HTMLElement) => [...r.querySelectorAll<HTMLElement>('.fortune')],
  }
  const depth = () => card.querySelector('.seg .on')!.textContent
  const openRows = () => rows.filter(row.isOpen).length
  // The board's legend names each 运限 layer laid on it
  const layers = () => [...container.querySelectorAll('#ziwei-board .zc-legend [class*="lm-"]')].map((e) => e.textContent)
  return { rows, decade, year, month, day, hour, row, depth, openRows, layers }
}

describe('ZiweiView 运限 picks', () => {
  it('starts at 本命 with only the 大限 row open', () => {
    const { rows, decade, row, depth, openRows, layers } = setUp()
    expect(rows).toHaveLength(5)
    expect(depth()).toBe('本命')
    expect(openRows()).toBe(1)
    expect(row.isOpen(decade)).toBe(true)
    expect(rows.some((r) => row.picked(r))).toBe(false)
    expect(layers()).toEqual([])
  })

  it('opens the next row as each level is picked, and lays it on the board', () => {
    const { decade, year, month, row, depth, layers } = setUp()
    fireEvent.click(row.chips(decade)[1])
    expect(depth()).toBe('大限')
    expect(row.picked(decade)).toBe(row.chips(decade)[1])
    expect(row.isOpen(year)).toBe(true)
    expect(row.isOpen(month)).toBe(false)

    fireEvent.click(row.chips(year)[2])
    expect(depth()).toBe('流年')
    expect(row.isOpen(month)).toBe(true)
    expect(layers()).toEqual(['大限', '流年'])
  })

  it('peels back to the level above when the picked chip is clicked again, shutting the finer rows', () => {
    const { decade, year, month, day, hour, row, depth, layers } = setUp()
    fireEvent.click(row.chips(decade)[1])
    fireEvent.click(row.chips(year)[2])
    fireEvent.click(row.chips(month)[3])
    expect(depth()).toBe('流月')
    expect(row.isOpen(day)).toBe(true)

    fireEvent.click(row.picked(year)!)
    expect(depth()).toBe('大限')
    expect(row.picked(year)).toBeNull()
    expect(row.picked(month)).toBeNull()
    expect([month, day, hour].some(row.isOpen)).toBe(false)
    expect(layers()).toEqual(['大限'])

    fireEvent.click(row.picked(decade)!)
    expect(depth()).toBe('本命')
    expect(row.picked(decade)).toBeNull()
    expect(row.isOpen(year)).toBe(false)
    expect(layers()).toEqual([])
  })

  it('picking another chip of a shown level moves the pick without dropping the level', () => {
    const { decade, year, row, depth } = setUp()
    fireEvent.click(row.chips(decade)[1])
    fireEvent.click(row.chips(year)[2])
    fireEvent.click(row.chips(year)[4])
    expect(depth()).toBe('流年')
    expect(row.picked(year)).toBe(row.chips(year)[4])
  })
})

describe('ZiweiView following the 解读 (docs/rfc/RFC-ai-date-sync.md)', () => {
  afterEach(() => vi.unstubAllGlobals())

  /** The 天书 page, 简洁 or 详细 as kept; a question about 2027 asked in the drawer */
  async function ask(opts: { full?: boolean; byHand?: boolean } = {}) {
    fakeModel()
    if (opts.full) localStorage.setItem('chroniq-chart-full', 'on')
    const { container } = render(
      <ZiweiView input={input} onChange={() => {}} schools={DEFAULT_ZIWEI_SCHOOLS} onSchoolsChange={() => {}} onColourChange={() => {}} />,
    )
    const card = () => container.querySelector<HTMLElement>('#ziwei-fortune')
    const rows = () => [...(card()?.querySelectorAll<HTMLElement>('.fortune-group') ?? [])]
    const picked = () => rows().map((r) => r.querySelector('.fortune.selected')?.textContent ?? null)
    const depth = () => card()?.querySelector('.seg .on')?.textContent ?? null
    // by hand first: a 大限
    if (opts.byHand) fireEvent.click(rows()[0].querySelectorAll<HTMLElement>('.fortune')[2])
    const before = { depth: depth(), picked: picked() }
    fireEvent.change(screen.getByLabelText('想问的问题'), { target: { value: '2027年事业怎么样？' } })
    fireEvent.click(screen.getByText('提问'))
    await waitFor(() => expect(document.querySelector('.ai-conclusion')?.textContent).toContain('这里写结论'))
    const link = () => document.querySelector<HTMLButtonElement>('.ai-conclusion button.ai-chart-link')
    return { container, rows, picked, depth, before, link }
  }
  const tag = () => document.querySelector('.follow-tag')
  const switchFull = () => document.querySelector('.zw-toolbar .seg button[aria-pressed="true"]')?.textContent

  it('shows the 流年 asked about from 简洁 in 详细 for now, and goes back to the scene', async () => {
    const v = await ask()
    expect(switchFull()).toBe('简洁')
    expect(v.container.querySelector('#ziwei-fortune')).toBeNull()
    const stored = JSON.stringify({ ...localStorage })
    expect(v.link()?.textContent).toBe('左边看 2027丁未年 ←')
    fireEvent.click(v.link()!)
    // the 运限 down to the 流年: the 大限 and the year picked, both brought by the reading
    expect(v.depth()).toBe('流年')
    const year = v.rows()[1].querySelector('.fortune.selected')!
    expect(year.textContent).toContain('2027')
    expect(year.classList.contains('followed')).toBe(true)
    expect(v.rows()[0].querySelector('.fortune.selected')?.classList.contains('followed')).toBe(true)
    expect(tag()?.textContent).toContain('跟着解读：2027丁未年')
    expect(switchFull()).toBe('详细')
    expect(JSON.stringify({ ...localStorage })).toBe(stored)
    expect(document.querySelector('.ai-conclusion .ai-chart-link')?.textContent).toContain('左边正在看')

    // a layer of the rail: the 大限 alone, named as one
    fireEvent.click(document.querySelectorAll<HTMLButtonElement>('.ai-rail-step')[1])
    fireEvent.click(document.querySelector<HTMLButtonElement>('.ai-layer button.ai-chart-link')!)
    expect(v.depth()).toBe('大限')
    expect(tag()?.textContent).toMatch(/跟着解读：大限\p{Script=Han}{2}/u)

    fireEvent.click(screen.getByText('回到原来的', { selector: '.follow-tag button' }))
    expect(switchFull()).toBe('简洁')
    expect(v.container.querySelector('#ziwei-fortune')).toBeNull()
    expect(tag()).toBeNull()
    expect(JSON.stringify({ ...localStorage })).toBe(stored)
  })

  it('follows the reading just asked on a wide screen in 详细, and goes back to the picks before', async () => {
    const v = await ask({ full: true })
    expect(v.before.depth).toBe('本命')
    // followed as the reading started, with no press
    expect(v.depth()).toBe('流年')
    expect(tag()?.textContent).toContain('跟着解读：2027丁未年')
    expect(document.querySelector('.ai-conclusion .ai-chart-link')?.textContent).toContain('左边正在看')
    fireEvent.click(screen.getByText('回到原来的', { selector: '.follow-tag button' }))
    expect(v.depth()).toBe('本命')
    expect(v.picked()).toEqual(v.before.picked)
    // a 运限 picked by hand ends it
    fireEvent.click(v.link()!)
    expect(tag()).not.toBeNull()
    fireEvent.click(v.rows()[2].querySelectorAll<HTMLElement>('.fortune')[3])
    expect(tag()).toBeNull()
    expect(document.querySelectorAll('.fortune.followed')).toHaveLength(0)
  })

  it('does not follow by itself in 简洁, on a narrow screen, or once a 运限 was picked by hand', async () => {
    // 简洁: only the button
    let v = await ask()
    expect(tag()).toBeNull()
    expect(v.link()).not.toBeNull()
    // another visit: the reading kept from the last is gone too
    cleanup()
    localStorage.clear()
    // picked by hand since the chart was opened
    v = await ask({ full: true, byHand: true })
    expect(tag()).toBeNull()
    expect(v.depth()).toBe(v.before.depth)
    expect(v.picked()).toEqual(v.before.picked)
    expect(v.link()?.textContent).toBe('左边看 2027丁未年 ←')
    // another visit: the reading kept from the last is gone too
    cleanup()
    localStorage.clear()
    // the drawer over the page
    const wide = narrowScreen()
    try {
      v = await ask({ full: true })
      expect(tag()).toBeNull()
      expect(v.depth()).toBe('本命')
      expect(v.link()?.textContent).toBe('回到盘上看 2027丁未年')
    } finally {
      wide()
    }
  })
})
