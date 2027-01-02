// @vitest-environment happy-dom
import './dom'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_AI, saveAi } from '../../ai/settings'
import { DEFAULT_SCHOOLS } from '../../lib/schools'
import { BaziView } from '../BaziView'
import { fakeModel } from './aiFake'

const input = { year: 1990, month: 5, day: 15, hour: 10, minute: 30, gender: 1 } as const

/** The 岁运 panel's rows (大运, 流年, 流月, 流日) and the 岁运盘's columns */
function setUp() {
  const { container } = render(
    <BaziView input={input} onChange={() => {}} schools={DEFAULT_SCHOOLS} onSchoolsChange={() => {}} />,
  )
  const rows = [...container.querySelectorAll<HTMLElement>('.fortune-side .fortune-group')]
  const [decade, year, month, day] = rows
  const row = {
    isOpen: (r: HTMLElement) => r.classList.contains('open'),
    picked: (r: HTMLElement) => r.querySelector<HTMLElement>('.fortune.selected'),
    chips: (r: HTMLElement) => [...r.querySelectorAll<HTMLElement>('.fortune')],
    summary: (r: HTMLElement) => r.querySelector('.fortune-summary')!.textContent,
  }
  // 岁运 columns come before the natal 年柱…时柱
  const columns = () =>
    [...container.querySelectorAll('.fortune-main .pillars thead th')]
      .map((th) => th.textContent!.trim())
      .filter((t) => t && !t.endsWith('柱'))
  const note = () => container.querySelector('.fortune-main .row-note')!.textContent
  return { rows, decade, year, month, day, row, columns, note }
}


/** A follow-up typed into the 解读 and sent; resolves once its round is written */
async function followUp(q: string) {
  const rounds = document.querySelectorAll('.ai-round').length
  fireEvent.change(screen.getByLabelText('接着问'), { target: { value: q } })
  fireEvent.keyDown(screen.getByLabelText('接着问'), { key: 'Enter' })
  await waitFor(() => expect(document.querySelectorAll('.ai-round')).toHaveLength(rounds + 1))
  await waitFor(() => expect(screen.getByLabelText('接着问')).toBeTruthy())
}

describe('BaziView 岁运 picks', () => {
  it('opens on the 流年 running now, which before 立春 is still last year’s', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2027, 0, 1, 12))
    try {
      const { year, month, row } = setUp()
      expect(row.picked(year)!.textContent).toContain('丙午')
      expect(row.picked(month)!.textContent).toContain('庚子')
    } finally {
      vi.useRealTimers()
    }
  })

  it('starts with every level picked and in the 岁运盘', () => {
    const { rows, row, columns } = setUp()
    expect(rows).toHaveLength(4)
    expect(rows.every((r) => row.isOpen(r) && row.picked(r))).toBe(true)
    expect(columns()).toEqual(['流日', '流月', '流年', '大運'])
  })

  it('drops 流日 from the 岁运盘 when its picked chip is clicked again, and brings it back', () => {
    const { day, row, columns } = setUp()
    fireEvent.click(row.picked(day)!)
    expect(row.picked(day)).toBeNull()
    expect(row.summary(day)).toContain('未选')
    expect(columns()).toEqual(['流月', '流年', '大運'])

    fireEvent.click(row.chips(day)[3])
    expect(row.picked(day)).toBe(row.chips(day)[3])
    expect(columns()).toEqual(['流日', '流月', '流年', '大運'])
  })

  it('takes 流月 and 流日 with 流年, and opens 流月 when 流年 comes back', () => {
    const { year, month, day, row, columns } = setUp()
    fireEvent.click(row.picked(year)!)
    expect(columns()).toEqual(['大運'])
    expect([year, month, day].map((r) => row.picked(r))).toEqual([null, null, null])
    expect(row.isOpen(month)).toBe(false)
    expect(row.isOpen(day)).toBe(false)

    fireEvent.click(row.chips(year)[2])
    expect(row.picked(year)).toBe(row.chips(year)[2])
    expect(row.isOpen(month)).toBe(true)
    // 流月 and 流日 stay out until picked
    expect(row.picked(month)).toBeNull()
    expect(columns()).toEqual(['流年', '大運'])
  })

  it('takes 流日 with 流月, and opens 流日 when 流月 comes back', () => {
    const { month, day, row, columns } = setUp()
    fireEvent.click(row.picked(month)!)
    expect(row.picked(day)).toBeNull()
    expect(row.isOpen(day)).toBe(false)
    expect(columns()).toEqual(['流年', '大運'])

    fireEvent.click(row.chips(month)[0])
    expect(row.isOpen(day)).toBe(true)
    expect(row.picked(day)).toBeNull()
    expect(columns()).toEqual(['流月', '流年', '大運'])
  })

  it('keeps the 大运 picked when its chip is clicked again', () => {
    const { decade, row, columns } = setUp()
    const picked = row.picked(decade)!
    fireEvent.click(picked)
    expect(row.picked(decade)).toBe(picked)
    expect(columns()).toContain('大運')
  })

  it('switching 大运 resets the finer picks but keeps their levels in', () => {
    const { decade, year, row, columns } = setUp()
    const other = row.chips(decade).find((c) => c !== row.picked(decade))!
    fireEvent.click(other)
    expect(row.picked(decade)).toBe(other)
    expect(row.picked(year)).not.toBeNull()
    expect(columns()).toEqual(['流日', '流月', '流年', '大運'])
  })

  it('lists only what is picked in the 岁运盘 note', () => {
    const { year, row, note } = setUp()
    fireEvent.click(row.picked(year)!)
    // Only the 大运 is left, e.g. 甲申運，合参命主原局 (運: proper nouns default to 繁體)
    expect(note()).toMatch(/^\p{Script=Han}{2}運，合参命主原局$/u)
  })
})

describe('BaziView following the 解读 (docs/rfc/RFC-ai-date-sync.md)', () => {
  const sse = (...texts: string[]) =>
    new Response(
      new ReadableStream<Uint8Array>({
        start(c) {
          for (const t of texts) c.enqueue(new TextEncoder().encode(`data: ${JSON.stringify({ choices: [{ delta: { content: t } }] })}\n\n`))
          c.close()
        },
      }),
    )
  /** A model that copies the opening it is told to and ends each layer with a 小结 */
  const model = () =>
    vi.fn(async (_url: string, init: RequestInit) => {
      const body = JSON.parse(init.body as string)
      const user = body.messages[body.messages.length - 1].content as string
      const lead = /第一句照抄「([^」]+?)。?」/.exec(user)?.[1] ?? ''
      const which = /只写「([^」]+)」/.exec(user)?.[1] ?? '结论'
      return sse(`${lead}。`, `这里写${which}。\n小结：${which}写完。`)
    })
  afterEach(() => vi.unstubAllGlobals())

  /** The 岁运 as set up by hand, then a reading of 2027 written */
  async function read() {
    saveAi({ ...DEFAULT_AI, provider: 'openai', openai: { baseUrl: 'https://api.example.com/v1', apiKey: 'k', model: 'test-model' } })
    vi.stubGlobal('fetch', model())
    const view = setUp()
    // by hand first: the first 大运, its 流日 left out
    fireEvent.click(view.row.chips(view.decade)[0])
    fireEvent.click(view.row.picked(view.day)!)
    const before = { columns: view.columns(), note: view.note(), picked: view.rows.map((r) => view.row.picked(r)?.textContent ?? null) }
    fireEvent.change(screen.getByLabelText('想问的问题'), { target: { value: '2027年事业怎么样？' } })
    fireEvent.click(screen.getByText('提问'))
    await waitFor(() => expect(document.querySelector('.ai-conclusion')?.textContent).toContain('这里写结论'))
    const link = () => document.querySelector<HTMLButtonElement>('.ai-conclusion button.ai-chart-link')
    return { ...view, before, link }
  }
  const tag = () => document.querySelector('.follow-tag')
  const fullStored = () => localStorage.getItem('chroniq-chart-full')
  const switchFull = () => document.querySelector('.natal-view button[aria-pressed="true"]')?.textContent

  it('shows the time asked about from 简洁 in 详细 for now, leaving out the finer levels, and goes back', async () => {
    const v = await read()
    expect(switchFull()).toBe('简洁')
    const stored = JSON.stringify({ ...localStorage })
    expect(v.link()?.textContent).toBe('左边看 2027丁未年 ←')
    fireEvent.click(v.link()!)
    // the 大运 then and the 流年, 流月 and 流日 left out (as the reading read it)
    expect(v.columns()).toEqual(['流年', '大運'])
    expect(v.note()).toContain('2027丁未年')
    expect(v.row.picked(v.year)?.classList.contains('followed')).toBe(true)
    expect(v.row.picked(v.decade)?.classList.contains('followed')).toBe(true)
    expect(v.row.picked(v.month)).toBeNull()
    expect(tag()?.textContent).toContain('跟着解读：2027丁未年')
    // 详细 for now: the switch says so, nothing is written to storage
    expect(switchFull()).toBe('详细')
    expect(fullStored()).toBeNull()
    expect(JSON.stringify({ ...localStorage })).toBe(stored)
    // the drawer says the chart shows it, and marks the layer on the rail
    expect(document.querySelector('.ai-conclusion .ai-chart-link')?.textContent).toContain('左边正在看')
    expect(document.querySelectorAll('.ai-rail-shown')).toHaveLength(1)

    // 回到原来的: the picks from before (流日 out), 简洁 again, the tag gone
    fireEvent.click(screen.getByText('回到原来的', { selector: '.follow-tag button' }))
    expect(v.columns()).toEqual(v.before.columns)
    expect(v.note()).toBe(v.before.note)
    expect(v.rows.map((r) => v.row.picked(r)?.textContent ?? null)).toEqual(v.before.picked)
    expect(tag()).toBeNull()
    expect(switchFull()).toBe('简洁')
    expect(JSON.stringify({ ...localStorage })).toBe(stored)
  })

  it('goes back to the first picks however often it followed, and stops once a 岁运 is picked by hand', async () => {
    const v = await read()
    fireEvent.click(v.link()!)
    // a layer of the rail: the 大运 alone
    fireEvent.click(document.querySelectorAll<HTMLButtonElement>('.ai-rail-step')[1])
    fireEvent.click(document.querySelector<HTMLButtonElement>('.ai-layer button.ai-chart-link')!)
    expect(v.columns()).toEqual(['大運'])
    fireEvent.click(screen.getByText('回到原来的', { selector: '.follow-tag button' }))
    expect(v.columns()).toEqual(v.before.columns)
    expect(v.rows.map((r) => v.row.picked(r)?.textContent ?? null)).toEqual(v.before.picked)

    // followed, then a 流月 picked by hand: the reader's own pick stays, nothing to go back to
    fireEvent.click(v.link()!)
    expect(tag()).not.toBeNull()
    fireEvent.click(v.row.chips(v.month)[3])
    expect(tag()).toBeNull()
    expect(v.columns()).toEqual(['流月', '流年', '大運'])
    expect(document.querySelectorAll('.fortune.followed')).toHaveLength(0)
    // the switch pressed by hand is the reader's choice, kept as usual
    expect(switchFull()).toBe('详细')
    fireEvent.click(screen.getByText('简洁', { selector: '.natal-view button' }))
    expect(switchFull()).toBe('简洁')
    expect(fullStored()).toBeNull()
    fireEvent.click(screen.getByText('详细', { selector: '.natal-view button' }))
    expect(fullStored()).toBe('on')
  })

  it('on a narrow screen folds the drawer and leaves a bar to get back to the reading', async () => {
    const wide = window.matchMedia
    window.matchMedia = ((q: string) => ({ ...wide(q), matches: /prefers-reduced-motion: reduce/.test(q) })) as typeof window.matchMedia
    try {
      const v = await read()
      fireEvent.click(document.querySelector('.right-drawer-handle')!)
      expect(document.querySelector('.right-drawer.open')).not.toBeNull()
      expect(v.link()?.textContent).toBe('回到盘上看 2027丁未年')
      fireEvent.click(v.link()!)
      expect(document.querySelector('.right-drawer.open')).toBeNull()
      expect(document.querySelector('.follow-bar')?.textContent).toContain('2027丁未年')
      fireEvent.click(screen.getByText(/回到解读/))
      expect(document.querySelector('.right-drawer.open')).not.toBeNull()
      expect(document.querySelector('.follow-bar')).toBeNull()
      // the tag by the 岁运盘 stays
      expect(tag()).not.toBeNull()
    } finally {
      window.matchMedia = wide
    }
  })
})

describe('BaziView following the reading just asked (§3.1)', () => {
  afterEach(() => vi.unstubAllGlobals())
  async function ask(byHand = false, question = '2027年事业怎么样？') {
    fakeModel()
    localStorage.setItem('chroniq-chart-full', 'on')
    const view = setUp()
    if (byHand) fireEvent.click(view.row.chips(view.decade)[0])
    const before = view.columns()
    fireEvent.change(screen.getByLabelText('想问的问题'), { target: { value: question } })
    fireEvent.click(screen.getByText('提问'))
    await waitFor(() => expect(document.querySelector('.ai-conclusion')?.textContent).toContain('这里写结论'))
    return { ...view, before }
  }

  it('follows it on a wide screen in 详细', async () => {
    const v = await ask()
    expect(v.columns()).toEqual(['流年', '大運'])
    expect(document.querySelector('.follow-tag')?.textContent).toContain('跟着解读：2027丁未年')
  })

  it('follows a follow-up read as another year too: a new round (RFC-ai-followup §1.4)', async () => {
    const v = await ask()
    await followUp('2028 年呢')
    expect(document.querySelector('.follow-tag')?.textContent).toContain('跟着解读：2028戊申年')
    expect(v.columns()).toEqual(['流年', '大運'])
  })

  it('leaves the 岁运 picked by hand as they are', async () => {
    const v = await ask(true)
    expect(v.columns()).toEqual(v.before)
    expect(document.querySelector('.follow-tag')).toBeNull()
    expect(document.querySelector('.ai-conclusion button.ai-chart-link')?.textContent).toBe('左边看 2027丁未年 ←')
  })

  it('shows the 流年 picked in the year a 大运 starts, before its 交运 day', async () => {
    // this chart's 乙酉运 starts on 2027-08-31: on 3 月 1 日 the 大运 is still 甲申, the 流年 2027 in 乙酉's list
    const v = await ask(false, '2027年3月1日事业怎么样？')
    expect(v.row.picked(v.decade)?.textContent).toContain('甲申')
    const year = v.row.picked(v.year)
    expect(year?.textContent).toContain('2027')
    expect(year?.classList.contains('followed')).toBe(true)
    // put at the end of the 大运's own ten
    expect(v.row.chips(v.year)).toHaveLength(11)
    expect(v.row.chips(v.year).at(-1)).toBe(year)
  })
})

describe('BaziView with the 解读 drawer full (docs/rfc/RFC-ai-followup.md §2.3)', () => {
  afterEach(() => vi.unstubAllGlobals())
  async function ask(question = '2027年事业怎么样？') {
    fakeModel()
    localStorage.setItem('chroniq-chart-full', 'on')
    localStorage.setItem('chroniq-ai-drawer-width', 'full')
    const view = setUp()
    fireEvent.click(document.querySelector('.right-drawer-handle')!)
    expect(document.querySelector('.right-drawer.full')).not.toBeNull()
    const before = view.columns()
    fireEvent.change(screen.getByLabelText('想问的问题'), { target: { value: question } })
    fireEvent.click(screen.getByText('提问'))
    await waitFor(() => expect(document.querySelector('.ai-conclusion')?.textContent).toContain('这里写结论'))
    return { ...view, before }
  }

  it('does not follow the reading just asked: the page is under the drawer', async () => {
    const v = await ask()
    expect(v.columns()).toEqual(v.before)
    expect(document.querySelector('.follow-tag')).toBeNull()
    expect(document.querySelector('.right-drawer.full')).not.toBeNull()
  })

  it('does not follow a follow-up round either while full', async () => {
    const v = await ask()
    await followUp('2028 年呢')
    expect(v.columns()).toEqual(v.before)
    expect(document.querySelector('.follow-tag')).toBeNull()
  })

  it('左边看 narrows the drawer to half first, then the page beside it shows the time', async () => {
    const v = await ask()
    const link = document.querySelector<HTMLButtonElement>('.ai-conclusion button.ai-chart-link')!
    // it will be beside the page once half: 左边看, as at half
    expect(link.textContent).toBe('左边看 2027丁未年 ←')
    fireEvent.click(link)
    expect(document.querySelector('.right-drawer.full')).toBeNull()
    expect(document.querySelector('.right-drawer.open')).not.toBeNull()
    expect(localStorage.getItem('chroniq-ai-drawer-width')).toBe('half')
    expect(v.columns()).toEqual(['流年', '大運'])
    expect(document.querySelector('.follow-tag')?.textContent).toContain('跟着解读：2027丁未年')
  })
})
