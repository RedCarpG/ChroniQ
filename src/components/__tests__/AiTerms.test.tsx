// @vitest-environment happy-dom
import './dom'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PICK_CASES, WEB_CASES, pickOf, stepsOf } from '../../../scripts/ai-eval-cases'
import { datesOfRound } from '../../ai/dates'
import { DEFAULT_AI, saveAi } from '../../ai/settings'
import { DEFAULT_SCHOOLS } from '../../lib/schools'
import { Termed, TermsProvider } from '../AiTerms'
import { BaziView } from '../BaziView'

/** 八字 A asked about 2027: 大运 己亥, 流年 丁未, the twelve 流月 of 2027 */
const year2027 = datesOfRound({ steps: stepsOf(WEB_CASES.find((c) => c.id === 'web-bazi-next-year-x3')!) })
const pick = datesOfRound({ pick: pickOf(PICK_CASES[1]).ask.result })

describe('date tags in an answer (docs/rfc/RFC-ai-date-sync.md step 3)', () => {
  afterEach(() => vi.restoreAllMocks())

  it('draws the times on the list as date tags, apart from the term chips beside them', () => {
    const { container } = render(
      <TermsProvider dayMaster="癸" dates={year2027} follow={{ goTo: () => {}, shown: null }}>
        <p>
          <Termed text="丁未年里丁未和日主相冲，壬寅月宜主动，明年再看。" />
        </p>
      </TermsProvider>,
    )
    expect([...container.querySelectorAll('.ai-date')].map((b) => b.textContent)).toEqual(['丁未年←', '壬寅月←'])
    // the bare 干支 stays a term chip; the relative 明年 is plain text
    expect([...container.querySelectorAll('.ai-term')].map((b) => b.textContent)).toEqual(['丁未', '日主', '相冲'])
    expect(container.textContent).toBe('丁未年←里丁未和日主相冲，壬寅月←宜主动，明年再看。')
  })

  it('without the chart beside (no goTo), a chart time is plain text', () => {
    const { container } = render(
      <TermsProvider dayMaster={null} dates={year2027}>
        <Termed text="丁未年" />
      </TermsProvider>,
    )
    expect(container.querySelector('.ai-date')).toBeNull()
  })

  it('opens a box with the layer and the program\'s 方向, and shows it on the chart only when 左边看 is pressed', () => {
    const goTo = vi.fn()
    render(
      <TermsProvider dayMaster="癸" dates={year2027} follow={{ goTo, shown: null }}>
        <Termed text="壬寅月宜主动" />
      </TermsProvider>,
    )
    fireEvent.click(screen.getByRole('button', { name: /壬寅月/ }))
    expect(goTo).not.toHaveBeenCalled()
    const pop = document.querySelector('.ai-date-pop')!
    expect(pop.textContent).toContain('壬寅月')
    expect(pop.textContent).toContain('流月')
    expect(pop.textContent).toContain('2月4日起')
    expect(pop.querySelector('.verdict-badge')).not.toBeNull()
    fireEvent.click(screen.getByText('左边看 壬寅月 ←'))
    expect(goTo).toHaveBeenCalledWith(expect.objectContaining({ level: 'month', ganzhi: '壬寅', at: { year: 2027, month: 2, day: 4 } }))
  })

  it('says the chart shows it already', () => {
    const shown = year2027.entries.find((e) => e.layer === '流年')!.goTo
    render(
      <TermsProvider dayMaster="癸" dates={year2027} follow={{ goTo: () => {}, shown }}>
        <Termed text="丁未年" />
      </TermsProvider>,
    )
    fireEvent.click(screen.getByRole('button', { name: /丁未年/ }))
    expect(document.querySelector('.ai-date-pop')!.textContent).toContain('左边正在看')
  })

  it('a 择日 day opens in the calendar, with its mark', () => {
    const openDay = vi.fn()
    render(
      <TermsProvider dayMaster={null} dates={pick} openDay={openDay}>
        <Termed text="首选 1月1日，避开 1月7日、1月15日" />
      </TermsProvider>,
    )
    const tags = [...document.querySelectorAll('.ai-date')]
    expect(tags.map((b) => b.textContent)).toEqual(['1月1日→', '1月7日→'])
    fireEvent.click(tags[1])
    expect(document.querySelector('.ai-date-pop')!.textContent).toContain('要避开')
    fireEvent.click(screen.getByText('在日历里看这天 →'))
    expect(openDay).toHaveBeenCalledWith({ year: 2027, month: 1, day: 7 })
  })

  it('moves the box in from the edge of the window it would cross', () => {
    render(
      <TermsProvider dayMaster="癸" dates={year2027} follow={{ goTo: () => {}, shown: null }}>
        <Termed text="壬寅月" />
      </TermsProvider>,
    )
    const wrap = document.querySelector('.ai-term-wrap') as HTMLElement
    const w = window.innerWidth
    // the word 40px from the right edge; the box is 248 wide
    vi.spyOn(wrap, 'getBoundingClientRect').mockReturnValue({ left: w - 40, right: w - 10, top: 100, bottom: 120, width: 30, height: 20, x: w - 40, y: 100, toJSON: () => ({}) })
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(248)
    const box = HTMLElement.prototype.getBoundingClientRect
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      return this.classList.contains('ai-term-pop') ? ({ left: w - 40, right: w + 208, top: 126, bottom: 226, width: 248, height: 100, x: 0, y: 0, toJSON: () => ({}) } as DOMRect) : box.call(this)
    })
    fireEvent.click(screen.getByRole('button', { name: /壬寅月/ }))
    // 12px clear of the right edge: moved 248 + 12 − 40 = 220 to the left
    expect((document.querySelector('.ai-date-pop') as HTMLElement).style.left).toBe('-220px')
  })
})

describe('date tags on the 八字 page', () => {
  afterEach(() => vi.unstubAllGlobals())
  const sse = (...texts: string[]) =>
    new Response(
      new ReadableStream<Uint8Array>({
        start(c) {
          for (const t of texts) c.enqueue(new TextEncoder().encode(`data: ${JSON.stringify({ choices: [{ delta: { content: t } }] })}\n\n`))
          c.close()
        },
      }),
    )

  it('tags the times of the reading in its 结论, and 左边看 in the box moves the 岁运', async () => {
    saveAi({ ...DEFAULT_AI, provider: 'openai', openai: { baseUrl: 'https://api.example.com/v1', apiKey: 'k', model: 'test-model' } })
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init: RequestInit) => {
        const body = JSON.parse(init.body as string)
        const user = body.messages[body.messages.length - 1].content as string
        const lead = /第一句照抄「([^」]+?)。?」/.exec(user)?.[1] ?? ''
        const which = /只写「([^」]+)」/.exec(user)?.[1] ?? '结论'
        return sse(`${lead}。`, `${which}：2027 年（丁未年）要稳，12月15日别签，明年再看。\n小结：${which}写完。`)
      }),
    )
    const { container } = render(<BaziView input={{ year: 1990, month: 5, day: 15, hour: 10, minute: 30, gender: 1 }} onChange={() => {}} schools={DEFAULT_SCHOOLS} onSchoolsChange={() => {}} />)
    fireEvent.change(screen.getByLabelText('想问的问题'), { target: { value: '2027年事业怎么样？' } })
    fireEvent.click(screen.getByText('提问'))
    await waitFor(() => expect(document.querySelector('.ai-conclusion')?.textContent).toContain('结论：2027'))
    const tags = [...document.querySelectorAll('.ai-conclusion .ai-date')]
    expect(tags.map((b) => b.textContent)).toEqual(['2027 年←', '丁未年←'])
    const yearCol = () => [...container.querySelectorAll('.fortune-main .pillars thead th')].map((th) => th.textContent!.trim())
    expect(container.querySelector('.follow-tag')).toBeNull()
    fireEvent.click(tags[1])
    expect(container.querySelector('.follow-tag')).toBeNull()
    fireEvent.click(document.querySelector('.ai-date-pop .ai-chart-link')!)
    expect(container.querySelector('.follow-tag')?.textContent).toContain('2027丁未年')
    expect(yearCol()).toContain('流年')
  })
})
