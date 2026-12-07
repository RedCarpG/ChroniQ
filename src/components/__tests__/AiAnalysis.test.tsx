// @vitest-environment happy-dom
import './dom'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AiAnalysis, type AiAsk } from '../AiAnalysis'
import { buildBazi } from '../../lib/bazi'
import { DEFAULT_SCHOOLS } from '../../lib/schools'
import { baziPrompt } from '../../ai/prompts'
import { baziStepped } from '../../ai/steps'
import { blocks } from '../AiText'
import { DEFAULT_AI, saveAi } from '../../ai/settings'
import { RightDrawer } from '../RightDrawer'
import { ReadingSection } from '../ReadingSection'

const sse = (...texts: string[]) =>
  new Response(
    new ReadableStream<Uint8Array>({
      start(c) {
        for (const t of texts)
          c.enqueue(new TextEncoder().encode(`data: ${JSON.stringify({ choices: [{ delta: { content: t } }] })}\n\n`))
        c.close()
      },
    }),
  )

const useService = () =>
  saveAi({
    ...DEFAULT_AI,
    provider: 'openai',
    openai: { baseUrl: 'https://api.example.com/v1', apiKey: 'k', model: 'test-model' },
  })

afterEach(() => {
  localStorage.clear()
  vi.unstubAllGlobals()
})

describe('AiText', () => {
  it('reads headings, lists and paragraphs, and never makes HTML of an answer', () => {
    expect(blocks('## 总论\n日主偏弱，\n喜印比。\n\n- 一\n- 二\n1. 甲\n---')).toEqual([
      { kind: 'h', level: 2, text: '总论' },
      { kind: 'p', text: '日主偏弱， 喜印比。' },
      { kind: 'ul', items: ['一', '二'] },
      { kind: 'ol', items: ['甲'] },
      { kind: 'hr' },
    ])
  })
})

describe('AiAnalysis', () => {
  it('without a key: says how to add one, and offers the prompt to paste elsewhere', async () => {
    const writeText = vi.fn(async () => {})
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } })
    render(<AiAnalysis id="x" prompt="这是一张八字命盘" />)
    expect(screen.queryByText('生成解读')).toBeNull()
    expect(screen.getByText(/填上自己的 API key/)).toBeTruthy()
    fireEvent.click(screen.getByText('复制提示词'))
    await waitFor(() => expect(screen.getByText('已复制')).toBeTruthy())
    const pasted = (writeText.mock.calls[0] as unknown as [string])[0]
    expect(pasted).toContain('不要自己重新排盘')
    expect(pasted.endsWith('这是一张八字命盘')).toBe(true)
    expect(screen.getByText('打开 Claude').getAttribute('href')).toBe('https://claude.ai/new')
  })

  it('saves the service chosen in its settings, in this browser', () => {
    render(<AiAnalysis id="x" prompt="盘" />)
    fireEvent.click(screen.getByText('设置'))
    fireEvent.click(screen.getByText('兼容 OpenAI 的接口'))
    fireEvent.change(screen.getByPlaceholderText('deepseek-chat'), { target: { value: 'qwen3' } })
    fireEvent.click(screen.getByText('保存'))
    expect(JSON.parse(localStorage.getItem('chroniq-ai')!)).toMatchObject({
      provider: 'openai',
      openai: { model: 'qwen3' },
    })
    expect(screen.getByText('qwen3')).toBeTruthy()
    expect(screen.getByText('生成解读')).toBeTruthy()
  })

  it('writes a reading as it streams in, then takes follow-up questions with the conversation so far', async () => {
    useService()
    const bodies: { messages: { role: string; content: string }[] }[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init: RequestInit) => {
        bodies.push(JSON.parse(init.body as string))
        return bodies.length === 1 ? sse('## 总论\n', '日主**偏弱**。') : sse('适合。')
      }),
    )
    render(<AiAnalysis id="x" prompt="盘" />)
    fireEvent.click(screen.getByText('生成解读'))
    await waitFor(() => expect(screen.getByText('总论')).toBeTruthy())
    expect(screen.getByText('偏弱').tagName).toBe('STRONG')
    // The chart itself is not shown back; the answer is
    expect(screen.queryByText('盘')).toBeNull()

    const box = screen.getByLabelText('接着问')
    fireEvent.change(box, { target: { value: '今年适合换工作吗？' } })
    fireEvent.keyDown(box, { key: 'Enter' })
    await waitFor(() => expect(screen.getByText('适合。')).toBeTruthy())
    expect(screen.getByText('今年适合换工作吗？')).toBeTruthy()
    expect(bodies[1].messages.map((m) => m.role)).toEqual(['system', 'user', 'assistant', 'user'])
    expect(bodies[1].messages[2].content).toBe('## 总论\n日主**偏弱**。')
    expect(screen.getByText('重新解读')).toBeTruthy()

    // The history: the latest exchange open, the first folded to its question, time and a line of its answer
    const heads = [...document.querySelectorAll<HTMLButtonElement>('.ai-exchange-head')]
    expect(heads.map((h) => h.getAttribute('aria-expanded'))).toEqual(['false', 'true'])
    expect(heads[0].querySelector('.ai-exchange-q')?.textContent).toBe('完整解读')
    expect(heads[0].querySelector('.ai-exchange-gist')?.textContent).toBe('日主偏弱。')
    expect(heads[0].querySelector('.ai-exchange-meta')?.textContent).toMatch(/\d+:\d+/)
    expect(screen.queryByText('总论')).toBeNull()
    fireEvent.click(heads[0])
    expect(screen.getByText('总论')).toBeTruthy()
    fireEvent.click(heads[1])
    expect(screen.queryByText('适合。', { selector: '.ai-text p' })).toBeNull()
    expect(heads[1].querySelector('.ai-exchange-gist')?.textContent).toBe('适合。')
    // the times kept with the turns are not sent
    expect(bodies[1].messages.every((m) => !('at' in m))).toBe(true)
  })

  it('says what went wrong, and gives a failed question back to ask again', async () => {
    useService()
    let calls = 0
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => (++calls === 1 ? sse('好。') : new Response('{"error":{"message":"quota"}}', { status: 429 }))),
    )
    render(<AiAnalysis id="x" prompt="盘" />)
    fireEvent.click(screen.getByText('生成解读'))
    await waitFor(() => expect(screen.getByText('好。')).toBeTruthy())
    const box = screen.getByLabelText('接着问') as HTMLTextAreaElement
    fireEvent.change(box, { target: { value: '再说说' } })
    fireEvent.click(screen.getByText('发送'))
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('额度用完了'))
    expect((screen.getByLabelText('接着问') as HTMLTextAreaElement).value).toBe('再说说')
    expect(screen.queryByText('再说说', { selector: '.ai-exchange-q' })).toBeNull()
  })

  it('in the 解读 drawer: the 白话解读 above folds by hand, and by itself once a reading starts', async () => {
    useService()
    vi.stubGlobal('fetch', vi.fn(async () => sse('好。')))
    render(
      <RightDrawer label="解读">
        <ReadingSection id="r">
          <p>白话的内容</p>
        </ReadingSection>
        <AiAnalysis id="x" prompt="盘" />
      </RightDrawer>,
    )
    const fold = () => document.querySelector<HTMLButtonElement>('.chart-reading .ai-fold')!
    const body = () => document.querySelector<HTMLElement>('.chart-reading-body')!
    expect(body().hidden).toBe(false)
    fireEvent.click(fold())
    expect(body().hidden).toBe(true)
    expect(fold().textContent).toBe('展开')
    fireEvent.click(fold())
    expect(body().hidden).toBe(false)
    fireEvent.click(screen.getByText('生成解读'))
    expect(body().hidden).toBe(true)
    await waitFor(() => expect(screen.getByText('好。')).toBeTruthy())
    // opened again by hand, it stays open while the conversation goes on
    fireEvent.click(fold())
    expect(body().hidden).toBe(false)
  })

  it('starts afresh for another chart', async () => {
    useService()
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => sse('第一张。')),
    )
    const { rerender } = render(<AiAnalysis id="x" prompt="盘一" />)
    fireEvent.click(screen.getByText('生成解读'))
    await waitFor(() => expect(screen.getByText('第一张。')).toBeTruthy())
    await act(async () => rerender(<AiAnalysis id="x" prompt="盘二" />))
    expect(screen.queryByText('第一张。')).toBeNull()
  })
})

describe('分步推演', () => {
  // 样例 A（虚构）
  const INPUT = { year: 1992, month: 3, day: 8, hour: 14, minute: 20, gender: 0 as const }
  const NOW = new Date(2026, 11, 6)
  const askFor = (): AiAsk => {
    const chart = buildBazi(INPUT)
    return {
      times: 'chart',
      today: { year: 2026, month: 12, day: 6 },
      thisYear: 2026,
      build: (f) => baziPrompt(chart, DEFAULT_SCHOOLS, NOW, f),
      steps: (f) => baziStepped(chart, INPUT, DEFAULT_SCHOOLS, f, '样例 A', NOW),
    }
  }
  /** A model that copies the opening it is told to, writes 要留意 and 能做的 when asked, and ends with a 小结 */
  const model = (bodies: { messages: { role: string; content: string }[] }[]) =>
    vi.fn(async (_url: string, init: RequestInit) => {
      const body = JSON.parse(init.body as string)
      bodies.push(body)
      const user = body.messages[body.messages.length - 1].content as string
      const lead = /第一句照抄「([^」]+?)。?」/.exec(user)?.[1] ?? ''
      const which = /只写「([^」]+)」/.exec(user)?.[1] ?? '结论'
      const parts = user.includes('「要留意：」') ? `\n要留意：${which}当心。\n能做的：${which}先做。` : ''
      return sse(`${lead}。`, `这里写${which}。${parts}\n小结：${which}写完。`)
    })

  it('shows the layers before any key, writes each in its own clean request, and reuses them', async () => {
    const ask = askFor()
    const first = render(<AiAnalysis id="x" prompt="盘" ask={ask} />)
    fireEvent.change(screen.getByLabelText('想问的问题'), { target: { value: '2027年事业怎么样？' } })
    // The chain is the program's: there before a key, with the 方向 of each layer
    await waitFor(() => expect(document.querySelector('.ai-rail')?.textContent).toContain('流年丁未'))
    expect(document.querySelector('.ai-rail')?.textContent).toContain('−− 阻力')
    first.unmount()

    useService()
    const bodies: { messages: { role: string; content: string }[] }[] = []
    vi.stubGlobal('fetch', model(bodies))
    render(<AiAnalysis id="x" prompt="盘" ask={ask} />)
    fireEvent.change(screen.getByLabelText('想问的问题'), { target: { value: '2027年事业怎么样？' } })
    fireEvent.click(screen.getByText('提问'))
    await waitFor(() => expect(document.querySelector('.ai-conclusion')?.textContent).toContain('这里写结论'))
    // 本命, 大运, 流年 and the 结论: four requests, each one user message under the rules, no tools
    expect(bodies).toHaveLength(4)
    for (const b of bodies) {
      expect(b.messages.map((m) => m.role)).toEqual(['system', 'user'])
      expect(b).not.toHaveProperty('tools')
    }
    // a layer's request has no other layer's AI text
    expect(bodies.slice(0, 3).some((b) => b.messages[1].content.includes('这里写'))).toBe(false)
    expect(document.querySelector('.ai-conclusion .verdict-badge')?.textContent).toBe('−−阻力')
    // the rail over the reading: a button per layer, each with its 方向 in words and a mark
    const rail = () => [...document.querySelectorAll<HTMLButtonElement>('.ai-steps-head button.ai-rail-step')]
    expect(rail().map((b) => b.textContent)).toEqual(['本命日主偏弱', '大运己亥+ 偏助力', '流年丁未−− 阻力'])
    // 简洁: every layer folded into the rail, the 结论 has the room
    expect(document.querySelectorAll('.ai-layer')).toHaveLength(0)
    expect(rail().map((b) => b.getAttribute('aria-expanded'))).toEqual(['false', 'false', 'false'])
    // a cell opens its layer under the rail: its 小结, 为什么, 要留意 and 能做的; the program's basis folded
    fireEvent.click(rail()[2])
    expect(document.querySelectorAll('.ai-layer')).toHaveLength(1)
    expect(rail()[2].getAttribute('aria-expanded')).toBe('true')
    const body = document.querySelector<HTMLElement>('.ai-layer')!
    expect(body.querySelector<HTMLDetailsElement>('.ai-why')!.open).toBe(true)
    expect(body.querySelector<HTMLDetailsElement>('.ai-layer-ref')!.open).toBe(false)
    expect(body.querySelector('.ai-layer-gist')?.textContent).toBe('③ 流年 丁未（2027）写完。')
    expect([...body.querySelectorAll('.ai-part > p')].map((p) => p.textContent)).toEqual(['③ 流年 丁未（2027）当心。', '③ 流年 丁未（2027）先做。'])
    expect(screen.getAllByText('已核对引用').length).toBeGreaterThanOrEqual(2)
    expect(body.querySelector('.ai-why')?.textContent).toContain('这里写③ 流年 丁未（2027）')
    // the 要留意 and 能做的 lines are not again among the reasons
    expect(body.querySelector('.ai-why')?.textContent).not.toContain('当心')
    expect(body.querySelector('.ai-layer-ref pre')?.textContent).toContain('流年 丁未')
    expect(body.querySelector('.ai-layer-sources')?.textContent).toMatch(/出处/)
    // the 小结 is in the row, not again in the reasons
    expect([...body.querySelectorAll('.ai-text, p')].some((p) => p.textContent?.startsWith('小结'))).toBe(false)
    // another cell switches to its layer; the same cell again, or 收起, folds it
    fireEvent.click(rail()[1])
    expect(document.querySelectorAll('.ai-layer')).toHaveLength(1)
    expect(document.querySelector('.ai-layer-name')?.textContent).toContain('大运')
    fireEvent.click(rail()[1])
    expect(document.querySelectorAll('.ai-layer')).toHaveLength(0)
    fireEvent.click(rail()[0])
    fireEvent.click(screen.getByText('收起', { selector: '.ai-layer .ai-fold' }))
    expect(document.querySelectorAll('.ai-layer')).toHaveLength(0)

    // The same again: every layer and the 结论 come from the 命理库, nothing is sent
    // 清除对话 says it keeps the 命理库, and after it a line links there (RFC-ai-followup §3.1)
    expect(screen.getByText('清除对话').getAttribute('title')).toContain('命理库里推过的各层还在')
    fireEvent.click(screen.getByText('清除对话'))
    const note = document.querySelector('.ai-cleared')
    expect(note?.textContent).toBe('对话已清除。推过的各层还在命理库里，可以在那里查看和删除。')
    const library = document.querySelector<HTMLDetailsElement>('.ai-library-entry')!
    expect(library.open).toBe(false)
    fireEvent.click(screen.getByText('命理库', { selector: '.ai-cleared-link' }))
    expect(library.open).toBe(true)
    // the records are still there, listed in the panel it opened
    await waitFor(() => expect(library.querySelectorAll('.ai-library-chart li').length).toBeGreaterThanOrEqual(4))
    fireEvent.change(screen.getByLabelText('想问的问题'), { target: { value: '2027年事业怎么样？' } })
    fireEvent.click(screen.getByText('提问'))
    await waitFor(() => expect(document.querySelector('.ai-conclusion')?.textContent).toContain('这里写结论'))
    expect(bodies).toHaveLength(4)
    // a new reading: the line is gone
    expect(document.querySelector('.ai-cleared')).toBeNull()
    fireEvent.click(rail()[1])
    expect(screen.getAllByText(/沿用 \d+月\d+日的推演/)).toHaveLength(1)

    // One layer again: only it is sent; the layer below is marked
    fireEvent.click(screen.getByLabelText('重推这一层'))
    await waitFor(() => expect(bodies).toHaveLength(5))
    fireEvent.click(rail()[2])
    await waitFor(() => expect(screen.getByText('上一层已重推')).toBeTruthy())
    expect(bodies[4].messages[1].content).toContain('只写「② 大运')

    // Follow-ups start from the 结论 and the summaries
    await waitFor(() => expect(screen.getByLabelText('接着问')).toBeTruthy())
    fireEvent.change(screen.getByLabelText('接着问'), { target: { value: '那几月最好？' } })
    fireEvent.click(screen.getByText('发送'))
    await waitFor(() => expect(bodies).toHaveLength(6))
    const follow = bodies[5].messages
    expect(follow.map((m) => m.role)).toEqual(['system', 'user', 'assistant', 'user'])
    expect(follow[1].content).toContain('各层的结论（程序给的摘要）')
    expect(follow[1].content).not.toContain('这是一张八字命盘')
  })

  it('starts from a starter question, and switches the 方面 by running the steps again, not by asking', async () => {
    useService()
    const bodies: { messages: { role: string; content: string }[] }[] = []
    vi.stubGlobal('fetch', model(bodies))
    render(<AiAnalysis id="x" prompt="盘" ask={askFor()} />)
    // A starter: its 方面 and time chosen, asked at once
    fireEvent.click(screen.getByText('明年事业怎么样？'))
    await waitFor(() => expect(document.querySelector('.ai-conclusion')?.textContent).toContain('这里写结论'))
    // (the layers of 2027 事业 are in the 命理库 from the test above: only what is new is sent)
    expect(bodies[bodies.length - 1].messages[1].content).toMatch(/^用户的问题：明年事业怎么样？（看事业，2027 年）/)
    const before = bodies.length
    expect(document.querySelector('.ai-exchange-q')?.textContent).toBe('明年事业怎么样？')
    expect(document.querySelector('.ai-exchange-meta')?.textContent).toMatch(/^事业 · 2027 年 · /)

    // The follow-ups: why the layer that holds back most, the best month (asked), the other 方面 (run again)
    const chips = [...document.querySelectorAll('.ai-chips .ai-chip')].map((b) => b.textContent)
    expect(chips).toEqual(['为什么流年丁未是「阻力」？', '哪个月最适合动？', '换成感情看'])
    fireEvent.click(screen.getByText('换成感情看'))
    await waitFor(() => expect(document.querySelector('.ai-exchange-q')?.textContent).toBe('感情 · 2027 年'))
    await waitFor(() => expect(document.querySelector('.ai-conclusion')?.textContent).toContain('这里写结论'))
    // the layers written again for 感情, each in a request of its own
    const again = bodies.slice(before)
    expect(again.length).toBeGreaterThanOrEqual(3)
    expect(again.every((b) => b.messages.length === 2)).toBe(true)
    expect(again.some((b) => b.messages[1].content.includes('只谈感情'))).toBe(true)
    expect(document.querySelectorAll('.ai-exchange')).toHaveLength(1)

    // A follow-up chip is a question to the AI with the conversation so far
    const n = bodies.length
    fireEvent.click(screen.getByText('哪个月最适合动？'))
    await waitFor(() => expect(bodies).toHaveLength(n + 1))
    expect(bodies[n].messages.map((m) => m.role)).toEqual(['system', 'user', 'assistant', 'user'])
    expect(bodies[n].messages[3].content).toBe('哪个月最适合动？')
  })

  it('makes the 干支 in an answer tappable, read against the 日主', async () => {
    useService()
    vi.stubGlobal('fetch', model([]))
    render(<AiAnalysis id="x" prompt="盘" ask={askFor()} />)
    fireEvent.click(screen.getByText('明年事业怎么样？'))
    await waitFor(() => expect(document.querySelector('.ai-conclusion')?.textContent).toContain('这里写结论'))
    fireEvent.click(document.querySelectorAll<HTMLButtonElement>('.ai-rail-step')[2])
    const chip = [...document.querySelectorAll<HTMLButtonElement>('.ai-why .ai-term')].find((b) => b.textContent === '丁未')!
    expect(chip).toBeTruthy()
    fireEvent.click(chip)
    expect(document.querySelector('.ai-term-pop')?.textContent).toContain('对日主癸来说，丁是偏财')
    // Escape closes it
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(document.querySelector('.ai-term-pop')).toBeNull()
  })
})
