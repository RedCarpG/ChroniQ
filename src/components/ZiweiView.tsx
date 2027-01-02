import { memo, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react'
import type { BaziInput } from '../lib/bazi'
import { buildBazi, ELEMENTS, formatTime } from '../lib/bazi'
import {
  BOARD,
  buildHoroscope,
  buildZiwei,
  dayInfo,
  daysInMonth,
  hourInfo,
  lunarToday,
  monthInfo,
  sanFangSiZheng,
  yearGanzhi,
  yearStart,
  type HoroscopeTarget,
  type LayerKind,
  type ZiweiFly,
  type ZiweiLayer,
  type ZiweiPalace,
  type ZiweiStar,
} from '../lib/ziwei'
import { findPatterns, type ZiweiPattern } from '../lib/ziweiPatterns'
import { ZIWEI_SCHOOLS, type ZiweiSchoolSettings } from '../lib/ziweiSchools'
import { usePick } from './usePick'
import { patternText } from '../i18n'
import { useSettings, useT, useTerm } from '../settingsContext'
import { BirthChip, BirthForm, dateText } from './BirthForm'
import { SchoolsMenu } from './SchoolsMenu'
import { DrawerBirth } from './SavedCharts'
import { FortuneRow } from './FortuneRow'
import { TitleMark } from './Logo'
import { smoothUpdate } from './smoothUpdate'
import { SchoolSettingsPanel } from './Schools'
import { SectionNav } from './SectionNav'
import { AiAnalysis } from './AiAnalysis'
import { RightDrawer } from './RightDrawer'
import { useChartFollow } from './useChartFollow'
import { ziweiPicksAt, type GoToLevel } from '../lib/chartTime'
import { lunarYearOf, ziweiPrompt } from '../ai/prompts'
import { chartName, ziweiStepped } from '../ai/steps'
import type { AiAsk } from './AiAnalysis'
import { ZiweiReadingCard } from './ChartReadingCards'
import { ChartViewSwitch, useChartFull } from './ChartViewSwitch'
import { CastLine } from './CastLine'
import { useCasting } from './useCasting'
import { ZiweiScene, ZiweiWheel } from './ZiweiScene'
// 站酷小薇, 天书's lettering for the board (tianshu.css); cut by character ranges, only what is shown is fetched
import '@fontsource/zcool-xiaowei/400.css'
import { SanFangTip, StarTip } from './ZiweiTips'
import type { Settings } from '../lib/settings'

/** A palace's part in the selected palace's 三方四正 */
type Role = 'self' | 'opposite' | 'trine'

/** What hovering a palace shows: its 三方四正, or where its 天干 flies 四化 */
type BoardMode = 'sanfang' | 'feihua'
const MODE_KEY = 'chroniq-ziwei-mode'
function loadMode(): BoardMode {
  try {
    return localStorage.getItem(MODE_KEY) === 'feihua' ? 'feihua' : 'sanfang'
  } catch {
    return 'sanfang'
  }
}

/** How many 运限 layers the board shows */
type Depth = 'natal' | LayerKind
const DEPTHS: { value: Depth; label: string }[] = [
  { value: 'natal', label: '本命' },
  { value: 'decadal', label: '大限' },
  { value: 'yearly', label: '流年' },
  { value: 'monthly', label: '流月' },
  { value: 'daily', label: '流日' },
  { value: 'hourly', label: '流时' },
]
const LAYER_ORDER: LayerKind[] = ['decadal', 'yearly', 'monthly', 'daily', 'hourly']
/** The 运限 row each layer is picked in */
const ROW_OF = { decadal: 'decade', yearly: 'year', monthly: 'month', daily: 'day', hourly: 'hour' } as const
const INITIAL_OPEN = { decade: true, year: false, month: false, day: false, hour: false }
/** One-character layer prefix: 大命, 年财, 月兄, 日福, 时官 … */
const LAYER_CHAR: Record<LayerKind, string> = { decadal: '大', yearly: '年', monthly: '月', daily: '日', hourly: '时' }
const LAYER_NAME: Record<LayerKind, string> = {
  decadal: '大限',
  yearly: '流年',
  monthly: '流月',
  daily: '流日',
  hourly: '流时',
}

const MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const pad = (n: number) => String(n).padStart(2, '0')
type ClockTime = { year: number; month: number; day: number; hour: number; minute: number }
/** A Gregorian date and time: 1990年5月15日 10:30, or 15 May 1990, 10:30 in English */
const solarText = (time: ClockTime, english: boolean) =>
  english
    ? `${time.day} ${MONTHS_EN[time.month - 1]} ${time.year}, ${pad(time.hour)}:${pad(time.minute)}`
    : formatTime(time)

/** Translated text with one {slot} filled by a React node (a link or a tip) */
function fill(text: string, slot: string, node: ReactNode) {
  const [before, after = ''] = text.split(`{${slot}}`)
  return (
    <>
      {before}
      {node}
      {after}
    </>
  )
}

interface Props {
  input: BaziInput
  /** The birth as given, which the form edits: with its 时辰 unknown, `input` is that birth in a supposed one */
  birth?: BaziInput
  onChange: (input: BaziInput) => void
  /** 紫微's own 流派设置, separate from 八字 */
  schools: ZiweiSchoolSettings
  onSchoolsChange: (schools: ZiweiSchoolSettings) => void
  /** 星曜配色, chosen by the board it colours rather than in the settings */
  onColourChange: (colour: Settings['ziweiColor']) => void
}

/** 紫微斗数 page: shared birth form plus the twelve-palace board. */
export function ZiweiView({ input, birth = input, onChange, schools, onSchoolsChange, onColourChange }: Props) {
  const chart = useMemo(() => buildZiwei(input, schools), [input, schools])
  const term = useTerm()
  const t = useT()
  const { ziweiColor, language, script, uiStyle } = useSettings()
  const tianshu = uiStyle === 'tianshu'
  const english = language === 'en'
  // The palace whose 三方四正 is shown (hover with a mouse, tap or focus otherwise)
  // The palace picked out: hovered, or chosen (a click; a click on empty space lets go)
  const palacePick = usePick<string>()
  const active = palacePick.active
  const [pickedMode, setModeState] = useState<BoardMode>(loadMode)
  // 简洁 / 详细, as on the other charts; 天书's 简洁 is a scene (ZiweiScene), its 详细 the square board
  const [fullChart, toggleFullChart, tempFull] = useChartFull()
  const scene = tianshu && !fullChart
  // The scene shows the 三方四正; 四化飞星 is for 详细, the one chosen kept for coming back
  const mode: BoardMode = scene ? 'sanfang' : pickedMode
  const setMode = (next: BoardMode) => {
    setModeState(next)
    try {
      localStorage.setItem(MODE_KEY, next)
    } catch {
      // Storage unavailable: the choice lasts for this visit only.
    }
  }

  // 运限: picks default to the current 大限, year, month, day and 时辰; the board only
  // shows layers once one is chosen (or 叠加 is set).
  const today = useMemo(lunarToday, [])
  const currentDecade = Math.max(
    0,
    chart.decades.findIndex((d) => d.years.includes(today.year)),
  )
  const [depth, setDepth] = useState<Depth>('natal')
  const [pickedDecade, setPickedDecade] = useState<number | null>(null)
  const [pickedYear, setPickedYear] = useState<number | null>(null)
  const [pickedMonth, setPickedMonth] = useState<number | null>(null)
  const [pickedDay, setPickedDay] = useState<number | null>(null)
  const [pickedHour, setPickedHour] = useState<number | null>(null)
  const decadeIndex = pickedDecade ?? currentDecade
  const decade = chart.decades[decadeIndex]
  const year = pickedYear ?? (decade.years.includes(today.year) ? today.year : decade.years[0])
  // A year other than this one starts where the 流年 changes (正月初一, or 立春 with that 流派 setting)
  const start = yearStart(year, schools.horoscopeDivide)
  const month = pickedMonth ?? (year === today.year ? today.month : start.month)
  const isThisMonth = year === today.year && month === today.month
  const day = Math.min(pickedDay ?? (isThisMonth ? today.day : pickedMonth === null ? start.day : 1), daysInMonth(year, month))
  const isToday = isThisMonth && day === today.day
  const hour = pickedHour ?? (isToday ? today.hour : 0)
  const horoscope = useMemo(
    () => (depth === 'natal' ? null : buildHoroscope(input, schools, { year, month, day, hour })),
    [depth, input, schools, year, month, day, hour],
  )
  // The same array while the 运限 stay the same, so the palaces (React.memo) skip a hover's redraw
  const layers: ZiweiLayer[] = useMemo(
    () =>
      horoscope
        ? LAYER_ORDER.slice(
            0,
            DEPTHS.findIndex((d) => d.value === depth),
          ).map((k) => horoscope[k])
        : [],
    [horoscope, depth],
  )
  // The board starts at 本命 and 运限 are picked one level at a time, so only the
  // 大限 row starts open; picking a level opens the next one.
  const [open, setOpen] = useState(INITIAL_OPEN)
  const toggle = (key: keyof typeof open) => setOpen((o) => ({ ...o, [key]: !o[key] }))
  // Clicking the picked chip of a shown level again peels the board back to the
  // level above and shuts the finer rows; picking a level that was not shown
  // opens the next finer row to pick from.
  // The board crossfades its new or departing 运限 (styles.css: [data-vt='ziwei']).
  const choose = (kind: LayerKind, again: boolean, pick: () => void) => {
    // a 运限 picked by hand: the reader has taken over from the 解读
    takeOver()
    smoothUpdate('ziwei', () => chooseNow(kind, again, pick))
  }
  const chooseNow = (kind: LayerKind, again: boolean, pick: () => void) => {
    const i = LAYER_ORDER.indexOf(kind)
    if (again && shows(kind)) {
      setDepth(DEPTHS[i].value)
      setOpen((o) => {
        const next = { ...o }
        for (const k of LAYER_ORDER.slice(i + 1)) next[ROW_OF[k]] = false
        return next
      })
      return
    }
    const finer = LAYER_ORDER[i + 1]
    if (finer && !shows(kind)) setOpen((o) => ({ ...o, [ROW_OF[finer]]: true }))
    pick()
  }
  // Picking a coarser level resets the finer ones; picking any level shows it.
  const pickDecade = (i: number) =>
    choose('decadal', i === decadeIndex, () => {
      setPickedDecade(i)
      setPickedYear(null)
      setPickedMonth(null)
      setPickedDay(null)
      setPickedHour(null)
      setDepth('decadal')
    })
  const pickYear = (y: number) =>
    choose('yearly', y === year, () => {
      setPickedYear(y)
      setPickedMonth(null)
      setPickedDay(null)
      setPickedHour(null)
      setDepth('yearly')
    })
  const pickMonth = (m: number) =>
    choose('monthly', m === month, () => {
      setPickedMonth(m)
      setPickedDay(null)
      setPickedHour(null)
      setDepth('monthly')
    })
  const pickDay = (d: number) =>
    choose('daily', d === day, () => {
      setPickedDay(d)
      setPickedHour(null)
      setDepth('daily')
    })
  const pickHour = (h: number) =>
    choose('hourly', h === hour, () => {
      setPickedHour(h)
      setDepth('hourly')
    })
  const update = (next: BaziInput) => {
    takeOver()
    setDepth('natal')
    setOpen(INITIAL_OPEN)
    setPickedDecade(null)
    setPickedYear(null)
    setPickedMonth(null)
    setPickedDay(null)
    setPickedHour(null)
    onChange(next)
  }
  const shows = (kind: LayerKind) => layers.some((l) => l.kind === kind)
  // Following the 解读 (docs/rfc/RFC-ai-date-sync.md §3.3): a time it names shown as its 大限 down to its
  // level, the board's 运限 to that level (§2.1); the 时辰 is left as it is (the steps read no 流时)
  const follow = useChartFollow<Picks>({
    chart,
    section: 'ziwei-fortune',
    block: 'start',
    full: fullChart,
    tempFull,
    picks: () => ({ depth, pickedDecade, pickedYear, pickedMonth, pickedDay, open }),
    // set at once, not crossfaded: the page scrolls to the 运限 as they change
    show: (g) => {
      const p = ziweiPicksAt(chart, g.at, g.level)
      const deep = LAYER_ORDER.indexOf(p.depth)
      setPickedDecade(p.decade)
      setPickedYear(p.year)
      setPickedMonth(p.month)
      setPickedDay(p.day)
      setDepth(p.depth)
      // the rows down to the level gone to opened, to see it picked
      setOpen((o) => ({ ...o, ...Object.fromEntries(LAYER_ORDER.slice(0, deep + 1).map((k) => [ROW_OF[k], true])) }))
    },
    restore: (b) => {
      setDepth(b.depth)
      setPickedDecade(b.pickedDecade)
      setPickedYear(b.pickedYear)
      setPickedMonth(b.pickedMonth)
      setPickedDay(b.pickedDay)
      setOpen(b.open)
    },
  })
  const { takeOver } = follow
  /** Whether a level's pick was brought by the 解读 */
  const followed = (kind: LayerKind) => kind !== 'hourly' && follow.followed(GO_LEVEL[kind])
  // 格局: the patterns the chart forms; hovering or picking one lights up its palaces on the board
  // (in place of a palace's 三方四正)
  const patterns = useMemo(() => findPatterns(chart), [chart])
  const aiPrompt = useMemo(() => ziweiPrompt(chart, patterns, input, schools), [chart, patterns, input, schools])
  // AI 解读 about one 方面 and one time: that time's 运限 (流年 from 正月初一)
  const aiAsk = useMemo((): AiAsk => {
    const now = new Date()
    return {
      times: 'chart',
      today: { year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() },
      thisYear: lunarYearOf(now),
      build: (focus) => ziweiPrompt(chart, patterns, input, schools, now, focus),
      steps: (focus) => ziweiStepped(chart, patterns, input, schools, focus, chartName(input, buildBazi(input)), now),
    }
  }, [chart, patterns, input, schools])
  const patternPick = usePick<string>()
  const litPattern = patterns.find((pt) => pt.name === patternPick.active)
  // 天书: with nothing picked, the 命宫's own 三方四正 is drawn, resting, as the scene's light
  const soulBranch = Object.values(chart.palaces).find((p) => p.isSoul)!.branch
  const sfFrom = active ?? (tianshu && mode === 'sanfang' && !litPattern ? soulBranch : null)
  const resting = sfFrom !== null && !active
  // 天书's 起盘: the 命宫 alone, then its 三方四正, then the other palaces, then the 生年四化
  const soulSf = sanFangSiZheng(soulBranch)
  const castLayer = (branch: string) =>
    branch === soulBranch ? 'cast-l1' : branch === soulSf.opposite || soulSf.trines.includes(branch) ? 'cast-l2' : 'cast-l3'
  // back to 简洁 from 详细 for a while (following the 解读): the scene shown at once, not cast again
  const cast = useCasting(`${chart.chineseDate} ${chart.gender} ${soulBranch}`, 4, scene && !follow.quietScene)
  const birthMutagens = Object.values(chart.palaces)
    .flatMap((p) => [...p.major, ...p.minor])
    .filter((s) => s.mutagen)
    .sort((a, b) => '禄权科忌'.indexOf(a.mutagen!) - '禄权科忌'.indexOf(b.mutagen!))
  const captions = [
    t('第一重 · 命宫在{branch}，{stars}', {
      branch: term(soulBranch),
      stars: chart.palaces[soulBranch].major.map((s) => term(s.name)).join(' ') || t('命无正曜'),
    }),
    t('第二重 · 三方四正：{palaces}', { palaces: [soulSf.opposite, ...soulSf.trines].map((b) => term(chart.palaces[b].name)).join(t('、')) }),
    t('第三重 · 十二宫'),
    t('第四重 · 生年四化：{list}', { list: birthMutagens.map((s) => `${term(s.name)}${term(`化${s.mutagen}`)}`).join(' ') }),
  ]
  const roles = useMemo(() => {
    if (!sfFrom || mode !== 'sanfang' || litPattern) return null
    const { opposite, trines } = sanFangSiZheng(sfFrom)
    return new Map<string, Role>([
      [sfFrom, 'self'],
      [opposite, 'opposite'],
      [trines[0], 'trine'],
      [trines[1], 'trine'],
    ])
  }, [sfFrom, mode, litPattern])
  // 四化飞星: the hovered palace's four 飞化, and the 禄权科忌 each palace receives from it
  const flies = mode === 'feihua' && active ? chart.palaces[active].flies : null
  const boardRef = useRef<HTMLDivElement>(null)
  const boardSize = useSize(boardRef)
  const summary = mode === 'feihua' ? <FeiHuaSummary chart={chart} active={active} /> : <SanFangSummary chart={chart} active={active} />

  // The 运限 rows (dozens of tyme4ts dates) only change with the picks, not with a palace being
  // hovered: made again only when what they show changes
  const fortunes = useMemo(
    () => (
        <section className="card fortunes ziwei-fortunes" id="ziwei-fortune">
          <div className="fortunes-head">
            <h3>
              <TitleMark />
              {term('运限')}
            </h3>
            {follow.tag}
            <div className="seg small" role="group" aria-label={t('叠加到')}>
              {DEPTHS.map((d) => (
                <button
                  key={d.value}
                  className={depth === d.value ? 'on' : undefined}
                  onClick={() => {
                    takeOver()
                    smoothUpdate('ziwei', () => setDepth(d.value))
                  }}
                >
                  {term(d.label)}
                </button>
              ))}
            </div>
          </div>
          <FortuneRow
            title={term('大限')}
            summary={`${t('{from}–{to}岁', { from: decade.range[0], to: decade.range[1] })} · ${decade.stem}${decade.branch} · ${term(decade.palace)}`}
            open={open.decade}
            onToggle={() => toggle('decade')}
          >
            <div className="fortune-row decades" data-sounds="gong">
              {chart.decades.map((d, i) => (
                <button
                  key={d.branch}
                  className={[
                    'fortune',
                    i === currentDecade && 'current',
                    shows('decadal') && i === decadeIndex && 'selected',
                    shows('decadal') && i === decadeIndex && followed('decadal') && 'followed',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  onClick={() => pickDecade(i)}
                >
                  <small>
                    {d.range[0]}–{d.range[1]}
                  </small>
                  <small className="muted">{d.years[0]}</small>
                  <strong>
                    {d.stem}
                    {d.branch}
                  </strong>
                  <small>{term(d.palace)}</small>
                </button>
              ))}
            </div>
          </FortuneRow>
          <FortuneRow
            title={term('流年')}
            summary={`${year} ${yearGanzhi(year)} · ${t('{age}岁', { age: year - chart.birthYear + 1 })}`}
            open={open.year}
            onToggle={() => toggle('year')}
          >
            <div className="fortune-row" data-sounds="shang">
              {decade.years.map((y) => (
                <button
                  key={y}
                  className={['fortune', y === today.year && 'current', shows('yearly') && y === year && 'selected', shows('yearly') && y === year && followed('yearly') && 'followed']
                    .filter(Boolean)
                    .join(' ')}
                  onClick={() => pickYear(y)}
                >
                  <small>{y}</small>
                  <small className="muted">{t('{age}岁', { age: y - chart.birthYear + 1 })}</small>
                  <strong>{yearGanzhi(y)}</strong>
                </button>
              ))}
            </div>
          </FortuneRow>
          <FortuneRow
            title={term('流月')}
            summary={`${term(monthInfo(year, month).name)} ${monthInfo(year, month).ganzhi}`}
            open={open.month}
            onToggle={() => toggle('month')}
          >
            <div className="fortune-row months" data-sounds="jue">
              {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => {
                const info = monthInfo(year, m)
                return (
                  <button
                    key={m}
                    className={[
                      'fortune',
                      year === today.year && m === today.month && 'current',
                      shows('monthly') && m === month && 'selected',
                      shows('monthly') && m === month && followed('monthly') && 'followed',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    onClick={() => pickMonth(m)}
                  >
                    <small>{term(info.name)}</small>
                    <strong>{info.ganzhi}</strong>
                  </button>
                )
              })}
            </div>
          </FortuneRow>
          <FortuneRow
            title={term('流日')}
            summary={`${dayInfo(year, month, day).name} ${dayInfo(year, month, day).ganzhi}`}
            open={open.day}
            onToggle={() => toggle('day')}
          >
            <div className="fortune-row days" data-sounds="zhi">
              {Array.from({ length: daysInMonth(year, month) }, (_, i) => i + 1).map((d) => {
                const info = dayInfo(year, month, d)
                return (
                  <button
                    key={d}
                    className={[
                      'fortune',
                      isThisMonth && d === today.day && 'current',
                      shows('daily') && d === day && 'selected',
                      shows('daily') && d === day && followed('daily') && 'followed',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    onClick={() => pickDay(d)}
                  >
                    <small>{info.name}</small>
                    <strong>{info.ganzhi}</strong>
                  </button>
                )
              })}
            </div>
          </FortuneRow>
          <FortuneRow
            title={term('流时')}
            summary={`${term(hourInfo(year, month, day, hour).name)} ${hourInfo(year, month, day, hour).ganzhi}`}
            open={open.hour}
            onToggle={() => toggle('hour')}
          >
            <div className="fortune-row months" data-sounds="yu">
              {Array.from({ length: 12 }, (_, i) => i).map((h) => {
                const info = hourInfo(year, month, day, h)
                return (
                  <button
                    key={h}
                    className={[
                      'fortune',
                      isToday && h === today.hour && 'current',
                      shows('hourly') && h === hour && 'selected',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    onClick={() => pickHour(h)}
                  >
                    <small>{term(info.name)}</small>
                    <strong>{info.ganzhi}</strong>
                  </button>
                )
              })}
            </div>
          </FortuneRow>
          <p className="muted row-note">
            {t('流年按{start}换年（可在流派设置中切换）；流月按 iztro 的斗君起月；流日、流时以农历日和时辰为准（子时取当日早子时）。', {
              start: term(schools.horoscopeDivide === 'exact' ? '立春' : '正月初一'),
            })}
          </p>
        </section>
    ),
    // The handlers read only these (and state setters)
    [chart, decadeIndex, year, month, day, hour, depth, open, today, currentDecade, isThisMonth, isToday, language, script, schools, follow.shown],
  )
  // 流派设置: in the birth form, or in 天书 by the chart's switches (SchoolsMenu)
  const schoolsPanel = <SchoolSettingsPanel registry={ZIWEI_SCHOOLS} settings={schools} onChange={onSchoolsChange} />
  // The birth form: over the page, or in 天书 in the 命盘 drawer (DrawerBirth)
  const birthForm = (
    <BirthForm
      folding={!tianshu}
      input={birth}
      onChange={update}

      schoolsPanel={schoolsPanel}
      withSchools={!tianshu}
    />
  )
  return (
    <div className="bazi-layout">
      {/* 天书: the birth is chosen in the 命盘 drawer, the chart being the scene here */}
      {tianshu ? <DrawerBirth>{birthForm}</DrawerBirth> : birthForm}
      <SectionNav
        items={[
          ['ziwei-board', t('盘面')],
          // 简洁 (天书) is the scene and its reading: the 格局 and 运限 come with 详细
          ...(scene ? [] : ([['ziwei-patterns', term('格局')], ['ziwei-fortune', term('运限')]] as [string, string][])),
        ]}
      />
      <section className={`card${scene ? ' scene' : ''}`} id="ziwei-board" data-stage={cast.stageAttr}>
        <div className="zw-toolbar">
          {/* 天书: the birth, opening the 命盘 drawer, and 流派设置, by the switches */}
          {tianshu && <BirthChip input={input} />}
          {tianshu && <SchoolsMenu panel={schoolsPanel} />}
          {!scene && (
          <div className="seg small" role="group" aria-label={t('宫位显示')}>
            {(
              [
                ['sanfang', '三方四正'],
                ['feihua', '四化飞星'],
              ] as const
            ).map(([value, label]) => (
              <button key={value} className={mode === value ? 'on' : undefined} onClick={() => setMode(value)}>
                {term(label)}
              </button>
            ))}
          </div>
          )}
          {/* 简洁 / 详细 last, at the right, as on the other pages */}
          <ChartViewSwitch
            full={fullChart}
            onToggle={() => {
              follow.switched()
              if (tianshu) smoothUpdate('chart-view', toggleFullChart)
              else toggleFullChart()
            }}
          />
        </div>
        {scene ? (
          <ZiweiScene
            chart={chart}
            wheel={<ZiweiWheel chart={chart} roles={roles} resting={resting} lit={litPattern?.palaces} castLayer={castLayer} pick={palacePick.props} />}
            cast={<CastLine cast={cast} captions={captions} />}
            patterns={patterns}
            pickPattern={patternPick.props}
            litPattern={litPattern?.name}
          />
        ) : (
        <>
        <div className="ziwei-scroll">
          <div
            ref={boardRef}
            className={`ziwei-board color-${ziweiColor}${roles ? ' sf-active' : ''}${resting ? ' sf-resting' : ''}${flies ? ' fx-active' : ''}${litPattern ? ` pt-active pt-${litPattern.kind}` : ''}`}
          >
            {Object.values(chart.palaces).map((p) => (
              <Palace
                key={p.branch}
                palace={p}
                role={roles?.get(p.branch)}
                fly={flies && (p.branch === active ? 'src' : flyInto(flies, p.branch))}
                showSelf={mode === 'feihua'}
                full={fullChart}
                // 四化飞星 goes by the palaces' stems: shown then in 简洁 too
                showStem={fullChart || mode === 'feihua'}
                layers={layers}
                pick={palacePick.props}
                lit={!!litPattern?.palaces.includes(p.branch)}
                castLayer={tianshu ? castLayer(p.branch) : undefined}
              />
            ))}
            {sfFrom && mode === 'sanfang' && !litPattern && <SanFangLines key={sfFrom} branch={sfFrom} />}
            {active && flies && boardSize && <FeiHuaLines from={active} flies={flies} size={boardSize} />}
            {/* 天书: a palace picked, its 三方四正 takes the ring's place (on a phone, the palace's detail does) */}
            <div className={`ziwei-center cast-l3${tianshu && active ? ' sf-open' : ''}`}>
              <div className="zc-title">
                <strong>{chart.gender === '男' ? term('乾造') : term('坤造')}</strong>
                <span>{term(chart.fiveElementsClass)}</span>
              </div>
              <dl className="kv">
                <dt className="zc-extra">{t('阳历')}</dt>
                <dd className="zc-extra">{input.hourGuess ? `${dateText(language, input)} ${t('假设{branch}时', { branch: term(input.hourGuess) })}` : solarText(input, english)}</dd>
                {chart.trueSolar && (
                  <>
                    <dt className="zc-birth">{t('真太阳时')}</dt>
                    <dd className="zc-birth">{solarText(chart.trueSolar.time, english)}</dd>
                  </>
                )}
                <dt className="zc-birth">{term('农历')}</dt>
                <dd className="zc-birth">
                  {term(chart.lunarText)} {term(chart.time)}
                </dd>
                <dt>{term('四柱')}</dt>
                <dd>{chart.chineseDate}</dd>
                <dt>{term('命主')}</dt>
                <dd>{term(chart.soul)}</dd>
                <dt>{term('身主')}</dt>
                <dd>{term(chart.body)}</dd>
                {layers.map((l) => (
                  <LayerRow key={l.kind} layer={l} target={{ year, month, day, hour }} />
                ))}
                <dt className="zc-extra">{t('生肖 · 星座')}</dt>
                <dd className="zc-extra">
                  {term(chart.zodiac)} · {t(chart.sign)}
                </dd>
              </dl>
              {(!tianshu || active) && summary}
            </div>
          </div>
        </div>
        </>
        )}
        {active && (
          <PalaceDetail
            chart={chart}
            branch={active}
            layers={layers}
            colour={ziweiColor}
            onClose={palacePick.clear}
          />
        )}
        {!scene && (
        <div className="zw-legends">
          {layers.length > 0 && (
            <div className="zc-legend">
              {layers.map((l) => (
                <span key={l.kind} className={`mutagen lm-${l.kind}`}>
                  {LAYER_NAME[l.kind]}
                </span>
              ))}
              <span className="muted">{t('运限四化、流耀与宫名')}</span>
            </div>
          )}
          <div className="zc-legend">
            {(['禄', '权', '科', '忌'] as const).map((m) => (
              <span key={m} className={`mutagen m-${m}`}>
                {term(m)}
              </span>
            ))}
            <span className="muted">{t('生年四化')}</span>
          </div>
          <div className="zc-legend">
            {ziweiColor === 'element' ? (
              ELEMENTS.map((e) => (
                <span key={e} className={`el-${e}`}>
                  {e}
                </span>
              ))
            ) : (
              <>
                <span className="luck-major">{t('主星')}</span>
                <span className="luck-good">{t('吉星')}</span>
                <span className="luck-bad">{t('煞星')}</span>
              </>
            )}
            <div className="seg small zc-colour" role="group" aria-label={t('紫微星曜配色')}>
              {(
                [
                  ['element', t('按五行')],
                  ['luck', t('按吉凶')],
                ] as const
              ).map(([value, label]) => (
                <button key={value} type="button" className={ziweiColor === value ? 'on' : undefined} aria-pressed={ziweiColor === value} onClick={() => onColourChange(value)}>
                  {label}
                </button>
              ))}
            </div>
          </div>
          {mode === 'feihua' && (
            <div className="zc-legend">
              <span className="mutagen fly self m-禄">↑{term('禄')}</span>
              <span className="muted">{t('宫干自化（离心）')}</span>
            </div>
          )}
          <div className="zc-legend muted">
            {mode === 'feihua' ? (
              <span>{t('悬停或点按宫位，看它的宫干把禄权科忌飞入哪一宫')}</span>
            ) : (
              <span>{fill(t('悬停或点按宫位看{tip}，悬停或点按星曜看解释'), 'tip', <SanFangTip />)}</span>
            )}
          </div>
        </div>
        )}
        <p className="muted row-note ziwei-credit">
          {fill(
            schools.algorithm === 'zhongzhou'
              ? t('命盘由 {iztro} 排出（中州派安星法）· 仅供参考')
              : t('命盘由 {iztro} 排出（通行版安星法）· 仅供参考'),
            'iztro',
            <a href="https://github.com/SylarLong/iztro">iztro</a>,
          )}
        </p>
      </section>

      {!scene && <Patterns patterns={patterns} pick={patternPick.props} lit={litPattern?.name} />}

      {!scene && fortunes}

      {/* At the right edge, opened over the page when wanted */}
      <RightDrawer label={t('解读')} {...follow.drawer}>
        <ZiweiReadingCard chart={chart} />
        <AiAnalysis id="ziwei-ai" prompt={aiPrompt} ask={{ ...aiAsk, full: fullChart && !tempFull.on, goTo: follow.goTo, shown: follow.shown }} />
      </RightDrawer>
      {follow.bar}
    </div>
  )
}

/** The 运限 as picked, kept to go back to after following the 解读 */
interface Picks {
  depth: Depth
  pickedDecade: number | null
  pickedYear: number | null
  pickedMonth: number | null
  pickedDay: number | null
  open: typeof INITIAL_OPEN
}
/** A 运限 layer as a level the 解读 goes to */
const GO_LEVEL: Record<Exclude<LayerKind, 'hourly'>, GoToLevel> = { decadal: 'decade', yearly: 'year', monthly: 'month', daily: 'day' }

const KIND_LABEL: Record<ZiweiPattern['kind'], string> = { good: '吉格', bad: '凶格', neutral: '结构' }

/** 格局: each pattern the chart forms, what makes it here, and what strengthens or breaks it */
function Patterns({ patterns, pick, lit }: { patterns: ZiweiPattern[]; pick: (name: string) => Record<string, unknown>; lit?: string }) {
  const term = useTerm()
  const t = useT()
  const { language } = useSettings()
  const say = (text: string) => (language === 'en' ? patternText(language, text) : term(text))
  return (
    <section className="card zw-patterns-card" id="ziwei-patterns">
      <h3>
        <TitleMark />
        {term('格局')}
      </h3>
      {patterns.length ? (
        <div className="zw-patterns" data-sounds="shang">
          {patterns.map((pt) => (
            <button key={pt.name} type="button" className={`zw-pattern pt-${pt.kind}${lit === pt.name ? ' on' : ''}`} aria-pressed={lit === pt.name} {...pick(pt.name)}>
              <span className="pt-head">
                <strong>{term(pt.name)}</strong>
                <span className="pt-kind">{t(KIND_LABEL[pt.kind])}</span>
              </span>
              <span className="pt-rule">{say(pt.rule)}</span>
              {pt.verse && <span className="pt-verse">{language === 'en' ? `“${say(pt.verse)}”` : `「${term(pt.verse)}」`}</span>}
              <span className="pt-meaning">{say(pt.meaning)}</span>
              {pt.plus.length > 0 && (
                <span className="pt-plus">
                  <b>{t('加分')}</b>
                  {say(pt.plus.join('；'))}
                </span>
              )}
              {pt.minus.length > 0 && (
                <span className="pt-minus">
                  <b>{t('破格')}</b>
                  {say(pt.minus.join('；'))}
                </span>
              )}
            </button>
          ))}
        </div>
      ) : (
        <p className="muted">{t('命宫与它的三方四正、夹宫没有构成常见的格局。')}</p>
      )}
      <p className="muted row-note">
        {t('按《紫微斗数全书》《骨髓赋》的通行定义，看命宫与它的三方四正、夹宫；「加分」「破格」只列盘上看得到的条件（星曜、庙旺与生年四化）。悬停或点按一个格局，盘上标出它所在的宫位。仅供参考。')}
      </p>
    </section>
  )
}

/** Centre-panel line naming a 运限 layer, e.g. 流年 2026 丙午 */
function LayerRow({ layer: l, target: t }: { layer: ZiweiLayer; target: HoroscopeTarget }) {
  const term = useTerm()
  const when: Record<LayerKind, string> = {
    decadal: '',
    yearly: `${t.year} `,
    monthly: `${term(monthInfo(t.year, t.month).name)} `,
    daily: `${dayInfo(t.year, t.month, t.day).name} `,
    hourly: `${term(hourInfo(t.year, t.month, t.day, t.hour).name)} `,
  }
  return (
    <>
      <dt className={`fl-${l.kind}`}>{term(LAYER_NAME[l.kind])}</dt>
      <dd>
        {when[l.kind]}
        {l.stem}
        {l.branch}
      </dd>
    </>
  )
}

/** Where a palace's 三方四正 line meets the centre square, in board units (each palace is 1×1). */
function anchor(branch: string): [number, number] {
  const [row, col] = BOARD[branch]
  const clamp = (n: number) => Math.min(Math.max(n, 1), 3)
  return [clamp(col - 0.5), clamp(row - 0.5)]
}

/** Lines across the centre: a triangle for the 三合 and a line to the 对宫. */
function SanFangLines({ branch }: { branch: string }) {
  const { opposite, trines } = sanFangSiZheng(branch)
  const [self, opp, t1, t2] = [branch, opposite, ...trines].map(anchor)
  return (
    <svg className="sf-lines cast-l2" viewBox="0 0 4 4" preserveAspectRatio="none" aria-hidden="true">
      <polygon pathLength={1} points={[self, t1, t2].map((p) => p.join(',')).join(' ')} />
      <line x1={self[0]} y1={self[1]} x2={opp[0]} y2={opp[1]} />
    </svg>
  )
}

const ROLE_LABEL: Record<Role, string> = {
  self: '本宫',
  opposite: '对宫',
  trine: '三合',
}

/** The 飞化 landing in a palace, or null for none (so an untouched palace's props stay the same) */
function flyInto(flies: ZiweiFly[], branch: string) {
  const hits = flies.filter((f) => f.to === branch)
  return hits.length ? hits : null
}

/** A palace redraws only when its own props change, not whenever another one is hovered */
const Palace = memo(PalaceView)

/**
 * The palace picked out, written large under the board: on a phone, where the board's stars are a
 * character a line at 9–12px, a tap on a palace reads it here (CSS shows it only on narrow screens).
 * Marked data-pick, so a tap inside it keeps the palace picked.
 */
function PalaceDetail({
  chart,
  branch,
  layers,
  colour,
  onClose,
}: {
  chart: ReturnType<typeof buildZiwei>
  branch: string
  layers: ZiweiLayer[]
  colour: string
  onClose: () => void
}) {
  const t = useT()
  const term = useTerm()
  const p = chart.palaces[branch]
  const { opposite, trines } = sanFangSiZheng(branch)
  const name = (b: string) => term(chart.palaces[b].name)
  const flowStars = layers.flatMap((l) => l.stars[branch].map((s) => ({ kind: l.kind, star: s })))
  return (
    <section className={`zw-palace-detail color-${colour}`} data-pick="" aria-label={term(p.name)}>
      <div className="zpd-head">
        <strong>{term(p.name)}</strong>
        {p.isBody && <span className="body-tag">{term('身')}</span>}
        <span className="zpd-gz">
          {p.stem}
          {p.branch}
        </span>
        <span className="muted">
          {t('大限 {from}–{to} 岁', { from: p.decadal[0], to: p.decadal[1] })} · {term(p.changsheng)}
        </span>
        <button type="button" className="ghost zpd-close" aria-label={t('关闭')} onClick={onClose}>
          ✕
        </button>
      </div>
      <dl className="zpd-list">
        <dt>{term('主星')}</dt>
        <dd className="stars-major">
          {p.major.length
            ? p.major.map((s) => <StarItem key={s.name} star={s} layers={layers} />)
            : t('无主星，借对宫{palace}的星曜', { palace: name(opposite) })}
        </dd>
        {p.minor.length > 0 && (
          <>
            <dt>{term('辅星')}</dt>
            <dd className="stars-minor">
              {p.minor.map((s) => (
                <StarItem key={s.name} star={s} layers={layers} />
              ))}
            </dd>
          </>
        )}
        {p.adjective.length > 0 && (
          <>
            <dt>{term('杂曜')}</dt>
            <dd className="zpd-adj">{p.adjective.map((s) => term(s.name)).join(' ')}</dd>
          </>
        )}
        {flowStars.length > 0 && (
          <>
            <dt>{t('流耀')}</dt>
            <dd>
              {flowStars.map(({ kind, star: s }) => (
                <span key={kind + s.name} className={`flow-star fl-${kind}`}>
                  {term(s.name)}
                </span>
              ))}
            </dd>
          </>
        )}
        <dt>{term('宫干四化')}</dt>
        <dd>
          {p.flies
            .map((f) =>
              t('{star}化{mutagen}入{palace}', { star: term(f.star), mutagen: term(f.mutagen), palace: f.to === branch ? t('本宫') : name(f.to) }),
            )
            .join('，')}
        </dd>
        <dt>{term('三方四正')}</dt>
        <dd>
          {t('对宫{a}，三合{b}、{c}', { a: name(opposite), b: name(trines[0]), c: name(trines[1]) })}
        </dd>
      </dl>
    </section>
  )
}

function PalaceView({
  palace: p,
  role,
  fly,
  showSelf,
  full,
  showStem,
  layers,
  pick,
  lit,
  castLayer,
}: {
  palace: ZiweiPalace
  /** 天书's 起盘: the layer the palace comes in on */
  castLayer?: string
  /** 详细: the 杂曜 and the 长生十二神 too */
  full: boolean
  /** The palace's 干支 */
  showStem: boolean
  role?: Role
  /** One of the palaces of the 格局 picked out */
  lit?: boolean
  /** 四化飞星: 'src' for the hovered palace, else the 飞化 landing here */
  fly?: 'src' | ZiweiFly[] | null
  /** Mark the 自化 of this palace's own 天干 */
  showSelf: boolean
  layers: ZiweiLayer[]
  /** Props that light up a palace (usePick's) */
  pick: (branch: string) => Record<string, unknown>
}) {
  const incoming = Array.isArray(fly) ? fly : []
  const selfFlies = showSelf ? p.flies.filter((f) => f.to === p.branch) : []
  const marks = (name: string) => ({
    flown: incoming.filter((f) => f.star === name).map((f) => f.mutagen),
    self: selfFlies.filter((f) => f.star === name).map((f) => f.mutagen),
  })
  const flyClass = fly === 'src' ? ' fx-src' : incoming.length ? ' fx-to' : ''
  const flowStars = layers.flatMap((l) => l.stars[p.branch].map((s) => ({ kind: l.kind, star: s })))
  const term = useTerm()
  const t = useT()
  const [row, col] = BOARD[p.branch]
  return (
    <div
      className={`palace${p.isSoul ? ' soul' : ''}${role ? ` sf-${role}` : ''}${flyClass}${lit ? ' pt-on' : ''}${castLayer ? ` ${castLayer}` : ''}`}
      style={{ gridRow: row, gridColumn: col }}
      tabIndex={0}
      data-sound="yu"
      aria-label={t('{palace}，{ganzhi}', { palace: term(p.name), ganzhi: p.stem + p.branch })}
      // As the 八字 highlight: hover or focus lights it up, a click keeps it
      {...pick(p.branch)}
    >
      {role && <span className="sf-tag">{ROLE_LABEL[role]}</span>}
      {fly === 'src' && <span className="sf-tag fx-tag">{t('{stem}干飞出', { stem: p.stem })}</span>}
      {incoming.length > 0 && (
        <span className="sf-tag fx-tag">{t('{mutagens}入', { mutagens: incoming.map((f) => term(f.mutagen)).join('') })}</span>
      )}
      <div className="palace-stars">
        <div className="stars-major">
          {p.major.map((s) => (
            <StarItem key={s.name} star={s} layers={layers} {...marks(s.name)} />
          ))}
        </div>
        <div className="stars-minor">
          {p.minor.map((s) => (
            <StarItem key={s.name} star={s} layers={layers} {...marks(s.name)} />
          ))}
        </div>
        {full && (
          <div className="stars-adj">
            {p.adjective.map((s) => (
              <StarTip key={s.name} star={s} className="star-name" />
            ))}
          </div>
        )}
        {flowStars.length > 0 && (
          <div className="stars-flow">
            {flowStars.map(({ kind, star: s }) => (
              <span key={kind + s.name} className={`flow-star fl-${kind}`}>
                {term(s.name)}
              </span>
            ))}
          </div>
        )}
      </div>
      {layers.length > 0 && (
        <div className="layer-tags">
          {layers.map((l) => (
            <span key={l.kind} className={`layer-tag lm-${l.kind}${l.palaceNames[p.branch] === '命宫' ? ' soul' : ''}`}>
              {LAYER_CHAR[l.kind]}
              {term(l.palaceNames[p.branch].slice(0, 1))}
            </span>
          ))}
        </div>
      )}
      <div className="palace-foot">
        <span className="palace-decadal">
          {p.decadal[0]}–{p.decadal[1]}
        </span>
        <span className="palace-name">
          {term(p.name)}
          {p.isBody && <span className="body-tag">{term('身')}</span>}
        </span>
        {showStem && (
          <span className="palace-gz">
            {p.stem}
            {p.branch}
          </span>
        )}
      </div>
      {full && <span className="palace-cs">{term(p.changsheng)}</span>}
    </div>
  )
}

function StarItem({
  star: s,
  layers,
  flown = [],
  self = [],
}: {
  star: ZiweiStar
  layers: ZiweiLayer[]
  /** 四化 flown in from the hovered palace */
  flown?: string[]
  /** 自化 by this palace's own 天干 */
  self?: string[]
}) {
  const term = useTerm()
  return (
    <span className="star-item">
      <StarTip star={s} className={`star-name luck-${s.luck}${s.element ? ` el-${s.element}` : ''}`} />
      {s.brightness && <small className="star-bright">{term(s.brightness)}</small>}
      {s.mutagen && <span className={`mutagen m-${s.mutagen}`}>{term(s.mutagen)}</span>}
      {layers.map(
        (l) =>
          l.mutagens[s.name] && (
            <span
              key={l.kind}
              className={`mutagen lm-${l.kind}`}
              title={`${LAYER_NAME[l.kind]}化${l.mutagens[s.name]}`}
            >
              {term(l.mutagens[s.name])}
            </span>
          ),
      )}
      {flown.map((m) => (
        <span key={`f${m}`} className={`mutagen fly m-${m}`} title={`飞化${m}`}>
          {term(m)}
        </span>
      ))}
      {self.map((m) => (
        <span key={`s${m}`} className={`mutagen fly self m-${m}`} title={`自化${m}`}>
          ↑{term(m)}
        </span>
      ))}
    </span>
  )
}

/** Centre-panel summary of the selected palace's 三方四正, or a hint when none is selected. */
function SanFangSummary({ chart, active }: { chart: ReturnType<typeof buildZiwei>; active: string | null }) {
  const term = useTerm()
  const t = useT()
  // Hint and summary share one fixed-height slot: if the centre grew on hover, the
  // whole board would reflow under the pointer and the hover would flicker.
  if (!active)
    return (
      <div className="zc-sf-area">
        <p className="zc-hint muted">{t('悬停或点按宫位，这里会列出它的{sanfang}', { sanfang: term('三方四正') })}</p>
      </div>
    )
  const { opposite, trines } = sanFangSiZheng(active)
  const rows: [Role, string][] = [
    ['self', active],
    ['opposite', opposite],
    ['trine', trines[0]],
    ['trine', trines[1]],
  ]
  return (
    <div className="zc-sf-area">
      <div className="zc-sanfang" key={active}>
        <strong>{term('三方四正')}</strong>
        {rows.map(([role, b]) => {
          const p = chart.palaces[b]
          return (
            <div key={b} className={`zc-sf-row sf-${role}`}>
              <span className="zc-sf-role">{ROLE_LABEL[role]}</span>
              <b>{term(p.name)}</b>
              <span className="muted">
                {p.major.length
                  ? p.major.map((s) => term(s.name)).join(' ')
                  : t('空宫，借对宫 {stars}', {
                      stars: chart.palaces[sanFangSiZheng(b).opposite].major.map((s) => term(s.name)).join(' '),
                    })}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

/** Width and height of an element, kept current as it resizes. */
function useSize(ref: RefObject<HTMLElement | null>): [number, number] | null {
  const [size, setSize] = useState<[number, number] | null>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const measure = () => setSize([el.clientWidth, el.clientHeight])
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [ref])
  return size
}

/**
 * Arrows across the centre from the hovered palace to each palace its 天干
 * flies a 四化 into, in the 四化 colours. Drawn in pixels (not the 4×4 units
 * of the 三方四正 lines) so the arrowheads keep their shape on any board.
 * Several 四化 into one palace fan out side by side; 自化 have no arrow.
 */
function FeiHuaLines({ from, flies, size: [w, h] }: { from: string; flies: ZiweiFly[]; size: [number, number] }) {
  const px = (b: string): [number, number] => {
    const [x, y] = anchor(b)
    return [(x * w) / 4, (y * h) / 4]
  }
  const [x0, y0] = px(from)
  const out = flies.filter((f) => f.to !== from)
  return (
    <svg className="fx-lines" viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      {out.map((f) => {
        const same = out.filter((g) => g.to === f.to)
        const k = same.indexOf(f) - (same.length - 1) / 2
        const [x1, y1] = px(f.to)
        const len = Math.hypot(x1 - x0, y1 - y0) || 1
        const [ux, uy] = [(x1 - x0) / len, (y1 - y0) / len]
        // Side-by-side offset, and a little room at each end
        const [ox, oy] = [-uy * k * 7, ux * k * 7]
        const a = [x0 + ox + ux * 6, y0 + oy + uy * 6]
        const b = [x1 + ox - ux * 4, y1 + oy - uy * 4]
        const head = [
          b,
          [b[0] - ux * 9 - uy * 4.5, b[1] - uy * 9 + ux * 4.5],
          [b[0] - ux * 9 + uy * 4.5, b[1] - uy * 9 - ux * 4.5],
        ]
        return (
          <g key={f.mutagen} className={`fx-${f.mutagen}`}>
            <line x1={a[0]} y1={a[1]} x2={b[0] - ux * 6} y2={b[1] - uy * 6} />
            <polygon points={head.map((p) => p.join(',')).join(' ')} />
          </g>
        )
      })}
      <circle className="fx-origin" cx={x0} cy={y0} r={4} />
    </svg>
  )
}

/** Centre-panel list of the hovered palace's 宫干四化, or a hint when none is hovered. */
function FeiHuaSummary({ chart, active }: { chart: ReturnType<typeof buildZiwei>; active: string | null }) {
  const term = useTerm()
  const t = useT()
  if (!active)
    return (
      <div className="zc-sf-area">
        <p className="zc-hint muted">{t('悬停或点按宫位，这里会列出它的宫干四化飞入哪一宫')}</p>
      </div>
    )
  const p = chart.palaces[active]
  return (
    <div className="zc-sf-area">
      <div className="zc-sanfang" key={active}>
        <strong>{t('{palace} {stem}干{sihua}', { palace: term(p.name), stem: p.stem, sihua: term('四化') })}</strong>
        {p.flies.map((f) => (
          <div key={f.mutagen} className="zc-sf-row">
            <span className={`mutagen m-${f.mutagen}`}>{term(f.mutagen)}</span>
            <b>{term(f.star)}</b>
            <span className="muted">
              {f.to === active ? '自化' : t('入{palace}', { palace: term(chart.palaces[f.to].name) })}
              {f.mutagen === '忌' && ` · ${t('冲{palace}', { palace: term(chart.palaces[sanFangSiZheng(f.to).opposite].name) })}`}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}
