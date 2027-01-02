// @vitest-environment happy-dom
// 问事 as a scene (oracle/OracleView, RFC-oracle-3d S1), with the three.js scene swapped for a fake:
// the page casts by itself, the scene only plays it out.
import './dom'
import { act, fireEvent, render, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { loadEnglish } from '../../i18n'
import { loadHant } from '../../lib/hant'
import { startHantDom } from '../../hantDom'
import { DEFAULT_SETTINGS, type Settings } from '../../lib/settings'
import { SettingsContext } from '../../settingsContext'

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

const { OracleView } = await import('../oracle/OracleView')

beforeEach(() => {
  vi.clearAllMocks()
  createTableScene.mockImplementation(() => scene)
  history.replaceState(null, '', '/')
})
afterEach(() => history.replaceState(null, '', '/'))

async function tossSix(container: HTMLElement) {
  const button = container.querySelector<HTMLButtonElement>('.o3-toss')!
  for (let i = 0; i < 6; i++) {
    await waitFor(() => expect(button.disabled).toBe(false))
    await act(async () => {
      fireEvent.click(button)
    })
  }
}

describe('问事 as a scene', () => {
  it('six tosses make a hexagram: the lines on the left, then the result beside the table', async () => {
    const { container } = render(<OracleView />)
    const input = container.querySelector<HTMLInputElement>('.o3-ask input')!
    fireEvent.change(input, { target: { value: '这周谈合作合不合适' } })
    await tossSix(container)
    expect(scene.toss).toHaveBeenCalledTimes(6)
    // each toss lands three coins, each with its own flight
    for (const [backs] of scene.toss.mock.calls as unknown as [boolean[], number][]) expect(backs).toHaveLength(3)
    expect(new Set((scene.toss.mock.calls as unknown as [boolean[], number][]).map((c) => c[1])).size).toBe(6)
    expect(container.querySelectorAll('.o3-rec li.on')).toHaveLength(6)
    await waitFor(() => expect(container.querySelector('.o3')!.classList.contains('done')).toBe(true))
    // the scene hears of it in an effect, which may run a moment after the class is painted
    await waitFor(() => expect(scene.showResult).toHaveBeenLastCalledWith(true))
    const panel = container.querySelector('.o3-result')!
    expect(panel.querySelector('.o3-hexname')!.textContent).toBeTruthy()
    expect(panel.querySelectorAll('.o3-pass li').length).toBeGreaterThan(0)
    expect(panel.textContent).toContain('这周谈合作合不合适')
    // the line said for each toss, read aloud
    expect(container.querySelector('.o3-say')!.textContent).toMatch(/^上爻：/)
    // the full text opens in the panel
    fireEvent.click(panel.querySelector<HTMLButtonElement>('[aria-expanded]')!)
    expect(panel.querySelector('.o3-full')).not.toBeNull()
  })

  it('still casts when WebGL cannot be had, on a dark ground with a word about it', async () => {
    createTableScene.mockImplementation(() => {
      throw new Error('no WebGL')
    })
    const { container } = render(<OracleView />)
    await waitFor(() => expect(container.querySelector('.o3')!.classList.contains('flat')).toBe(true))
    expect(container.querySelector('.o3-flat-note')).not.toBeNull()
    await tossSix(container)
    await waitFor(() => expect(container.querySelector('.o3-result .o3-hexname')).not.toBeNull())
    expect(scene.toss).not.toHaveBeenCalled()
  })

  it('drops the scene when the WebGL context is lost, and goes on', async () => {
    const { container } = render(<OracleView />)
    await waitFor(() => expect(createTableScene).toHaveBeenCalled())
    const { onLost } = createTableScene.mock.calls[0][1] as { onLost: () => void }
    act(() => onLost())
    await waitFor(() => expect(scene.dispose).toHaveBeenCalled())
    await tossSix(container)
    expect(scene.toss).not.toHaveBeenCalled()
    await waitFor(() => expect(container.querySelector('.o3-result .o3-hexname')).not.toBeNull())
  })

  it('draws the scene outside the zoomed page, so its size and drags need no correcting', async () => {
    const { container } = render(
      <div className="app">
        <main>
          <OracleView />
        </main>
      </div>,
    )
    await waitFor(() => expect(createTableScene).toHaveBeenCalled())
    const canvas = createTableScene.mock.calls[0][0] as HTMLCanvasElement
    expect(canvas.closest('.app')).toBeNull()
    expect(canvas.closest('[aria-hidden="true"]')).not.toBeNull()
    expect(container.contains(canvas)).toBe(false)
  })

  it('with ?seed= casts the same hexagram every time', async () => {
    const lines = async () => {
      const { container, unmount } = render(<OracleView />)
      await tossSix(container)
      const said = [...container.querySelectorAll('.o3-rec li .o3-val b')].map((b) => b.textContent)
      const flights = (scene.toss.mock.calls as unknown as [boolean[], number][]).map((c) => c[1])
      unmount()
      vi.clearAllMocks()
      return { said, flights }
    }
    history.replaceState(null, '', '/?seed=11')
    const a = await lines()
    const b = await lines()
    expect(a.said).toHaveLength(6)
    expect(b).toEqual(a)
  })

  it('再问一事 starts over: no lines, the coins back, the table in the middle', async () => {
    const { container, getByText } = render(<OracleView />)
    await tossSix(container)
    await waitFor(() => expect(container.querySelector('.o3')!.classList.contains('done')).toBe(true))
    fireEvent.click(getByText('再问一事'))
    expect(container.querySelectorAll('.o3-rec li.on')).toHaveLength(0)
    expect(container.querySelector('.o3')!.classList.contains('done')).toBe(false)
    expect(scene.reset).toHaveBeenCalled()
    expect(scene.showResult).toHaveBeenLastCalledWith(false)
    expect(container.querySelector('.o3-ask input')).not.toBeNull()
  })

  it('lets the scene go with the page', async () => {
    const { unmount } = render(<OracleView />)
    await waitFor(() => expect(createTableScene).toHaveBeenCalled())
    unmount()
    expect(scene.dispose).toHaveBeenCalled()
  })
})

describe('问事 as a scene in the other languages', () => {
  const inLanguage = (language: Settings['language']) => (
    <SettingsContext.Provider value={{ ...DEFAULT_SETTINGS, language }}>
      <OracleView />
    </SettingsContext.Provider>
  )

  it('marks the coins of each line with one letter in English, and says the words to a screen reader', async () => {
    await loadEnglish()
    history.replaceState(null, '', '/?seed=11')
    const { container } = render(inLanguage('en'))
    await tossSix(container)
    const coins = [...container.querySelectorAll('.o3-rec li.on .o3-coins')]
    expect(coins).toHaveLength(6)
    for (const c of coins) {
      // heads, tails would not fit the 20px coin
      expect([...c.children].map((s) => s.textContent).join('')).toMatch(/^[HT]{3}$/)
      expect(c.getAttribute('aria-label')).toMatch(/^(heads|tails) (heads|tails) (heads|tails)$/)
    }
  })

  it('turns 为主 into 繁體 with the rest of the page, keeping the words of the text as the script has them', async () => {
    await loadHant()
    history.replaceState(null, '', '/?seed=11')
    const stop = startHantDom()
    try {
      const { container } = render(inLanguage('zh-Hant'))
      await tossSix(container)
      await waitFor(() => expect(container.querySelector('.o3-pass em')).not.toBeNull())
      // seed 11 is 归妹 → 晋, three lines changing: both judgments, the 本卦's first
      await waitFor(() => expect(container.querySelector('.o3-pass em')!.textContent).toBe('爲主'))
      const words = container.querySelector('.o3-pass li p')!
      expect(words.hasAttribute('data-no-hant')).toBe(true)
      expect(words.textContent).toBe('征凶，无攸利。')
    } finally {
      stop()
    }
  })
})
