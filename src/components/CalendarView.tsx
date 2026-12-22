import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
// 站酷小薇, 天书's lettering for the lunar dates (tianshu.css); cut by character ranges, only what is shown is fetched
import '@fontsource/zcool-xiaowei/400.css'
import { SolarDay } from 'tyme4ts'
import { Char } from './Char'
import { DayPeek } from './DayPeek'
import { DipperDial } from './DipperDial'
import { AlmanacTags, AlmanacTip } from './AlmanacTags'
import { ACTIVITY_INFO, DAY_GOD_INFO, DUTY_INFO, type AlmanacNote } from '../lib/almanacInfo'
import { MANSIONS, ZONES } from '../lib/mansions'
import { MoonGlyph } from './MoonGlyph'
import { MonthPicker } from './MonthPicker'
import { WeekView, YearView, dayTone } from './CalendarViews'
import { MonthOutline } from './MonthOutline'
import { SmoothHeight } from './SmoothHeight'
import { DrawerPageTab } from './SavedCharts'
import { smoothUpdate } from './smoothUpdate'
import {
  WEEKDAYS_EN,
  buildDayDetail,
  buildMonthGrid,
  buildMonthStrip,
  buildWeek,
  buildYear,
  enDate,
  enMonth,
  sameDay,
  todaySolar,
  weekTitles,
} from '../lib/calendar'
import {
  REGIONS,
  chosenDays,
  loadHolidayChoice,
  offTags,
  saveHolidayChoice,
  type HolidayChoice,
  type RegionCode,
  type RegionDay,
} from '../lib/regionHolidays'
import type { DayCell, WeekStart } from '../lib/calendar'
import { monthBuildOf } from '../lib/dipper'
import { moonOf, type MoonDay } from '../lib/moon'
import type { Settings } from '../lib/settings'
import { play } from '../sound'
import { onGrid, type ChartDay } from '../lib/chartDays'
import { useChartDayText, useChartDays } from './useChartDays'
import { useStoredFlag } from './useStoredFlag'
import { SkyDayEvents, SkyForecast, useSkyEventText, useSkyEvents } from './SkyForecast'
import type { SkyMoment } from './SkyView'
import { loadSkyPlace, saveSkyPlace, type StarPlace } from '../lib/starPrefs'
import { useSettings, useT, useTerm } from '../settingsContext'

/** 当日星象, with astronomy-engine, loaded apart from the first screen */
const CalendarStars = lazy(() => import('./CalendarStars'))

/** A 宿 on a day: its 七曜禽星, its quarter of the sky and its 距星 */
const mansionNote = (char: string): AlmanacNote | undefined => {
  const m = MANSIONS.find((x) => x.char === char)
  return m && { zh: `${m.animal} · ${ZONES[m.zone].name} · 距星${m.star}（${m.starWest}）`, en: `${m.animal} · ${ZONES[m.zone].en} · determinative star ${m.starWestEn}` }
}

// tyme4ts handles far wider ranges; this keeps the dropdown a manageable length.
const MIN_YEAR = 1900
const MAX_YEAR = 2100
const YEARS = Array.from({ length: MAX_YEAR - MIN_YEAR + 1 }, (_, i) => MIN_YEAR + i)
const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1)

type ViewMode = 'month' | 'week' | 'year'
const VIEW_MODES: ViewMode[] = ['month', 'week', 'year']

interface Props {
  onPickBazi: (day: SolarDay) => void
  /** What the grid shows (日干支, 月相, 斗柄指月) and 每周起始, chosen in the calendar's own 显示 tab rather than the settings */
  onShow: (key: CalendarShow, show: boolean) => void
  onWeekStart: (start: WeekStart) => void
  /** Where 天象预告 is reckoned for if 天象 has no place of its own yet */
  skyPlace: StarPlace
  /** Opens the sky at a moment */
  onViewSky: (moment: SkyMoment) => void
  /** Open 观月 at a day (in its evening), or at an instant (a lunar eclipse) */
  onViewMoon: (at: SolarDay | number) => void
  /** The day picked when the calendar opens, once (from 今日's 择日); left out, today */
  startDay?: { year: number; month: number; day: number } | null
}
type CalendarShow = keyof Pick<Settings, 'dayGanzhi' | 'moonPhase' | 'dipper' | 'skyEvents'>

/** 北京时间, as the 朔望弦 are given, is not the time here (taken from now's offset) */
const notBeijing = new Date().getTimezoneOffset() !== -480

export function CalendarView({ onPickBazi, onShow, onWeekStart, skyPlace, onViewSky, onViewMoon, startDay }: Props) {
  const [selected, setSelected] = useState(() => (startDay ? SolarDay.fromYmd(startDay.year, startDay.month, startDay.day) : todaySolar()))
  // The 黄历's 值神, 星宿 and 神煞, folded until asked for
  const [almanacMore, toggleAlmanacMore] = useStoredFlag('chroniq-calendar-almanac-more', false)
  const [view, setView] = useState(() => ({ year: selected.getYear(), month: selected.getMonth() }))

  const { weekStart, dayGanzhi, moonPhase, dipper, skyEvents: skyEventsShown, language, uiStyle } = useSettings()
  // 天书: a new month's days ripple in (④) where the classic grid scrolls, and the day picked has a frame of
  // light that glides to it (⑤)
  const tianshu = uiStyle === 'tianshu'
  const term = useTerm()
  const t = useT()
  const en = language === 'en'
  // 节假日: China's festivals and 休 / 班 (on by default) and other countries', chosen at the
  // bottom of the right panel and kept in this browser
  const [holidays, setHolidays] = useState<HolidayChoice>(loadHolidayChoice)
  const updateHolidays = (next: HolidayChoice) => {
    setHolidays(next)
    saveHolidayChoice(next)
  }
  const toggleRegion = (code: RegionCode) =>
    updateHolidays({
      ...holidays,
      regions: holidays.regions.includes(code) ? holidays.regions.filter((c) => c !== code) : [...holidays.regions, code],
    })
  const regionOf = (s: SolarDay) => chosenDays(holidays.regions, s.getYear(), s.getMonth(), s.getDay())
  const dayName = (d: RegionDay) => (en ? d.en : d.name)
  const regionPicked = regionOf(selected)
  /** With China's holidays hidden, a day shows its 节气 or lunar date instead, and no 休 / 班 */
  const withChina = <T extends DayCell>(c: T): T =>
    holidays.china ? c : { ...c, festival: undefined, holiday: undefined, sub: c.plainSub, subKind: c.plainKind }
  // 命盘: the saved charts' dates (birthdays, 冲 / 合, 交运, 星盘), chosen in the day panel
  const chartDays = useChartDays()
  const chartText = useChartDayText()
  /** A chart's dates worth a line in the grid, on a day */
  const gridDays = (solar: SolarDay, ganzhi: string) => chartDays.daysOf(solar, ganzhi).filter(onGrid)
  const chartLine = (days: ChartDay[]) => (days.length > 1 ? `${chartText(days[0])} +${days.length - 1}` : chartText(days[0]))
  // 天象预告: the place is the 天象 page's own, and the years those on screen and the coming twelve months
  const [place, setPlaceState] = useState<StarPlace>(() => loadSkyPlace(skyPlace))
  const setPlace = (next: StarPlace) => {
    setPlaceState(next)
    saveSkyPlace(next)
  }
  const thisYear = new Date().getFullYear()
  const sky = useSkyEvents(place, skyEventsShown === 'show', [
    thisYear,
    thisYear + 1,
    view.year,
    selected.getYear(),
    ...(view.month === 1 ? [view.year - 1] : view.month === 12 ? [view.year + 1] : []),
  ])
  const skyText = useSkyEventText(place)
  const modeLabel: Record<ViewMode, string> = { month: t('月'), week: t('周'), year: t('年') }
  // aria-labels for « ‹ › » in each mode
  const navLabels: Record<ViewMode, [string, string, string, string]> = {
    month: [t('上一年'), t('上个月'), t('下个月'), t('下一年')],
    week: [t('前四周'), t('上一周'), t('下一周'), t('后四周')],
    year: ['', t('上一年'), t('下一年'), ''],
  }
  const [mode, setMode] = useState<ViewMode>('month')
  const cells = useMemo(
    () => (mode === 'month' ? buildMonthGrid(view.year, view.month, weekStart) : []),
    [mode, view, weekStart],
  ).map(withChina)
  const weekDays = useMemo(() => (mode === 'week' ? buildWeek(selected, weekStart) : []), [mode, selected, weekStart]).map(withChina)
  const yearMonths = useMemo(() => (mode === 'year' ? buildYear(view.year, weekStart) : []), [mode, view.year, weekStart]).map(
    (m) => ({ ...m, days: m.days.map(withChina) }),
  )
  // Moving between months, weeks or years. To the month just before or after, the grid
  // becomes one run of weeks covering both and scrolls up or down to the new one, so the
  // weeks they share stay put (scroll, animated below). Any other move slides the new view
  // in from below (later) or above (earlier) and changing view fades (styles.css .cal-slide);
  // the key remounts the view so that animation plays. Worked out while rendering, from what
  // was shown last.
  const first = weekDays[0]?.solar
  const order =
    mode === 'week' && first
      ? first.getYear() * 10000 + first.getMonth() * 100 + first.getDay()
      : mode === 'year'
        ? view.year
        : view.year * 12 + view.month
  const reduceMotion = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches, [])
  const last = useRef({ mode, order })
  const slide = useRef('')
  const viewKey = useRef(`${mode}-${order}`)
  const scroll = useRef<(ReturnType<typeof buildMonthStrip> & { id: number }) | null>(null)
  const [, scrolled] = useState(0)
  if (last.current.mode !== mode) {
    slide.current = 'fade'
    scroll.current = null
    viewKey.current = `${mode}-${order}`
  } else if (last.current.order !== order) {
    if (mode === 'month' && Math.abs(order - last.current.order) === 1 && !reduceMotion && !tianshu) {
      const from = { year: Math.floor((last.current.order - 1) / 12), month: ((last.current.order - 1) % 12) + 1 }
      scroll.current = { ...buildMonthStrip(from, view, weekStart), id: order }
      slide.current = ''
    } else {
      scroll.current = null
      slide.current = order > last.current.order ? 'next' : 'back'
      viewKey.current = `${mode}-${order}`
    }
  }
  last.current = { mode, order }
  const monthCells = scroll.current ? scroll.current.cells.map(withChina) : cells

  // The scroll: hold the window at six rows, run the strip from the old month's rows to the
  // new month's, then show the plain grid again. The strip keeps its last frame (fill) until
  // the plain grid has rendered, and only then is the animation dropped, in the same layout
  // pass, before anything is painted: the plain grid lines up with that frame, so nothing
  // moves or flashes at the swap. The window's height and scrolling class are rendered, not
  // set here, so the plain grid already has its own layout when the month outline (a child,
  // whose layout effect runs first) measures it.
  const windowRef = useRef<HTMLDivElement>(null)
  // ⑤ The frame of light (天书): set over the day picked after each render; it glides only once placed, so a
  // new month's grid has it at its day at once
  const frameRef = useRef<HTMLSpanElement>(null)
  const placeFrame = () => {
    const frame = frameRef.current
    if (!frame) return
    const day = frame.parentElement?.querySelector<HTMLElement>('.day.selected')
    frame.classList.toggle('shown', !!day)
    if (!day) return
    frame.style.translate = `${day.offsetLeft}px ${day.offsetTop}px`
    frame.style.width = `${day.offsetWidth}px`
    frame.style.height = `${day.offsetHeight}px`
    if (!frame.classList.contains('placed')) requestAnimationFrame(() => frame.classList.add('placed'))
  }
  useLayoutEffect(placeFrame)
  // and when the days' sizes change: the window resized, or the grid stretched to the window after it was
  // first drawn (the calendar opened at a day other than today, from 今日, has no render after that)
  useEffect(() => {
    const grid = frameRef.current?.parentElement
    if (!tianshu || !grid) return
    const onResize = () => placeFrame()
    window.addEventListener('resize', onResize)
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(onResize) : null
    ro?.observe(grid)
    return () => {
      window.removeEventListener('resize', onResize)
      ro?.disconnect()
    }
    // the grid is drawn anew for the month view
  }, [tianshu, mode])
  const gridHeight = useRef(0)
  // The plain grid's row height: the strip keeps it, also where the grid is stretched to fill the window
  const rowHeight = useRef(0)
  const running = useRef<{ id: number; anim: Animation } | null>(null)
  useLayoutEffect(() => {
    const win = windowRef.current
    const grid = win?.querySelector<HTMLElement>('.grid.days')
    const s = scroll.current
    if (!win || !grid) return
    if (!s) {
      if (running.current) {
        running.current.anim.cancel()
        running.current = null
      }
      gridHeight.current = grid.getBoundingClientRect().height / zoomOf(grid)
      const firstDay = grid.querySelector<HTMLElement>('.day')
      if (firstDay) rowHeight.current = firstDay.getBoundingClientRect().height / zoomOf(grid)
      return
    }
    if (running.current?.id === s.id) return
    running.current?.anim.cancel()
    // Exact (fractional) offsets of the two months' first rows, so the last frame lines up
    // with the plain grid to the sub-pixel; measured sizes include the page zoom (显示大小)
    const days = grid.querySelectorAll<HTMLElement>('.day')
    const zoom = zoomOf(grid)
    const top = (rowIndex: number) => (days[rowIndex * 7].getBoundingClientRect().top - days[0].getBoundingClientRect().top) / zoom
    const anim = grid.animate(
      [{ transform: `translateY(${-top(s.fromRow)}px)` }, { transform: `translateY(${-top(s.toRow)}px)` }],
      { duration: 420, easing: 'cubic-bezier(0.33, 1, 0.68, 1)', fill: 'forwards' },
    )
    running.current = { id: s.id, anim }
    const finish = () => {
      if (scroll.current !== s) return
      scroll.current = null
      scrolled((n) => n + 1)
    }
    anim.onfinish = finish
    // Also if the page is not being drawn and the animation never runs
    setTimeout(finish, 700)
  })
  const monthDay = (d: SolarDay) =>
    en ? enDate(d.getYear(), d.getMonth(), d.getDay(), { day: 'numeric', month: 'short' }) : `${d.getMonth()}月${d.getDay()}日`
  const weekRange = weekDays.length > 0 ? `${monthDay(weekDays[0].solar)} – ${monthDay(weekDays[6].solar)}` : ''
  const detail = useMemo(() => buildDayDetail(selected), [selected])
  // 月相: what a day's Moon is called, when it falls if it is a 朔, 上弦, 望 or 下弦, and how much is lit
  const moonText = (m: MoonDay) =>
    `${t(m.name)}${m.time ? ` ${m.time}${notBeijing ? ' (UTC+8)' : ''}` : ''} · ${t('照亮 {pct}%', { pct: Math.round(m.lit * 100) })}`
  const selectedMoon = moonOf(selected)
  // 今日星象 for the selected day: as it is now for today, at noon for any other day
  const isToday = sameDay(selected, todaySolar())
  // Now for today (to the minute it was chosen), noon for another day
  const starsAt = useMemo(
    () => (isToday ? Math.floor(Date.now() / 60_000) * 60_000 : new Date(selected.getYear(), selected.getMonth() - 1, selected.getDay(), 12).getTime()),
    [selected, isToday],
  )
  // 斗柄指月: for the month shown, or the day picked when it is in that month (and in week and year views)
  const anchor =
    mode !== 'month' || (selected.getYear() === view.year && selected.getMonth() === view.month)
      ? selected
      : SolarDay.fromYmd(view.year, view.month, 15)
  const anchorKey = anchor.toString()
  // (anchor follows its date: a new SolarDay for the same day is the same month)
  const build = useMemo(() => monthBuildOf(anchor), [anchorKey])
  // A new 月建 from paging (picking a day has its own note) plucks the 徵 that 星官 have
  const lastBuild = useRef({ branch: build.branch, selected })
  useEffect(() => {
    const was = lastBuild.current
    lastBuild.current = { branch: build.branch, selected }
    if (dipper === 'show' && was.branch !== build.branch && was.selected === selected) play('zhi')
  }, [build.branch, selected, dipper])
  // The selected day's chart dates (all of them, not only those on the grid) and 太岁 by its 干支 year
  const pickedChartDays = chartDays.daysOf(selected, detail.pillars[2].stem.char + detail.pillars[2].branch.char)
  const pickedTaiSui = chartDays.taiSuiOf(detail.pillars[0].branch.char)

  const shiftMonth = (delta: number) =>
    setView(({ year, month }) => {
      const m = year * 12 + (month - 1) + delta
      const next = { year: Math.floor(m / 12), month: (m % 12) + 1 }
      return next.year < MIN_YEAR || next.year > MAX_YEAR ? { year, month } : next
    })

  const select = (day: SolarDay) => {
    if (day.getYear() < MIN_YEAR || day.getYear() > MAX_YEAR) return
    setSelected(day)
    setView({ year: day.getYear(), month: day.getMonth() })
  }

  // A day tapped in the grid while the day panel is off the screen below it (a phone): its 宜忌 come up at
  // the foot of the window (DayPeek), till the panel is reached or another month is turned to
  const panelRef = useRef<HTMLElement>(null)
  const [peek, setPeek] = useState(false)
  const panelBelow = () => (panelRef.current?.getBoundingClientRect().top ?? 0) > window.innerHeight * 0.75
  const pickInGrid = (day: SolarDay) => {
    select(day)
    setPeek(panelBelow())
  }
  useEffect(() => {
    if (!peek) return
    const onMove = () => !panelBelow() && setPeek(false)
    window.addEventListener('scroll', onMove, { passive: true })
    window.addEventListener('resize', onMove)
    return () => {
      window.removeEventListener('scroll', onMove)
      window.removeEventListener('resize', onMove)
    }
  }, [peek])
  const peekShown = peek && mode !== 'year' && (mode === 'week' || (selected.getYear() === view.year && selected.getMonth() === view.month))

  /** ‹ › step by ±1 (month / week / year); « » by ±2 (year / four weeks). */
  const shift = (step: -2 | -1 | 1 | 2) => {
    if (mode === 'week') select(selected.next(Math.sign(step) * (Math.abs(step) === 2 ? 28 : 7)))
    else if (mode === 'year') shiftMonth(step * 12)
    else shiftMonth(Math.abs(step) === 2 ? Math.sign(step) * 12 : step)
  }

  const lunarYear = useMemo(
    () => SolarDay.fromYmd(view.year, view.month, 15).getLunarDay().getYearSixtyCycle(),
    [view.year, view.month],
  )

  return (
    <div className="calendar-layout">
      {chartDays.westernError && <div role="alert">{t('星盘日期计算失败，请重试。')} <button onClick={chartDays.retryWestern}>{t('重试')}</button></div>}
      <section className="card calendar">
        <header className="cal-head">
          <div className="cal-title">
            {dipper === 'show' && (
              <DipperDial
                build={build}
                title={t('黄昏北望，斗柄指{branch}：建{branch}之月，{from}至{to}', {
                  branch: term(build.name),
                  from: `${term(build.from.name)} ${monthDay(build.from.day)}`,
                  to: `${term(build.to.name)} ${monthDay(build.to.day)}`,
                })}
              />
            )}
            <div className="cal-title-text">
            <h2 className="cal-pickers">
              {mode === 'week' ? (
                <span className="week-range">{weekRange}</span>
              ) : (
                <select
                  aria-label={t('年份')}
                  value={view.year}
                  onChange={(e) => setView((v) => ({ ...v, year: Number(e.target.value) }))}
                >
                  {YEARS.map((y) => (
                    <option key={y} value={y}>
                      {t('{y}年', { y })}
                    </option>
                  ))}
                </select>
              )}
              {mode === 'month' && (
                <select
                  aria-label={t('月份')}
                  value={view.month}
                  onChange={(e) => setView((v) => ({ ...v, month: Number(e.target.value) }))}
                >
                  {MONTHS.map((m) => (
                    <option key={m} value={m}>
                      {en ? enMonth(m) : `${m}月`}
                    </option>
                  ))}
                </select>
              )}
              <MonthPicker
                year={view.year}
                month={view.month}
                minYear={MIN_YEAR}
                maxYear={MAX_YEAR}
                onPickMonth={(year, month) =>
                  mode === 'week' ? select(SolarDay.fromYmd(year, month, 1)) : setView({ year, month })
                }
                onPickDay={select}
              />
            </h2>
            <span className="muted">
              {t('{ganzhi}年 · {zodiac}年', {
                ganzhi: lunarYear.getName(),
                zodiac: term(lunarYear.getEarthBranch().getZodiac().getName()),
              })}
              {dipper === 'show' && ` · ${t('斗柄指{branch}', { branch: term(build.name) })}`}
            </span>
            </div>
          </div>
          <div className="cal-tools">
            {/* What the calendar shows: a quiet 显示 tab in the left drawer, under 命盘. A change fades the
                calendar from what it showed to what it shows (styles.css [data-vt='display']). */}
            <DrawerPageTab
              label={t('显示')}
              title={t('日历上显示')}
              count={
                [dayGanzhi, moonPhase, dipper, skyEventsShown].filter((v) => v === 'show').length +
                (holidays.china ? 1 : 0) +
                holidays.regions.length +
                chartDays.items.length
              }
            >
              <fieldset className="holiday-choice">
                <legend>{t('日历')}</legend>
                {(
                  [
                    ['dayGanzhi', dayGanzhi, term('日干支')],
                    ['moonPhase', moonPhase, t('月相')],
                    ['dipper', dipper, t('斗柄指月')],
                    ['skyEvents', skyEventsShown, t('天象预告')],
                  ] as const
                ).map(([key, value, label]) => (
                  <label key={key}>
                    <input
                      type="checkbox"
                      checked={value === 'show'}
                      onChange={() => smoothUpdate('display', () => onShow(key, value !== 'show'))}
                    />
                    {label}
                  </label>
                ))}
              </fieldset>
              <fieldset className="holiday-choice">
                <legend>{t('每周起始')}</legend>
                {(
                  [
                    ['mon', t('周一')],
                    ['sun', t('周日')],
                  ] as const
                ).map(([start, label]) => (
                  <label key={start}>
                    <input
                      type="radio"
                      name="week-start"
                      checked={weekStart === start}
                      onChange={() => smoothUpdate('display', () => onWeekStart(start))}
                    />
                    {label}
                  </label>
                ))}
              </fieldset>
              <fieldset className="holiday-choice">
                <legend>{t('节假日')}</legend>
                <label>
                  <input
                    type="checkbox"
                    checked={holidays.china}
                    onChange={() => smoothUpdate('display', () => updateHolidays({ ...holidays, china: !holidays.china }))}
                  />
                  {t('中国')}
                </label>
                {(Object.keys(REGIONS) as RegionCode[]).map((code) => (
                  <label key={code}>
                    <input type="checkbox" checked={holidays.regions.includes(code)} onChange={() => smoothUpdate('display', () => toggleRegion(code))} />
                    {t(REGIONS[code].name)}
                  </label>
                ))}
              </fieldset>
              <fieldset className="holiday-choice">
                <legend>{t('命盘')}</legend>
                {(
                  [
                    ['birthday', t('生日')],
                    ['clash', t('冲合')],
                    ['fortune', t('交运与太岁')],
                    ['western', t('星盘')],
                  ] as const
                ).map(([item, label]) => (
                  <label key={item}>
                    <input type="checkbox" checked={chartDays.items.includes(item)} onChange={() => smoothUpdate('display', () => chartDays.toggleItem(item))} />
                    {label}
                  </label>
                ))}
                <small className="muted holiday-hint">
                  {chartDays.charts.length === 0
                    ? t('在左侧「命盘」里保存命盘后，它们的生日、冲合、交运等日子会显示在日历上。')
                    : chartDays.shown.length === 0
                      ? t('在左侧「命盘」里选一张命盘，它的日子会显示在日历上。')
                      : t('显示「{name}」的日子，可在左侧「命盘」里换一张。', { name: chartDays.shown[0].name })}
                </small>
              </fieldset>
            </DrawerPageTab>
            <div className="seg small" role="group" aria-label={t('视图')}>
              {VIEW_MODES.map((value) => (
                <button
                  key={value}
                  type="button"
                  className={mode === value ? 'on' : undefined}
                  aria-pressed={mode === value}
                  onClick={() => setMode(value)}
                >
                  {modeLabel[value]}
                </button>
              ))}
            </div>
            <div className="cal-nav" data-sounds="flip">
              {mode !== 'year' && (
                <button onClick={() => shift(-2)} aria-label={navLabels[mode][0]}>
                  «
                </button>
              )}
              <button onClick={() => shift(-1)} aria-label={navLabels[mode][1]}>
                ‹
              </button>
              <button onClick={() => select(todaySolar())}>{t('今天')}</button>
              <button onClick={() => shift(1)} aria-label={navLabels[mode][2]}>
                ›
              </button>
              {mode !== 'year' && (
                <button onClick={() => shift(2)} aria-label={navLabels[mode][3]}>
                  »
                </button>
              )}
            </div>
          </div>
        </header>

        {mode === 'month' && (
          <>
            <div className="grid week-titles">
              {weekTitles(weekStart).map((w) => (
                <div key={w.index} className={w.weekend ? 'weekend' : undefined}>
                  {en ? WEEKDAYS_EN[w.index] : w.name}
                </div>
              ))}
            </div>
            <div key={viewKey.current} className={`cal-slide ${slide.current}`}>
              <div
                className={`month-window${scroll.current ? ' scrolling' : ''}`}
                ref={windowRef}
                style={scroll.current && gridHeight.current ? { height: gridHeight.current } : undefined}
              >
              <div
                className="grid days"
                style={
                  scroll.current && rowHeight.current
                    ? { gridTemplateRows: `repeat(${scroll.current.cells.length / 7}, ${rowHeight.current}px)`, height: 'auto' }
                    : undefined
                }
              >
                {/* A new month's outline fades in (keyed by month); from the strip to the plain grid it stays */}
                <MonthOutline
                  key={`${view.year}-${view.month}`}
                  layoutKey={`${view.year}-${view.month}-${weekStart}-${scroll.current ? 'strip' : 'grid'}`}
                />
                {/* ⑤ 天书's frame of light round the day picked, gliding from day to day */}
                {tianshu && <span ref={frameRef} className="day-frame" aria-hidden="true" />}
                {monthCells.map((c, i) => {
                  const rd = regionOf(c.solar)
                  // A Chinese festival keeps the line; else the country's day, unless it is only notable and a 节气 starts
                  const regionSub = c.subKind !== 'festival' && rd[0] && (rd[0].kind !== 'observance' || c.subKind !== 'term') ? rd[0] : undefined
                  const mine = gridDays(c.solar, c.ganzhi)
                  const stars = sky.of(c.solar)
                  return (
                  <button
                    key={c.key}
                    className={[
                      'day',
                      !c.inMonth && 'out',
                      dayTone(c, rd, mine),
                      c.isToday && 'today',
                      c.isWeekend && 'weekend',
                      sameDay(c.solar, selected) && 'selected',
                      mine.length > 0 && 'mine',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    title={[...stars.map(skyText.title), ...mine.map(chartText)].join('\n') || undefined}
                    data-sound="shang"
                    // ④ its place in the ripple: across, then down
                    style={{ '--i': (i % 7) + Math.floor(i / 7) } as CSSProperties}
                    onClick={() => pickInGrid(c.solar)}
                  >
                    {(c.holiday || offTags(rd).length > 0) && (
                      // 休 / 班 and other regions' days off, together in the top-left corner (the Moon has the top-right)
                      <span className="badges">
                        {c.holiday && <span className={`badge ${c.holiday === '休' ? 'off' : 'work'}`}>{t(c.holiday)}</span>}
                        {offTags(rd).length > 0 && (
                          <span className={`badge region${offTags(rd).every((x) => x.partial) ? ' partial' : ''}`}>
                            {offTags(rd).map((x) => x.tag).join(' ')}
                          </span>
                        )}
                      </span>
                    )}
                    {moonPhase === 'show' && <MoonGlyph moon={moonOf(c.solar)} title={moonText(moonOf(c.solar))} />}
                    <span className="num">{c.day}</span>
                    {regionSub ? (
                      <span className={`sub region ${regionSub.kind}`}>{dayName(regionSub)}</span>
                    ) : (
                      <span className={`sub ${c.subKind}`}>{term(c.sub)}</span>
                    )}
                    {dayGanzhi === 'show' && <span className="gz">{c.ganzhi}</span>}
                    {/* Under the date, a 天象 and a 命盘 line where there are any; the date stays where the others' are */}
                    {(stars.length > 0 || mine.length > 0) && (
                      <span className="day-marks">
                        {stars.length > 0 && <span className="sky-line">✦ {skyText.title(stars[0])}{stars.length > 1 && ` +${stars.length - 1}`}</span>}
                        {mine.length > 0 && <span className="mine-line">{chartLine(mine)}</span>}
                      </span>
                    )}
                  </button>
                  )
                })}
              </div>
              </div>
            </div>
          </>
        )}

        {mode === 'week' && (
          <div key={viewKey.current} className={`cal-slide ${slide.current}`}>
            <WeekView
              days={weekDays}
              selected={selected}
              onSelect={pickInGrid}
              showGanzhi={dayGanzhi === 'show'}
              moonText={moonPhase === 'show' ? moonText : undefined}
              regionOf={regionOf}
              chartDaysOf={gridDays}
              chartText={chartText}
              skyOf={sky.of}
              skyName={skyText.title}
            />
          </div>
        )}

        {mode !== 'year' && (
          <ul className="cal-legend" aria-label={t('图例')}>
            {holidays.china && (
              <>
                <li>
                  <i className="tone-off" />
                  {t('休 · 放假')}
                </li>
                <li>
                  <i className="tone-work" />
                  {t('班 · 调休上班')}
                </li>
                <li>
                  <i className="tone-festival" />
                  {t('节日')}
                </li>
              </>
            )}
            {holidays.regions.map((code) => (
              <li key={code}>
                <i className="tone-region" />
                {t('{country}假日', { country: t(REGIONS[code].name) })}
              </li>
            ))}
            {chartDays.shown.length > 0 && chartDays.items.length > 0 && (
              <li>
                <i className="tone-mine" />
                {t('命盘')}
              </li>
            )}
            <li>
              <i className="tone-weekend" />
              {t('周末')}
            </li>
            <li>
              <i className="tone-today" />
              {t('今天')}
            </li>
          </ul>
        )}

        {mode === 'year' && chartDays.taiSuiOf(yearBranch(view.year)).length > 0 && (
          <p className="muted row-note year-taisui">
            {chartDays
              .taiSuiOf(yearBranch(view.year))
              .map((x) => (x.which === '本命年' ? t('{name}本命年', { name: x.name }) : t('{name}冲太岁', { name: x.name })))
              .join(' · ')}
          </p>
        )}
        {mode === 'year' && (
          <div key={viewKey.current} className={`cal-slide ${slide.current}`}>
            <YearView
              months={yearMonths}
              weekStart={weekStart}
              selected={selected}
              onSelect={select}
              regionOf={regionOf}
              chartDaysOf={gridDays}
              chartText={chartText}
              skyOf={sky.of}
              skyName={skyText.title}
              onOpenMonth={(month) => {
                setView((v) => ({ ...v, month }))
                setMode('month')
              }}
            />
          </div>
        )}
        {skyEventsShown === 'show' && (
          <SkyForecast
            place={place}
            onPlace={setPlace}
            events={sky.all}
            loading={sky.loading}
            failed={sky.failed}
            onRetry={sky.retry}
            onPickDay={select}
            onViewSky={onViewSky}
            chart={chartDays.shown[0]}
            chartItems={chartDays.items}
            chartText={chartText}
          />
        )}
      </section>

      <aside className="card detail" ref={panelRef}>
        <SmoothHeight className="detail-body">
          <div className="detail-hero">
            <div className="big">{selected.getDay()}</div>
            <div>
              <div>
                {en
                  ? enDate(selected.getYear(), selected.getMonth(), selected.getDay(), { day: 'numeric', month: 'long', year: 'numeric' })
                  : detail.solarText}
              </div>
              <div className="muted">
                {en
                  ? enDate(selected.getYear(), selected.getMonth(), selected.getDay(), { weekday: 'long' })
                  : detail.weekText}{' '}
                · {t(detail.constellation)}
              </div>
            </div>
          </div>
          <div className="lunar-line">
            {term('农历')}
            {term(detail.lunarText)}
            <span className="muted"> · {t('属{zodiac}', { zodiac: term(detail.zodiac) })}</span>
          </div>
          <div className="day-pillars" aria-label={detail.ganzhi}>
            {detail.pillars.map((p) => (
              <div key={p.label} className="day-pillar">
                <span className="muted">{t(p.label)}</span>
                <Char g={p.stem} />
                <Char g={p.branch} />
              </div>
            ))}
          </div>
          {holidays.china && detail.festivals.length > 0 && (
            <div className="tags">
              {detail.festivals.map((f) => (
                <span key={f} className="tag festival">
                  {term(f)}
                </span>
              ))}
            </div>
          )}
          {regionPicked.length > 0 && (
            <div className="region-days">
              <ul>
                {regionPicked.map((d) => (
                  <li key={d.code + d.local}>
                    <span className="tag-title neutral">{t(REGIONS[d.code].name)}</span>
                    <span className={`tag region ${d.kind}`}>{dayName(d)}</span>
                    <span className="muted">
                      {d.local}
                      {' · '}
                      {d.kind === 'public' ? t('公众假日') : d.kind === 'regional' ? t('地区假日') : t('纪念日')}
                      {d.note && ` · ${en ? d.noteEn : d.note}`}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {(pickedChartDays.length > 0 || pickedTaiSui.length > 0) && (
            <div className="mine-days">
              <span className="tag-title neutral">{t('命盘')}</span>
              <ul>
                {pickedChartDays.map((d, i) => (
                  <li key={i} className={`mine-${d.kind}`}>
                    {chartText(d)}
                  </li>
                ))}
                {pickedTaiSui.map((x) => (
                  <li key={x.name + x.which} className="mine-taisui">
                    {x.which === '本命年' ? t('{name}本命年', { name: x.name }) : t('{name}冲太岁', { name: x.name })}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <h4 className="detail-section">{t('黄历')}</h4>
          <dl className="kv">
            <dt>{term('节气')}</dt>
            <dd>{t('{term}第{n}天', { term: term(detail.termName), n: detail.termDay })}</dd>
            <dt>{term('建除')}</dt>
            <dd>
              <AlmanacTip title={`${term('建除')} · ${term(detail.duty)}`} note={DUTY_INFO[detail.duty]}>
                {term(detail.duty)}日
              </AlmanacTip>
            </dd>
            {almanacMore && (
              <>
            <dt>{term('值神')}</dt>
            <dd>
              <AlmanacTip title={`${term('值神')} · ${term(detail.twelveStar)}`} note={DAY_GOD_INFO[detail.twelveStar]}>
                {term(detail.twelveStar)}
              </AlmanacTip>
            </dd>
            <dt>{term('星宿')}</dt>
            <dd>
              <AlmanacTip title={`${term('星宿')} · ${term(detail.twentyEightStar)}宿`} note={mansionNote(detail.twentyEightStar)}>
                {term(detail.twentyEightStar)}宿
              </AlmanacTip>
            </dd>
              </>
            )}
          </dl>
          <AlmanacTags title={term('宜')} kind="good" items={detail.recommends} info={ACTIVITY_INFO} />
          <AlmanacTags title={term('忌')} kind="bad" items={detail.avoids} info={ACTIVITY_INFO} />
          {almanacMore && (
            <>
              <AlmanacTags title={term('吉神')} kind="neutral" items={detail.goodGods} />
              <AlmanacTags title={term('凶煞')} kind="neutral" items={detail.badGods} />
            </>
          )}
          {/* 值神, 星宿 and the 神煞 for those who read them; opened once, open on every day after */}
          <button type="button" className="ghost fold-toggle almanac-more" aria-expanded={almanacMore} onClick={toggleAlmanacMore}>
            {almanacMore ? t('收起') : `${[term('值神'), term('星宿'), term('吉神') + term('凶煞')].join(t('、'))} ›`}
          </button>
          <h4 className="detail-section">{isToday ? t('今日星象') : t('当日星象')}</h4>
          <SkyDayEvents events={sky.of(selected)} place={place} onViewSky={onViewSky} onViewMoon={(time) => onViewMoon(time)} />
          {/* The Moon's phase at once; the rest when its code is in (CalendarStars, apart from the first screen) */}
          <Suspense fallback={<dl className="kv western-day">
            <dt>{t('月相')}</dt>
            <dd className="moon-line">
              <MoonGlyph moon={selectedMoon} />
              {moonText(selectedMoon)}
              <button type="button" className="ghost view-more" data-sound="gong" onClick={() => onViewMoon(selected)}>
                {t('观月 →')}
              </button>
            </dd>
          </dl>}>
            <CalendarStars at={starsAt} isToday={isToday}>
            <dt>{t('月相')}</dt>
            <dd className="moon-line">
              <MoonGlyph moon={selectedMoon} />
              {moonText(selectedMoon)}
              <button type="button" className="ghost view-more" data-sound="gong" onClick={() => onViewMoon(selected)}>
                {t('观月 →')}
              </button>
            </dd>
          </CalendarStars>
          </Suspense>
          <button className="primary block" data-sound="gong" onClick={() => onPickBazi(selected)}>
            {t('以此日排八字 →')}
          </button>
        </SmoothHeight>
      </aside>
      {peekShown && (
        <DayPeek
          day={selected}
          onMore={() => panelRef.current?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' })}
          onClose={() => setPeek(false)}
        />
      )}
    </div>
  )
}

/** How much the page's CSS zoom (显示大小) scales what getBoundingClientRect measures */
const zoomOf = (el: HTMLElement) => (el.offsetWidth ? el.getBoundingClientRect().width / el.offsetWidth : 1)

/** The branch of the 干支 year that most of a Gregorian year falls in (from 立春) */
const yearBranch = (year: number) => SolarDay.fromYmd(year, 6, 1).getSixtyCycleDay().getYear().getEarthBranch().getName()

