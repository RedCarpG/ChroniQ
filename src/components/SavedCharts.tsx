import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useCalendarChart, useSavedCharts } from './chartStore'
import type { BaziInput } from '../lib/bazi'
import { chartsBackup, mergeCharts, readBackup, sameInput, upsertChart } from '../lib/savedCharts'
import { translate, type Lang } from '../i18n'
import { useSettings, useT } from '../settingsContext'
import { useDismiss } from './useDismiss'
import { TitleMark } from './Logo'

/** id of the spot under the 命盘 tab where a page can portal its own tabs. */
export const DRAWER_RAIL_SLOT = 'drawer-rail-slot'
/** id of the drawer's panel for a page's own tab (DrawerPageTab) */
const DRAWER_PAGE_PANEL = 'drawer-page-panel'
/** id of the spot at the top of the 命盘 panel where a 命理 page puts its birth form (天书, DrawerBirth) */
const DRAWER_BIRTH_SLOT = 'drawer-birth-slot'

// Which of the drawer's tabs is open, if any: its own 命盘, or the page's (shared with DrawerPageTab)
type DrawerTab = 'charts' | 'page' | null
let openTab: DrawerTab = null
const listeners = new Set<() => void>()
const setOpenTab = (next: DrawerTab | ((tab: DrawerTab) => DrawerTab)) => {
  openTab = typeof next === 'function' ? next(openTab) : next
  listeners.forEach((l) => l())
}
/** Opens the drawer on its 命盘 tab: the birth (天书) and the saved charts */
export const openChartsDrawer = () => setOpenTab('charts')
/** Shuts the drawer: Back leads to another page, which it would cover */
export const closeDrawer = () => setOpenTab(null)
function useOpenTab() {
  const tab = useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => openTab,
  )
  return [tab, setOpenTab] as const
}

/**
 * A page's own tab in the left drawer, under 命盘 (the calendar's 显示): its handle goes in the
 * rail, its contents in the drawer's panel, which slides out as for 命盘.
 */
export function DrawerPageTab({ label, title, count, children }: { label: string; title: string; count: number; children: ReactNode }) {
  const t = useT()
  const [tab, setTab] = useOpenTab()
  const [slots, setSlots] = useState<{ rail: HTMLElement; panel: HTMLElement } | null>(null)
  useEffect(() => {
    const rail = document.getElementById(DRAWER_RAIL_SLOT)
    const panel = document.getElementById(DRAWER_PAGE_PANEL)
    if (rail && panel) setSlots({ rail, panel })
    // Leaving the page closes its tab
    return () => setTab((open) => (open === 'page' ? null : open))
  }, [setTab])
  if (!slots) return null
  return (
    <>
      {createPortal(
        <button
          type="button"
          className="drawer-handle quiet"
          aria-expanded={tab === 'page'}
          aria-controls={DRAWER_PAGE_PANEL}
          title={title}
          onClick={() => setTab(tab === 'page' ? null : 'page')}
        >
          <span className="drawer-handle-text">{label}</span>
          {count > 0 && <span className="drawer-count">{count}</span>}
        </button>,
        slots.rail,
      )}
      {createPortal(
        <>
          <div className="drawer-head">
            <h3>
              <TitleMark />
              {title}
            </h3>
            <button type="button" className="chip-x" aria-label={t('收起')} onClick={() => setTab(null)}>
              ×
            </button>
          </div>
          {children}
        </>,
        slots.panel,
      )}
    </>
  )
}

/**
 * A 命理 page's birth form, in the 命盘 drawer rather than over the page (天书, where the chart is the
 * scene): the birth is chosen where the charts are kept, above them.
 */
export function DrawerBirth({ children }: { children: ReactNode }) {
  const t = useT()
  const [slot, setSlot] = useState<HTMLElement | null>(null)
  useEffect(() => setSlot(document.getElementById(DRAWER_BIRTH_SLOT)), [])
  if (!slot) return null
  return createPortal(
    <>
      <h4 className="drawer-sub">{t('出生信息')}</h4>
      {children}
    </>,
    slot,
  )
}

/**
 * Saved charts in a drawer on the left edge of the screen. Closed, only a
 * slim 命盘 tab shows; open, the panel slides over the page (nothing below
 * moves). Loading a chart closes it again, and makes it the one whose dates the
 * calendar shows; on the calendar page, choosing the chosen one again lets it go.
 */
export function SavedChartsDrawer({
  input,
  onLoad,
  canSave = true,
  calendar = false,
  charts: withCharts = true,
}: {
  input: BaziInput
  onLoad: (input: BaziInput) => void
  /** Whether there is a chart to save: not before a birth has been given (BirthAsk) */
  canSave?: boolean
  /** On the calendar page: the chart picked out is the one the calendar shows */
  calendar?: boolean
  /** Whether it holds the saved charts (not on the 天象 page, where it holds only the page's own tab) */
  charts?: boolean
}) {
  const t = useT()
  const { language } = useSettings()
  const [charts, update] = useSavedCharts()
  const [chosen, choose] = useCalendarChart()
  const active = charts.find((c) => sameInput(c.input, input))
  const on = calendar ? charts.find((c) => c.id === chosen) : active
  const [name, setName] = useState('')
  const [tab, setTab] = useOpenTab()
  const open = tab !== null
  const ref = useRef<HTMLDivElement>(null)
  const close = useCallback(() => setTab(null), [setTab])
  useDismiss(ref, open, close)

  // A backup of the saved charts: a file to keep, or to bring them into another browser
  const [backupNote, setBackupNote] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const exportBackup = () => {
    const d = new Date()
    const url = URL.createObjectURL(new Blob([chartsBackup(charts, d)], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `星曆-命盘备份-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
    setBackupNote(t('已导出 {n} 张命盘', { n: charts.length }))
  }
  const importBackup = async (file: File) => {
    const found = readBackup(await file.text())
    if (!found) return setBackupNote(t('这不是星曆的命盘备份文件'))
    const merged = mergeCharts(charts, found)
    update(merged.charts)
    setBackupNote(t('导入 {added} 张，跳过 {skipped} 张已有的', { added: merged.added, skipped: merged.skipped }))
  }

  const save = () => {
    const finalName = name.trim() || active?.name || t('命盘{n}', { n: charts.length + 1 })
    update(upsertChart(charts, finalName, input))
    setName('')
  }

  return (
    <div className={`drawer${open ? ' open' : ''}${withCharts ? '' : ' bare'}`} ref={ref}>
      <aside className="drawer-panel" inert={!open}>
        <div id="saved-charts" className="drawer-section" aria-label={t('已保存的命盘')} hidden={tab === 'page' || !withCharts}>
        <div className="drawer-head">
          <h3>
            <TitleMark />
            {t('已保存的命盘')}
          </h3>
          <button type="button" className="chip-x" aria-label={t('收起')} onClick={close}>
            ×
          </button>
        </div>
        {/* A 命理 page's birth form, in 天书 (DrawerBirth) */}
        <div id={DRAWER_BIRTH_SLOT} className="drawer-birth" />
        {canSave && (
        <form
          className="saved-form"
          onSubmit={(e) => {
            e.preventDefault()
            save()
          }}
        >
          <input
            aria-label={t('命盘名称')}
            placeholder={active ? t('已保存为「{name}」', { name: active.name }) : t('为当前命盘命名（可选）')}
            maxLength={20}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <button type="submit" className="ghost">
            {name.trim() && charts.some((c) => c.name === name.trim()) ? t('更新') : t('保存')}
          </button>
        </form>
        )}
        {charts.length > 0 ? (
          <ul className="saved-list">
            {charts.map((c) => (
              <li key={c.id} className={c === on ? 'on' : undefined}>
                <button
                  type="button"
                  className="saved-item"
                  title={calendar ? (c === on ? t('再点一次，日历上不再显示这张命盘') : t('在日历上显示这张命盘的日子')) : undefined}
                  aria-pressed={calendar ? c === on : undefined}
                  onClick={() => {
                    onLoad(c.input)
                    choose(calendar && c === on ? null : c.id)
                    // With the birth form in it (天书), the drawer stays: the chart loaded is there to change
                    if (!document.getElementById(DRAWER_BIRTH_SLOT)?.childElementCount) close()
                  }}
                >
                  <span className="saved-name">{c.name}</span>
                  <small className="muted">{describe(c.input, language)}</small>
                </button>
                <button
                  type="button"
                  className="chip-x"
                  aria-label={t('删除{name}', { name: c.name })}
                  onClick={() => {
                    update(charts.filter((x) => x !== c))
                    if (c.id === chosen) choose(null)
                  }}
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted saved-empty">{canSave ? t('还没有保存的命盘。填好出生信息后，在上面命名并保存。') : t('还没有保存的命盘。先在八字页填好出生信息，再来保存。')}</p>
        )}
        <small className="muted">{t('命盘只保存在本机浏览器中，不会上传。清除浏览器数据或换设备前，可以先导出备份。')}</small>
        <div className="saved-backup">
          <button type="button" className="ghost" disabled={charts.length === 0} onClick={exportBackup}>
            {t('导出备份')}
          </button>
          <button type="button" className="ghost" onClick={() => fileRef.current?.click()}>
            {t('导入备份')}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (file) importBackup(file)
            }}
          />
        </div>
        {backupNote && (
          <small className="saved-backup-note" role="status">
            {backupNote}
          </small>
        )}
        </div>
        {/* A page's own tab shows here (DrawerPageTab) */}
        <div id={DRAWER_PAGE_PANEL} className="drawer-section" hidden={tab !== 'page'} />
      </aside>
      <div className="drawer-rail">
        <button
          type="button"
          className="drawer-handle"
          hidden={!withCharts}
          aria-expanded={tab === 'charts'}
          aria-controls="saved-charts"
          title={t('已保存的命盘')}
          onClick={() => setTab(tab === 'charts' ? null : 'charts')}
        >
          <span className="drawer-handle-text">{t('命盘')}</span>
          {charts.length > 0 && <span className="drawer-count">{charts.length}</span>}
        </button>
        {/* Pages can portal their own tabs in here, below the 命盘 tab. */}
        <div id={DRAWER_RAIL_SLOT} className="drawer-rail-slot" />
      </div>
    </div>
  )
}

const pad = (n: number) => String(n).padStart(2, '0')
const describe = (i: BaziInput, lang: Lang) => {
  const t = (text: string) => translate(lang, text)
  return (
    `${i.year}-${pad(i.month)}-${pad(i.day)} ${i.hourUnknown ? t('时辰不详') : `${pad(i.hour)}:${pad(i.minute)}`} ${i.gender === 1 ? t('男') : t('女')}` +
    (i.place ? ` · ${t(i.place.name)}${i.trueSolar ? t('（真太阳时）') : ''}` : '')
  )
}
