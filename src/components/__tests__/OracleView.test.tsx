// @vitest-environment happy-dom
import './dom'
import { act, fireEvent, render, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { startHantDom } from '../../hantDom'
import { loadHant } from '../../lib/hant'
import { DEFAULT_SETTINGS } from '../../lib/settings'
import { SettingsContext } from '../../settingsContext'
import { exportCasts } from '../../lib/oracle/yijingBackup'
import { LOG_KEY, loadLog, type SavedCast } from '../../lib/oracle/yijingLog'
import { OracleView as OracleView2D } from '../OracleView'

// The 3D table (RFC-oracle-3d S2) has the same list in its 记录 panel (oracle/SavedCasts): the import runs
// the same on both pages. Its scene is a fake here.
const scene = { ready: Promise.resolve(), toss: vi.fn(), flip: vi.fn(), settle: vi.fn(), showResult: vi.fn(), setLayout: vi.fn(), reset: vi.fn(), pause: vi.fn(), resume: vi.fn(), dispose: vi.fn() }
vi.mock('../oracle/scene/tableScene', () => ({ createTableScene: () => scene }))
const { OracleView: OracleView3D } = await import('../oracle/OracleView')

const cast = (i: number, note = ''): SavedCast => ({
  id: `c${i}`,
  at: Date.UTC(2026, 10, i),
  question: `问 ${i}`,
  method: 'coins',
  values: [7, 8, 9, 6, 7, 8],
  note,
})

async function choose(container: HTMLElement, text: string) {
  const input = container.querySelector<HTMLInputElement>('.oracle-backup input[type=file]')!
  Object.defineProperty(input, 'files', { value: [new File([text], 'casts.json', { type: 'application/json' })], configurable: true })
  await act(async () => {
    fireEvent.change(input)
  })
}

beforeEach(() => localStorage.clear())

describe.each([
  ['the 2D page', OracleView2D],
  ['the 3D table', OracleView3D],
])('问事: import of saved casts, on %s', (_, OracleView) => {
  it('shows the plan first and writes only on 确定导入', async () => {
    localStorage.setItem(LOG_KEY, JSON.stringify([cast(1)]))
    const { container, getByText } = render(<OracleView />)
    await choose(container, JSON.stringify(exportCasts([cast(1, '后来成了'), cast(2), { id: 'bad' } as unknown as SavedCast])))
    const plan = await waitFor(() => container.querySelector('.oracle-import-plan')!)
    expect(plan.textContent).toContain('会新加 1 卦，1 卦已经有了（跳过）。')
    expect(plan.textContent).toContain('其中 1 卦这里没写备注，用文件里的补上。')
    expect(plan.textContent).toContain('格式不对、不导入的：1 条。')
    // Nothing written yet
    expect(loadLog()).toHaveLength(1)
    expect(container.querySelectorAll('.oracle-saved li')).toHaveLength(1)

    fireEvent.click(getByText('确定导入'))
    expect(container.querySelector('.oracle-import-plan')).toBeNull()
    expect(container.querySelector('.oracle-backup-note')!.textContent).toBe('已导入 1 卦。')
    expect(loadLog().map((c) => [c.id, c.note])).toEqual([
      ['c1', '后来成了'],
      ['c2', ''],
    ])
    expect(container.querySelectorAll('.oracle-saved li')).toHaveLength(2)
  })

  it('cancel leaves everything as it was', async () => {
    const { container, getByText } = render(<OracleView />)
    expect(container.querySelector('.oracle-saved')!.textContent).toContain('还没有保存的卦')
    await choose(container, JSON.stringify(exportCasts([cast(1)])))
    await waitFor(() => expect(container.querySelector('.oracle-import-plan')).not.toBeNull())
    fireEvent.click(getByText('取消'))
    expect(container.querySelector('.oracle-import-plan')).toBeNull()
    expect(loadLog()).toEqual([])
  })

  it('names what the cap would remove', async () => {
    localStorage.setItem(LOG_KEY, JSON.stringify(Array.from({ length: 199 }, (_, i) => cast(i + 10))))
    const { container } = render(<OracleView />)
    await choose(container, JSON.stringify(exportCasts([cast(300), cast(301), cast(302)])))
    const warn = await waitFor(() => container.querySelector('.oracle-import-warn')!)
    expect(warn.textContent).toContain('最早的 2 卦')
  })

  it('says why a file is refused', async () => {
    const { container } = render(<OracleView />)
    await choose(container, '{"kind":"chroniq-charts","charts":[]}')
    await waitFor(() => expect(container.querySelector('.oracle-backup-note')!.textContent).toBe('这不是问事页导出的记录文件。'))
    await choose(container, 'not json')
    await waitFor(() => expect(container.querySelector('.oracle-backup-note')!.textContent).toBe('读不了这个文件：不是 JSON。'))
    expect(container.querySelector('.oracle-import-plan')).toBeNull()
  })
})

describe('问事 in 繁體, on the 2D page', () => {
  it('turns 为主 with the rest of the page, keeping the words of the text as the script has them', async () => {
    await loadHant()
    // 九二 and 六四 change: both lines are read, the upper one first
    localStorage.setItem(LOG_KEY, JSON.stringify([{ ...cast(1), values: [7, 9, 8, 6, 7, 8] }]))
    const stop = startHantDom()
    try {
      const { container } = render(
        <SettingsContext.Provider value={{ ...DEFAULT_SETTINGS, language: 'zh-Hant' }}>
          <OracleView2D />
        </SettingsContext.Provider>,
      )
      fireEvent.click(container.querySelector<HTMLButtonElement>('.oracle-saved-open')!)
      await waitFor(() => expect(container.querySelector('.oracle-passages em')!.textContent).toBe('爲主'))
      for (const q of container.querySelectorAll('.oracle-passages q')) expect(q.hasAttribute('data-no-hant')).toBe(true)
    } finally {
      stop()
    }
  })
})

