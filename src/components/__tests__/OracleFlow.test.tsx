// @vitest-environment happy-dom
// 问事 as a scene, step S2 (RFC-oracle-3d §2–3): the four ways of casting and what they record, the kept
// casts in 记录 (old ones open as before), and the 解读 drawer, with the three.js scene swapped for a fake.
import './dom'
import { act, fireEvent, render, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EN } from '../../i18n/en'
import { castFromValues } from '../../lib/oracle/yijing'
import { LOG_KEY, loadLog, type SavedCast } from '../../lib/oracle/yijingLog'
import { METHODS } from '../oracle/methods'

const scene = {
  ready: Promise.resolve(),
  toss: vi.fn(() => Promise.resolve()),
  flip: vi.fn(() => Promise.resolve()),
  settle: vi.fn(),
  showResult: vi.fn(),
  setLayout: vi.fn(),
  reset: vi.fn(),
  pause: vi.fn(),
  resume: vi.fn(),
  dispose: vi.fn(),
  // the props on the felt (RFC-oracle-lab §3.2): the coins unless 梅花 is picked
  props: vi.fn(() => ({ kind: 'coins' })),
  setProps: vi.fn(),
}
const createTableScene = vi.fn((..._args: unknown[]) => scene)
vi.mock('../oracle/scene/tableScene', () => ({
  createTableScene: (...args: unknown[]) => createTableScene(...args),
  coinProps: () => ({ kind: 'coins' }),
  rodProps: () => ({ kind: 'rods', lay: () => Promise.resolve() }),
  palmProps: () => ({ kind: 'palm', count: () => Promise.resolve() }),
  shiPanProps: () => ({ kind: 'shipan', turn: () => Promise.resolve() }),
}))

const { OracleView, backsOf } = await import('../oracle/OracleView')

const wideMedia = window.matchMedia
beforeEach(() => {
  vi.clearAllMocks()
  createTableScene.mockImplementation(() => scene)
  history.replaceState(null, '', '/')
})
afterEach(() => {
  window.matchMedia = wideMedia
  document.documentElement.className = ''
})

const ready = (container: HTMLElement) => waitFor(() => expect(container.querySelector('.o3-hint')!.textContent).not.toBe('点灯中'))
const isDone = (container: HTMLElement) => waitFor(() => expect(container.querySelector('.o3')!.classList.contains('done')).toBe(true))
const recordValues = (container: HTMLElement) =>
  [...container.querySelectorAll('.o3-rec li.on .o3-val b')].map((b) => ({ 老阴: 6, 少阳: 7, 少阴: 8, 老阳: 9 })[b.textContent as '老阴'])

async function pickWay(container: HTMLElement, label: string) {
  fireEvent.click(container.querySelector('.o3-method-btn')!)
  const overlay = container.querySelector<HTMLElement>('.o3-methods')!
  fireEvent.click(within(overlay).getByText(label))
}
async function press(button: HTMLButtonElement) {
  await waitFor(() => expect(button.disabled).toBe(false))
  await act(async () => {
    fireEvent.click(button)
  })
}
async function saveIt(container: HTMLElement) {
  await isDone(container)
  fireEvent.click(within(container.querySelector<HTMLElement>('.o3-result')!).getByText('保存这一卦'))
  expect(within(container.querySelector<HTMLElement>('.o3-result')!).getByText('已保存')).toBeTruthy()
  return loadLog().at(-1)!
}

describe('问事 as a scene: the ways of casting', () => {
  it('has every way in English, as the overlay shows them through t()', () => {
    for (const m of METHODS) for (const text of [m.short, m.note]) expect(EN[text], text).toBeTruthy()
  })

  it('页面掷, the default: six tosses, kept as coins with the values recorded', async () => {
    const { container } = render(<OracleView />)
    await ready(container)
    expect(container.querySelector('.o3-method-btn')!.textContent).toContain('页面掷')
    for (let i = 0; i < 6; i++) await press(container.querySelector<HTMLButtonElement>('.o3-toss')!)
    expect(scene.toss).toHaveBeenCalledTimes(6)
    const values = recordValues(container)
    const kept = await saveIt(container)
    expect(kept.method).toBe('coins')
    expect(kept.values).toEqual(values)
  })

  it('手里掷: each count of 背 turns the table’s coins over to show it, and is kept as coinsByHand', async () => {
    const { container } = render(<OracleView />)
    await ready(container)
    await pickWay(container, '手里掷')
    expect(container.querySelector('.o3-toss')).toBeNull()
    const counts = [3, 0, 1, 2, 3, 0]
    for (const n of counts) await press(within(container.querySelector<HTMLElement>('.o3-backs')!).getByText(String(n)) as HTMLButtonElement)
    expect(scene.toss).not.toHaveBeenCalled()
    expect(scene.flip).toHaveBeenCalledTimes(6)
    ;(scene.flip.mock.calls as unknown as [boolean[], number][]).forEach(([backs], i) => expect(backs.filter(Boolean)).toHaveLength(counts[i]))
    // the record shows the coins as the hand's showed them
    expect([...container.querySelectorAll('.o3-rec li')].map((li) => li.querySelectorAll('.o3-coins span.b').length)).toEqual(counts)
    expect(recordValues(container)).toEqual([9, 6, 7, 8, 9, 6])
    const kept = await saveIt(container)
    expect(kept).toMatchObject({ method: 'coinsByHand', values: [9, 6, 7, 8, 9, 6] })
  })

  it('揲蓍: no toss, each line notes its three changes, kept as yarrow', async () => {
    const { container } = render(<OracleView />)
    await ready(container)
    await pickWay(container, '揲蓍')
    const button = container.querySelector<HTMLButtonElement>('.o3-toss')!
    expect(button.textContent).toBe('揲')
    for (let i = 0; i < 6; i++) await press(button)
    expect(scene.toss).not.toHaveBeenCalled()
    const stalks = [...container.querySelectorAll('.o3-stalks')]
    expect(stalks).toHaveLength(6)
    for (const s of stalks) expect(s.textContent).toMatch(/^三变去 \d+、\d+、\d+ 根$/)
    const values = recordValues(container)
    expect(values.every((v) => v >= 6 && v <= 9)).toBe(true)
    const kept = await saveIt(container)
    expect(kept).toMatchObject({ method: 'yarrow', values })
  })

  it('输入六个数: the record full at once, the coins laid as the 上爻 fell, kept as entered', async () => {
    const { container } = render(<OracleView />)
    await ready(container)
    await pickWay(container, '输入六个数')
    const input = container.querySelector<HTMLInputElement>('.o3-enter input')!
    const submit = container.querySelector<HTMLButtonElement>('.o3-enter button')!
    fireEvent.change(input, { target: { value: '7 8 9 5 6 8' } })
    expect(submit.disabled).toBe(true)
    fireEvent.change(input, { target: { value: '7 8 9 7 6 8' } })
    await press(submit)
    expect(recordValues(container)).toEqual([7, 8, 9, 7, 6, 8])
    // 上爻 8: two 背
    expect((scene.settle.mock.calls.at(-1) as unknown as [boolean[]])[0].filter(Boolean)).toHaveLength(2)
    const kept = await saveIt(container)
    expect(kept).toMatchObject({ method: 'entered', values: [7, 8, 9, 7, 6, 8] })
  })

  it('asks before a change of way clears the lines cast', async () => {
    const { container, getByText } = render(<OracleView />)
    await ready(container)
    await press(container.querySelector<HTMLButtonElement>('.o3-toss')!)
    await press(container.querySelector<HTMLButtonElement>('.o3-toss')!)
    await pickWay(container, '手里掷')
    expect(container.querySelector('.o3-switch')!.textContent).toContain('换方式会清掉已起的 2 爻。')
    fireEvent.click(getByText('不换'))
    expect(container.querySelectorAll('.o3-rec li.on')).toHaveLength(2)
    expect(container.querySelector('.o3-method-btn')!.textContent).toContain('页面掷')
    fireEvent.click(within(container.querySelector<HTMLElement>('.o3-methods')!).getByText('手里掷'))
    fireEvent.click(getByText('换成手里掷'))
    expect(container.querySelectorAll('.o3-rec li.on')).toHaveLength(0)
    expect(container.querySelector('.o3-methods')).toBeNull()
    expect(container.querySelector('.o3-method-btn')!.textContent).toContain('手里掷')
    expect(scene.reset).toHaveBeenCalled()
  })

  it('重来 halfway clears the lines and keeps the way', async () => {
    const { container, getByText } = render(<OracleView />)
    await ready(container)
    await pickWay(container, '揲蓍')
    await press(container.querySelector<HTMLButtonElement>('.o3-toss')!)
    fireEvent.click(getByText('重来'))
    expect(container.querySelectorAll('.o3-rec li.on')).toHaveLength(0)
    expect(container.querySelector('.o3-toss')!.textContent).toBe('揲')
  })

  it('lays out any count of 背 on three coins', () => {
    for (let n = 0; n <= 3; n++) for (let turn = 0; turn < 6; turn++) expect(backsOf(n, turn).filter(Boolean)).toHaveLength(n)
  })
})

const old = (i: number, method: SavedCast['method'], values: number[], note = ''): SavedCast => ({
  id: `old${i}`,
  at: Date.UTC(2026, 10, i, 12),
  question: `旧问 ${i}`,
  method,
  values,
  note,
})

describe('问事 as a scene: 记录', () => {
  const kept = [old(1, 'coins', [7, 8, 9, 6, 7, 8]), old(2, 'coinsByHand', [8, 8, 8, 8, 8, 8], '后来成了'), old(3, 'yarrow', [9, 9, 9, 9, 9, 9]), old(4, 'entered', [6, 7, 8, 9, 7, 8])]

  it('opens a kept cast of any way, as the 2D page (before S5) wrote it, laid out as the result without a toss', async () => {
    localStorage.setItem(LOG_KEY, JSON.stringify(kept))
    const { container } = render(<OracleView />)
    await ready(container)
    const button = container.querySelector<HTMLButtonElement>('.o3-records-btn')!
    expect(button.querySelector('.o3-count')!.textContent).toBe('4')
    const panel = container.querySelector<HTMLElement>('.o3-records')!
    expect(panel.inert).toBe(true)
    fireEvent.click(button)
    expect(panel.classList.contains('open')).toBe(true)
    expect(panel.querySelectorAll('.oracle-saved li')).toHaveLength(4)
    for (const c of kept) {
      fireEvent.click(within(panel).getByText(c.question).closest('button')!)
      expect(panel.classList.contains('open')).toBe(false)
      await isDone(container)
      expect(recordValues(container)).toEqual(c.values)
      const result = container.querySelector<HTMLElement>('.o3-result')!
      expect(result.querySelector('.o3-hexfull')!.textContent).toContain(`第 ${castFromValues(c.values).ben.number} 卦`)
      expect(result.querySelector('.o3-res-kept')!.textContent).toMatch(/^保存于 \d{4}-\d{2}-\d{2}$/)
      expect(result.textContent).toContain(c.question)
      expect(within(result).queryByText('保存这一卦')).toBeNull()
      expect(within(result).getByText('起新的一卦')).toBeTruthy()
      fireEvent.click(button)
    }
    expect(scene.toss).not.toHaveBeenCalled()
    expect(scene.settle).toHaveBeenCalledTimes(4)
    // a 揲蓍 cast has no coins to show in the record
    expect(container.querySelectorAll('.o3-rec .o3-coins span')).toHaveLength(0)
    // 起新的一卦 back to the start
    fireEvent.click(container.querySelector('.o3-records-close')!)
    fireEvent.click(within(container.querySelector<HTMLElement>('.o3-result')!).getByText('起新的一卦'))
    expect(container.querySelector('.o3')!.classList.contains('done')).toBe(false)
    expect(container.querySelector('.o3-ask input')).not.toBeNull()
  })

  it('keeps notes and deletes, and a deleted cast that was open goes', async () => {
    localStorage.setItem(LOG_KEY, JSON.stringify(kept.slice(0, 2)))
    const { container } = render(<OracleView />)
    await ready(container)
    fireEvent.click(container.querySelector('.o3-records-btn')!)
    const panel = container.querySelector<HTMLElement>('.o3-records')!
    const note = within(panel).getAllByPlaceholderText('后来怎样')[1] as HTMLInputElement
    fireEvent.blur(note, { target: { value: '没谈成' } })
    expect(loadLog().find((c) => c.id === 'old1')!.note).toBe('没谈成')
    fireEvent.click(within(panel).getByText('旧问 1').closest('button')!)
    await isDone(container)
    fireEvent.click(container.querySelector('.o3-records-btn')!)
    const row = within(panel).getByText('旧问 1').closest('li')!
    fireEvent.click(within(row).getByLabelText('删除'))
    expect(loadLog().map((c) => c.id)).toEqual(['old2'])
    expect(container.querySelector('.o3')!.classList.contains('done')).toBe(false)
    expect(container.querySelector('.o3-records-btn .o3-count')!.textContent).toBe('1')
  })

  it('folds on Escape, the focus back on 记录', async () => {
    const { container } = render(<OracleView />)
    await ready(container)
    const button = container.querySelector<HTMLButtonElement>('.o3-records-btn')!
    fireEvent.click(button)
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(container.querySelector('.o3-records')!.classList.contains('open')).toBe(false)
    expect(document.activeElement).toBe(button)
  })
})

describe('问事 as a scene: 解读', () => {
  async function castSix(container: HTMLElement) {
    await ready(container)
    for (let i = 0; i < 6; i++) await press(container.querySelector<HTMLButtonElement>('.o3-toss')!)
    await isDone(container)
  }
  const drawer = () => document.querySelector('.right-drawer')!

  it('请 AI 解读 opens the drawer with the reading rule; beside the page at half width the scene goes on', async () => {
    const { container } = render(<OracleView />)
    await castSix(container)
    expect(drawer().classList.contains('open')).toBe(false)
    fireEvent.click(within(container.querySelector<HTMLElement>('.o3-result')!).getByText('请 AI 解读'))
    expect(drawer().classList.contains('open')).toBe(true)
    expect(drawer().textContent).toContain('读卦规则')
    expect(document.documentElement.classList.contains('right-open')).toBe(true)
    expect(scene.pause).not.toHaveBeenCalled()
    // full width covers the scene: it stops; back to half, it draws again
    fireEvent.click(drawer().querySelector('.right-drawer-width')!)
    expect(scene.pause).toHaveBeenCalledTimes(1)
    fireEvent.click(drawer().querySelector('.right-drawer-width')!)
    expect(scene.resume).toHaveBeenCalled()
    expect(scene.pause).toHaveBeenCalledTimes(1)
  })

  it('stops drawing while the drawer lies over the page on a narrower window, and draws again once folded', async () => {
    window.matchMedia = ((q: string) => ({ ...wideMedia(q), matches: /prefers-reduced-motion: reduce/.test(q) })) as typeof window.matchMedia
    const { container } = render(<OracleView />)
    await castSix(container)
    fireEvent.click(within(container.querySelector<HTMLElement>('.o3-result')!).getByText('请 AI 解读'))
    expect(scene.pause).toHaveBeenCalledTimes(1)
    scene.resume.mockClear()
    fireEvent.click(drawer().querySelector('.right-drawer-close')!)
    expect(scene.resume).toHaveBeenCalledTimes(1)
  })

  it('says what the drawer is for before a cast', async () => {
    const { container } = render(<OracleView />)
    await ready(container)
    expect(drawer().textContent).toContain('起好一卦后')
  })
})

describe('问事 as a scene: 梅花 (RFC-oracle-lab §3.1)', () => {
  afterEach(() => localStorage.removeItem('chroniq.oracleSystem'))

  async function pickSystem(container: HTMLElement, label: string) {
    fireEvent.click(container.querySelector('.o3-system-btn')!)
    fireEvent.click(within(container.querySelector<HTMLElement>('.o3-methods')!).getByText(label))
  }

  it('swaps the coins for the rods, casts by numbers, and shows the three hexagrams with numbered findings', async () => {
    localStorage.setItem(LOG_KEY, '[]')
    const { container } = render(<OracleView />)
    await ready(container)
    await pickSystem(container, '梅花')
    expect(scene.setProps).toHaveBeenCalledWith(expect.objectContaining({ kind: 'rods' }))
    expect(localStorage.getItem('chroniq.oracleSystem')).toBe('meihua')
    expect(container.querySelector('.o3-rec')).toBeNull()
    await pickWay(container, '报数起卦')
    scene.props.mockReturnValue({ kind: 'rods', lay: vi.fn(() => Promise.resolve()) } as never)
    fireEvent.change(container.querySelector('.o3-mh-nums')!, { target: { value: '7 8 3' } })
    await press(container.querySelector<HTMLButtonElement>('.o3-mh-in .o3-toss')!)
    await isDone(container)
    const panel = container.querySelector('.o3-result')!
    expect(panel.textContent).toContain('剝') // hexagram names are terms, 繁體 by default
    expect(panel.textContent).toContain('艮')
    expect(panel.textContent).toMatch(/MH-TY-0\d/)
    expect(panel.textContent).toContain('何方')
    // nothing went into the 周易 records
    expect(loadLog()).toEqual([])
    scene.props.mockReturnValue({ kind: 'coins' } as never)
  })

  it('记入占验: the guess first, then locked into 占验记录, filled in afterwards and counted', async () => {
    localStorage.removeItem('chroniq.oracleLog.v1')
    const { container } = render(<OracleView />)
    await ready(container)
    await pickSystem(container, '梅花')
    await pickWay(container, '报数起卦')
    fireEvent.change(container.querySelector('.o3-mh-nums')!, { target: { value: '7 8 3' } })
    await press(container.querySelector<HTMLButtonElement>('.o3-mh-in .o3-toss')!)
    await isDone(container)
    const panel = container.querySelector<HTMLElement>('.o3-result')!
    fireEvent.click(within(panel).getByText('记入占验'))
    const lock = within(panel).getByText('锁定') as HTMLButtonElement
    expect(lock.disabled).toBe(true)
    fireEvent.change(panel.querySelector('.o3-mh-lock input')!, { target: { value: '下午去公司' } })
    await act(async () => {
      fireEvent.click(lock)
    })
    await waitFor(() => expect(within(panel).getByText('已记入占验')).toBeTruthy())
    const saved = JSON.parse(localStorage.getItem('chroniq.oracleLog.v1')!)
    expect(saved.entries).toHaveLength(1)
    expect(saved.entries[0].locked).toMatchObject({ guess: '下午去公司', system: 'meihua' })
    expect(container.querySelector('.o3-records-btn .o3-count')!.textContent).toBe('1')

    fireEvent.click(container.querySelector('.o3-records-btn')!)
    const records = container.querySelector<HTMLElement>('#o3-records')!
    expect(within(records).getByRole('tab', { name: '占验记录' }).getAttribute('aria-selected')).toBe('true')
    fireEvent.click(within(records).getByText('回填结果'))
    fireEvent.change(records.querySelector('.oracle-outcome input[type="time"]')!, { target: { value: '14:10' } })
    await act(async () => {
      fireEvent.click(within(records).getByText('保存结果'))
    })
    expect(records.querySelector('.oracle-stats')!.textContent).toContain('时辰：命中 1 / 1')
    // opening it lays it out again, without a lock button
    fireEvent.click(records.querySelector('.oracle-saved-open')!)
    await isDone(container)
    expect(within(panel).queryByText('记入占验')).toBeNull()
    expect(panel.textContent).toContain('记于')
    localStorage.removeItem('chroniq.oracleLog.v1')
  })

  it('小六壬: the board instead of the coins, three numbers counted, the palace and its findings', async () => {
    const { container } = render(<OracleView />)
    await ready(container)
    await pickSystem(container, '小六壬')
    expect(scene.setProps).toHaveBeenCalledWith(expect.objectContaining({ kind: 'palm' }))
    expect(container.querySelector('.o3-rec')).toBeNull()
    expect(container.querySelector('.o3-mh-in select')).toBeNull()
    await pickWay(container, '报三个数')
    scene.props.mockReturnValue({ kind: 'palm', count: vi.fn(() => Promise.resolve()) } as never)
    fireEvent.change(container.querySelector('.o3-mh-nums')!, { target: { value: '3 5 7' } })
    await press(container.querySelector<HTMLButtonElement>('.o3-mh-in .o3-toss')!)
    await isDone(container)
    const panel = container.querySelector('.o3-result')!
    // 3 → 速喜, +4 → 大安, +6 → 大安
    expect(panel.querySelector('.o3-xl-palace')!.textContent).toContain('大安')
    expect(panel.textContent).toContain('XL-SH-01')
    expect(panel.textContent).toContain('XL-XR-01')
    scene.props.mockReturnValue({ kind: 'coins' } as never)
  })

  it('六壬: the 式盤 turned, the 課名, 三傳 and 四課 shown', async () => {
    const { container } = render(<OracleView />)
    await ready(container)
    await pickSystem(container, '六壬')
    expect(scene.setProps).toHaveBeenCalledWith(expect.objectContaining({ kind: 'shipan' }))
    expect(container.querySelector('.o3-mh-nums')).toBeNull()
    const turn = vi.fn(() => Promise.resolve())
    scene.props.mockReturnValue({ kind: 'shipan', turn } as never)
    fireEvent.change(container.querySelector('.o3-mh-in input[type="datetime-local"]')!, { target: { value: '2025-01-16T16:00' } })
    await press(container.querySelector<HTMLButtonElement>('.o3-mh-in .o3-toss')!)
    await isDone(container)
    expect(turn).toHaveBeenCalled()
    const panel = container.querySelector('.o3-result')!
    expect(panel.querySelectorAll('.o3-lr-chain li')).toHaveLength(3)
    expect(panel.querySelectorAll('.o3-lr-lessons tr')).toHaveLength(3)
    // 行人去向 (the default type): the candidates line and the timing rules
    expect(panel.querySelector('.o3-mh-cands')!.textContent).toContain('何时')
    expect(panel.textContent).toContain('LR-YQ-01')
    scene.props.mockReturnValue({ kind: 'coins' } as never)
  })

  it('六壬 记入占验: locked as 六壬, opened again from the records with the 式盘 settled', async () => {
    localStorage.removeItem('chroniq.oracleLog.v1')
    const { container } = render(<OracleView />)
    await ready(container)
    await pickSystem(container, '六壬')
    scene.props.mockReturnValue({ kind: 'shipan', turn: vi.fn(() => Promise.resolve()) } as never)
    fireEvent.change(container.querySelector('.o3-mh-in input[type="datetime-local"]')!, { target: { value: '2025-01-01T01:00' } })
    await press(container.querySelector<HTMLButtonElement>('.o3-mh-in .o3-toss')!)
    await isDone(container)
    const panel = container.querySelector<HTMLElement>('.o3-result')!
    fireEvent.click(within(panel).getByText('记入占验'))
    fireEvent.change(panel.querySelector('.o3-mh-lock input')!, { target: { value: '午后回来' } })
    await act(async () => {
      fireEvent.click(within(panel).getByText('锁定'))
    })
    await waitFor(() => expect(within(panel).getByText('已记入占验')).toBeTruthy())
    const saved = JSON.parse(localStorage.getItem('chroniq.oracleLog.v1')!)
    expect(saved.entries[0].locked).toMatchObject({ system: 'liuren', guess: '午后回来', input: { method: 'time', at: { year: 2025, month: 1, day: 1, hour: 1 } } })
    const settle = vi.fn()
    scene.props.mockReturnValue({ kind: 'shipan', settle } as never)
    fireEvent.click(container.querySelector('.o3-records-btn')!)
    const records = container.querySelector<HTMLElement>('#o3-records')!
    expect(records.querySelector('.oracle-saved-open strong')!.textContent).toMatch(/六壬 · 自任 → 申寅巳/)
    fireEvent.click(records.querySelector('.oracle-saved-open')!)
    await isDone(container)
    expect(settle).toHaveBeenCalled()
    expect(within(panel).queryByText('记入占验')).toBeNull()
    expect(panel.textContent).toContain('记于')
    localStorage.removeItem('chroniq.oracleLog.v1')
    scene.props.mockReturnValue({ kind: 'coins' } as never)
  })

  it('says what is wrong with the numbers, and comes back as 周易', async () => {
    const { container } = render(<OracleView />)
    await ready(container)
    await pickSystem(container, '梅花')
    await pickWay(container, '报数起卦')
    fireEvent.change(container.querySelector('.o3-mh-nums')!, { target: { value: '0' } })
    await press(container.querySelector<HTMLButtonElement>('.o3-mh-in .o3-toss')!)
    expect(container.querySelector('.o3-say')!.textContent).toBe('报一到三个正整数')
    expect(container.querySelector('.o3')!.classList.contains('done')).toBe(false)
    await pickSystem(container, '周易')
    expect(localStorage.getItem('chroniq.oracleSystem')).toBe('yijing')
    expect(container.querySelector('.o3-rec')).not.toBeNull()
  })
})
