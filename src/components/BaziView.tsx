import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react'
import { ChartViewSwitch, useChartFull } from './ChartViewSwitch'
import { BaziHero } from './BaziHero'
import { smoothUpdate } from './smoothUpdate'
import { FortuneRow } from './FortuneRow'
import { TitleMark } from './Logo'
import { BaziReadingCard } from './BaziReadingCard'
import { SectionNav } from './SectionNav'
import { AiAnalysis } from './AiAnalysis'
import { RightDrawer, drawerCovers } from './RightDrawer'
import { useGoToText } from './AiSteps'
import { baziPicksAt, type ChartGoTo } from '../lib/chartTime'
import { baziPrompt, baziYearOf } from '../ai/prompts'
import { baziStepped, chartName } from '../ai/steps'
import type { AiAsk } from './AiAnalysis'
import { useScrollHints } from './useScrollHints'
import {
  ELEMENTS,
  buildBazi,
  currentFlowMonth,
  flowDays,
  flowMonths,
  fortunePillars,
  fortuneRelations,
  type BaziInput,
  type FortuneColumn,
} from '../lib/bazi'
import type { Relation } from '../lib/relations'
import type { SchoolSettings } from '../lib/schools'
import { Char } from './Char'
import { BirthChip, BirthForm, dateText, dateTimeText, monthDayText } from './BirthForm'
import { SchoolsMenu } from './SchoolsMenu'
import { DrawerBirth } from './SavedCharts'
import { SchoolMark, SchoolSettingsPanel } from './Schools'
import { HighlightScope, useHighlight, useTrigger } from './highlight'
import { ConceptTip } from './GlossaryTips'
import { PillarTable } from './PillarTable'
import { DEFAULT_PLACE } from '../lib/place'
import { toUtc } from '../lib/timeZone'
import { usePick } from './usePick'
import { useSettings, useT, useTerm } from '../settingsContext'

// 生辰星空 and the 五星: they bring the star catalogue and astronomy-engine, so they load apart
const loadBirthSky = () => import('./BirthSky')
const BirthSky = lazy(() => loadBirthSky().then((m) => ({ default: m.BirthSky })))
const FiveStars = lazy(() => loadBirthSky().then((m) => ({ default: m.FiveStars })))
const MomentNote = lazy(() => loadBirthSky().then((m) => ({ default: m.MomentNote })))

interface Props {
  input: BaziInput
  onChange: (input: BaziInput) => void
  schools: SchoolSettings
  onSchoolsChange: (schools: SchoolSettings) => void
}

export function BaziView({ input, onChange, schools, onSchoolsChange }: Props) {
  const chart = useMemo(() => buildBazi(input, schools), [input, schools])
  const aiPrompt = useMemo(() => baziPrompt(chart, schools), [chart, schools])
  // AI 解读 about one 方面 and one time: that time's 岁运 (from 立春)
  const aiAsk = useMemo((): AiAsk => {
    const now = new Date()
    return {
      times: 'chart',
      today: { year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() },
      thisYear: baziYearOf(now),
      build: (focus) => baziPrompt(chart, schools, now, focus),
      steps: (focus) => baziStepped(chart, input, schools, focus, chartName(input, chart), now),
    }
  }, [chart, schools, input])
  const term = useTerm()
  const t = useT()
  const { language, birthSky, uiStyle } = useSettings()
  const tianshu = uiStyle === 'tianshu'
  // The moment of birth on the clock at the birthplace (the sky as it was; 真太阳时 is for the 八字)
  const moment = useMemo(() => {
    const place = input.place ?? DEFAULT_PLACE
    const { year, month, day, hour, minute } = input
    return { utc: toUtc({ year, month, day, hour, minute }, place.timeZone).date, latitude: place.latitude, longitude: place.longitude }
  }, [input])
  // A 五星 (or 日, 月) pointed at in its row, picked out in the sky behind
  // The body picked out in the 五星 table and the sky above the birth: hovered, or chosen
  const skyPick = usePick<string>()
  const skyFocus = skyPick.active
  const unpicked = t('未选 · 不入盘')
  const ageText = (age: number) => t('{age}岁', { age })
  const thisYear = new Date().getFullYear()
  const currentDecade = Math.max(
    0,
    chart.decades.findIndex((d) => d.startYear <= thisYear && thisYear <= d.endYear),
  )
  // 简洁 (the stars, the 干支, 藏干, 五行 and 刑冲合会) or 详细 (all the rest too), for 原局 and 岁运 alike
  const [fullChart, toggleFullChart, tempFull] = useChartFull()
  const [picked, setPicked] = useState<number | null>(null)
  const decadeIndex = picked ?? currentDecade
  const decade = chart.decades[decadeIndex]
  const [pickedYear, setPickedYear] = useState<number | null>(null)
  const [pickedMonth, setPickedMonth] = useState<number | null>(null)
  const [pickedDay, setPickedDay] = useState<string | null>(null)
  // A 流年 shown from the 解读 can fall before the 交运 day in the year a 大运 starts: it is then in the
  // next 大运's list of years, the 大运 running that day still the one before
  const fortuneYear =
    decade.years.find((y) => y.year === pickedYear) ??
    (pickedYear !== null ? chart.decades.flatMap((d) => d.years).find((y) => y.year === pickedYear) : undefined) ??
    decade.years.find((y) => y.year === thisYear) ??
    decade.years[0]
  const dayMaster = chart.dayMaster.char
  const months = useMemo(() => flowMonths(fortuneYear.year, dayMaster), [fortuneYear.year, dayMaster])
  const todayMonth = useMemo(() => currentFlowMonth(fortuneYear.year), [fortuneYear.year])
  const month = months[pickedMonth ?? todayMonth ?? 0]
  const days = useMemo(
    () => flowDays(fortuneYear.year, month.index, dayMaster),
    [fortuneYear.year, month.index, dayMaster],
  )
  const day = days.find((d) => d.key === pickedDay) ?? days.find((d) => d.isToday) ?? days[0]

  // Clicking the picked chip again leaves that level out of the 岁运盘; picking
  // any chip of the level brings it back. The 大运 is always in.
  const [off, setOff] = useState<Record<FortuneLevel, boolean>>({ year: false, month: false, day: false })
  // Following the 解读 (docs/rfc/RFC-ai-date-sync.md §3.3): the time it showed, and the picks from before
  // the first time it did (kept however often it shows another), to go back to. Kept in memory only.
  const [follow, setFollow] = useState<{ goTo: ChartGoTo; before: Picks } | null>(null)
  // Where the drawer lies over the page: a bar at the foot of the screen, back to the reading
  const [bar, setBar] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  // Back to 简洁 from 详细 for a while: the scene is shown at once, not cast again
  const [quietScene, setQuietScene] = useState(false)
  const scrollTo = useRef<ScrollLogicalPosition | null>(null)
  // A 岁运 picked by hand: the reader has taken over
  const takeOver = () => {
    setFollow(null)
    setBar(false)
  }
  const choose = (level: FortuneLevel, again: boolean, pick: () => void) => {
    if (again && !off[level]) return setOff((o) => ({ ...o, [level]: true }))
    setOff((o) => ({ ...o, [level]: false }))
    pick()
  }
  // Picking a coarser level resets the finer ones to their defaults.
  const pickDecade = (i: number) => {
    takeOver()
    setPicked(i)
    setPickedYear(null)
    setPickedMonth(null)
    setPickedDay(null)
  }
  // 流月 and 流日 hang off the 流年: leaving it out shuts and drops them too, and
  // bringing it back opens the 流月 list to pick from.
  const pickYear = (y: number) => {
    takeOver()
    if (y === fortuneYear.year && !off.year) {
      setOff((o) => ({ ...o, year: true, month: true, day: true }))
      setOpen((o) => ({ ...o, month: false, day: false }))
      return
    }
    if (off.year) setOpen((o) => ({ ...o, month: true }))
    choose('year', false, () => {
      setPickedYear(y)
      setPickedMonth(null)
      setPickedDay(null)
    })
  }
  // 流日 hangs off the 流月 the same way.
  const pickMonth = (i: number) => {
    takeOver()
    if (i === month.index && !off.month) {
      setOff((o) => ({ ...o, month: true, day: true }))
      setOpen((o) => ({ ...o, day: false }))
      return
    }
    if (off.month) setOpen((o) => ({ ...o, day: true }))
    choose('month', false, () => {
      setPickedMonth(i)
      setPickedDay(null)
    })
  }
  const pickDay = (key: string) => {
    takeOver()
    choose('day', key === day.key, () => setPickedDay(key))
  }

  const goToText = useGoToText()
  /** Shows a time the 解读 names: its 大运 down to its level, the levels under it left out (§2.1) */
  const goTo = (g: ChartGoTo) => {
    const p = baziPicksAt(chart, g.at, g.level)
    const covers = drawerCovers()
    setFollow((f) => ({
      goTo: g,
      before: f?.before ?? { picked, pickedYear, pickedMonth, pickedDay, off, open, tempFull: tempFull.on },
    }))
    setPicked(p.decade)
    setPickedYear(p.year)
    setPickedMonth(p.month)
    setPickedDay(p.day)
    setOff(p.off)
    setOpen((o) => ({ ...o, month: o.month || !p.off.month, day: o.day || !p.off.day }))
    // 简洁 has no 岁运: 详细 for now, not kept (§4.3)
    if (!fullChart) tempFull.set(true)
    if (covers) {
      setDrawerOpen(false)
      setBar(true)
    }
    scrollTo.current = covers || !fullChart ? 'start' : 'nearest'
  }
  /** Back to the picks from before the 解读 was followed, and to 简洁 if it was */
  const goBack = () => {
    const b = follow?.before
    setFollow(null)
    setBar(false)
    if (!b) return
    setPicked(b.picked)
    setPickedYear(b.pickedYear)
    setPickedMonth(b.pickedMonth)
    setPickedDay(b.pickedDay)
    setOff(b.off)
    setOpen(b.open)
    tempFull.set(b.tempFull)
    // back to the scene of 简洁, which is the first screen
    if (tempFull.on && !b.tempFull) {
      setQuietScene(true)
      window.scrollTo?.({ top: 0 })
    }
  }
  const backToReading = () => {
    setBar(false)
    setDrawerOpen(true)
  }
  // Brought into view once shown (the 岁运 may only now be there, in 详细 for a while)
  useEffect(() => {
    const how = scrollTo.current
    if (!how || !follow) return
    scrollTo.current = null
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    document.getElementById('bazi-fortune')?.scrollIntoView?.({ block: how, behavior: reduce ? 'auto' : 'smooth' })
  }, [follow])
  // The bar goes once the reader scrolls the 岁运 out of view (it stays as the tag by the 岁运盘)
  useEffect(() => {
    if (!bar || typeof IntersectionObserver !== 'function') return
    const el = document.getElementById('bazi-fortune')
    if (!el) return
    let seen = false
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) seen = true
      else if (seen) setBar(false)
    })
    io.observe(el)
    return () => io.disconnect()
  }, [bar])
  // Another chart: nothing followed
  useEffect(() => {
    setFollow(null)
    setBar(false)
    setQuietScene(false)
  }, [chart])
  const followed = (level: FortuneLevel | 'decade') =>
    !!follow && ['decade', 'year', 'month', 'day'].indexOf(level) <= ['decade', 'year', 'month', 'day'].indexOf(follow.goTo.level)
  // A level hangs off the one above it: with that one left out, its chips cannot be picked (else a 流日
  // would go in without its 流月) until the one above is picked again
  const monthLocked = off.year
  const dayLocked = off.year || off.month
  const chipClass = (level: FortuneLevel, selected: boolean, current: boolean) =>
    ['fortune', current && 'current', selected && !off[level] && 'selected', selected && !off[level] && followed(level) && 'followed']
      .filter(Boolean)
      .join(' ')

  // 流日 → 大运, the usual 岁运盘 order (finest first), then the natal chart.
  const levels: [FortuneLevel | 'decade', FortuneColumn, string][] = [
    ['day', { label: '流日', ganzhi: day.ganzhi }, monthDayText(language, day.month, day.day)],
    ['month', { label: '流月', ganzhi: month.ganzhi }, `${month.ganzhi}月`],
    [
      'year',
      { label: '流年', ganzhi: fortuneYear.ganzhi },
      t('{year}{ganzhi}年', { year: fortuneYear.year, ganzhi: fortuneYear.ganzhi }),
    ],
    ['decade', { label: '大运', ganzhi: decade.ganzhi }, `${decade.ganzhi}${term('运')}`],
  ]
  const shown = levels.filter(([level]) => level === 'decade' || !off[level])
  const columns = shown.map(([, column]) => column)
  const combined = fortunePillars(chart, columns, schools)
  const fortuneRels = fortuneRelations(chart, columns, schools)

  // 岁运盘: phones show only the four 岁运 columns unless 合参原局 is switched on.
  const [withNatal, setWithNatal] = useState(() => window.matchMedia('(min-width: 640px)').matches)
  // With no 岁运 picked, the 岁运盘 falls back to the natal chart alone.
  const natalShown = withNatal || columns.length === 0
  const tableRef = useRef<HTMLDivElement>(null)
  useScrollHints(tableRef, `${decadeIndex}|${fortuneYear.year}|${month.index}|${day.key}|${withNatal}|${columns.length}`)

  const [open, setOpen] = useState({ decade: true, year: true, month: true, day: true })
  // The 岁运 picker is a panel laid over the 岁运盘; closed, it leaves a slim tab.
  const [sideOpen, setSideOpen] = useState(() => {
    try {
      return localStorage.getItem(SIDE_KEY) !== 'closed'
    } catch {
      return true
    }
  })
  const setSide = (v: boolean) => {
    try {
      localStorage.setItem(SIDE_KEY, v ? 'open' : 'closed')
    } catch {
      // storage unavailable: lasts for this visit
    }
    setSideOpen(v)
  }
  const toggleSide = () => setSide(!sideOpen)
  // Laid over the 岁运盘, it folds away at a press anywhere else (or Escape), as a menu does; its tab
  // toggles it itself
  const sideRef = useRef<HTMLElement>(null)
  useEffect(() => {
    if (!sideOpen) return
    const onDown = (e: PointerEvent) => {
      const at = e.target as Element
      if (!sideRef.current?.contains(at) && !at.closest?.('.side-handle')) setSide(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setSide(false)
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [sideOpen])
  const toggle = (key: keyof typeof open) => setOpen((o) => ({ ...o, [key]: !o[key] }))
  const toggleAll = () => {
    const next = !Object.values(open).every(Boolean)
    setOpen({ decade: next, year: next, month: next, day: next })
  }
  const total = ELEMENTS.reduce((s, e) => s + chart.elementCount[e], 0)

  const update = (patch: Partial<BaziInput>) => {
    takeOver()
    setPicked(null)
    setPickedYear(null)
    setPickedMonth(null)
    setPickedDay(null)
    onChange({ ...input, ...patch })
  }

  // 流派设置: in the birth form, or in 天书 by the chart's switches (SchoolsMenu)
  const schoolsPanel = <SchoolSettingsPanel settings={schools} onChange={onSchoolsChange} />
  // The birth form: over the page, or in 天书 in the 命盘 drawer (DrawerBirth)
  const birthForm = (
    <BirthForm
      folding={!tianshu}
      input={input}
      onChange={update}

      schoolsPanel={schoolsPanel}
      withSchools={!tianshu}
    />
  )
  return (
    <div className="bazi-layout">
      {birthSky === 'show' && (
        <Suspense fallback={null}>
          <BirthSky moment={moment} focus={skyFocus} />
        </Suspense>
      )}
      {/* 天书: the birth is chosen in the 命盘 drawer, the chart being the scene here */}
      {tianshu ? <DrawerBirth>{birthForm}</DrawerBirth> : birthForm}

      {/* 天书's 简洁 is the scene and its reading; the 岁运 come with 详细 */}
      <SectionNav
        items={[
          ['bazi-natal', term('原局')],
          ...(tianshu && !fullChart ? [] : [['bazi-fortune', term('岁运')] as [string, string]]),
        ]}
      />

      {/* 天书's 简洁 is a scene of its own (BaziHero): the particulars are in it, not over it */}
      <section className={`card${tianshu && !fullChart ? ' scene' : ''}`} id="bazi-natal">
        {/* The chart's particulars, and beside them (never under them) 简洁 / 详细 */}
        <div className="natal-head">
          <div className="chart-meta">
            <div>
              <strong>{chart.gender === '男' ? term('乾造') : term('坤造')}</strong> ·{' '}
              {t('属{zodiac}', { zodiac: term(chart.zodiac) })}
            </div>
            <div className="muted">{t('阳历 {date}', { date: dateTimeText(language, input) })}</div>
            {chart.trueSolar && (
              <div className="muted">
                {t('真太阳时 {time}（{offset}分）', {
                  time: dateTimeText(language, chart.trueSolar.time),
                  offset: `${chart.trueSolar.offsetMinutes >= 0 ? '+' : '−'}${Math.abs(Math.round(chart.trueSolar.offsetMinutes))}`,
                })}
              </div>
            )}
            <div className="muted">
              {term('农历')} {term(chart.lunarText)}
            </div>
          </div>
          {/* 天书: the birth, opening the 命盘 drawer, and 流派设置, by the switches */}
          {tianshu && <BirthChip input={input} />}
          {tianshu && <SchoolsMenu panel={schoolsPanel} />}
          <ChartViewSwitch
            full={fullChart}
            onToggle={() => {
              // the reader's own choice: going back no longer returns to 简洁
              if (follow) setFollow({ ...follow, before: { ...follow.before, tempFull: false } })
              setQuietScene(false)
              if (tianshu) smoothUpdate('chart-view', toggleFullChart)
              else toggleFullChart()
            }}
            className="natal-view"
          />
        </div>

        {/* 天书: the dial and the pillars as a scene; the table under it in 详细 */}
        {/* 天书: 简洁 is the scene (BaziHero); 详细, the table, without it */}
        {tianshu && !fullChart && (
          <BaziHero
            chart={chart}
            cast={!quietScene}
            place={(input.place ?? DEFAULT_PLACE).name}
            moment={
              <Suspense fallback={null}>
                <MomentNote moment={moment} date={input} hour={chart.lunarText.split(' ').at(-1) ?? ''} />
              </Suspense>
            }
          />
        )}
        {(!tianshu || fullChart) && (
        <HighlightScope pillars={chart.pillars} relations={chart.relations}>
          <PillarTable
            pillars={chart.pillars}
            schools={schools}
            dayMaster={chart.dayMaster.char}
            full={fullChart}
            headerExtra={(p) =>
              chart.lateZiHour &&
              (p.label === '日柱' || p.label === '时柱') && <SchoolMark school="ziHour" settings={schools} />
            }
          />
          {!fullChart && <p className="muted row-note natal-more">{t('纳音、星运、自坐、空亡、神煞、五星和胎元命宫在「详细」里')}</p>}

          <div className="elements">
            {ELEMENTS.map((e) => (
              <div key={e} className="el-bar">
                <span className={`el-${e}`}>{e}</span>
                <div className="track">
                  <div className={`fill bg-${e}`} style={{ width: `${(chart.elementCount[e] / total) * 100}%` }} />
                </div>
                <span className="muted">{chart.elementCount[e]}</span>
              </div>
            ))}
          </div>
          {fullChart && (
            <Suspense fallback={null}>
              <FiveStars moment={moment} focus={skyFocus} pick={skyPick.props} />
            </Suspense>
          )}

          <Relations title={term('原局刑冲合会')} items={chart.relations} schools={schools} />
        </HighlightScope>
        )}

        {fullChart && (
        <dl className="kv inline">
          <dt>
            <ConceptTip name="胎元" />
          </dt>
          <dd>{chart.fetalOrigin}</dd>
          <dt>
            <ConceptTip name="胎息" />
          </dt>
          <dd>{chart.fetalBreath}</dd>
          <dt>
            <ConceptTip name="命宫" />
          </dt>
          <dd>{chart.ownSign}</dd>
          <dt>
            <ConceptTip name="身宫" />
          </dt>
          <dd>{chart.bodySign}</dd>
        </dl>
        )}
      </section>

      <section className={`card fortunes fortune-combo${sideOpen ? ' side-open' : ''}`} id="bazi-fortune">
        <button
          type="button"
          className="side-handle"
          aria-expanded={sideOpen}
          aria-controls="fortune-side"
          onClick={toggleSide}
          title={sideOpen ? t('收起岁运') : t('展开岁运')}
        >
          <span className="side-handle-title">{term('岁运')}</span>
          <span className="side-handle-sub">
            {decade.ganzhi}
            {term('运')} · {fortuneYear.year}
          </span>
          <span aria-hidden="true">›</span>
        </button>
        <aside ref={sideRef} id="fortune-side" className="fortune-side" aria-label={term('岁运')} hidden={!sideOpen}>
          <div className="fortunes-head">
            <h3>
              <TitleMark />
              {term('岁运')}
            </h3>
            <button type="button" className="ghost" onClick={toggleAll}>
              {Object.values(open).every(Boolean) ? t('全部收起') : t('全部展开')}
            </button>
            <button type="button" className="ghost side-close" aria-expanded onClick={toggleSide} title={t('收起岁运')}>
              ‹ {t('收起')}
            </button>
          </div>
          <FortuneRow
            title={term('大运')}
            summary={`${decade.ganzhi} · ${t('{from}–{to}岁', { from: decade.startAge, to: decade.endAge })} · ${decade.startYear}–${decade.endYear}`}
            open={open.decade}
            onToggle={() => toggle('decade')}
          >
            <p className="muted row-note">
              {t('出生后{years}年{months}个月{days}天起运（{date}交运），{direction}', {
                years: chart.start.years,
                months: chart.start.months,
                days: chart.start.days,
                date: dateText(language, chart.start),
                direction: chart.start.forward ? t('顺排') : t('逆排'),
              })}
              <SchoolMark school="childLimit" settings={schools} />
            </p>
            <div className="fortune-row" data-sounds="gong">
              {chart.decades.map((d, i) => (
                <button
                  key={d.startYear}
                  className={['fortune', i === decadeIndex && 'selected', i === decadeIndex && followed('decade') && 'followed', i === currentDecade && 'current']
                    .filter(Boolean)
                    .join(' ')}
                  onClick={() => pickDecade(i)}
                >
                  <small>{ageText(d.startAge)}</small>
                  <small className="muted">{d.startYear}</small>
                  <Char g={d.stem} small />
                  <Char g={d.branch} small />
                  <small>{term(d.stem.tenStar ?? '')}</small>
                </button>
              ))}
            </div>
          </FortuneRow>
          <FortuneRow
            title={term('流年')}
            summary={off.year ? unpicked : `${fortuneYear.year} ${fortuneYear.ganzhi} · ${ageText(fortuneYear.age)}`}
            open={open.year}
            onToggle={() => toggle('year')}
          >
            <div className="fortune-row" data-sounds="shang">
              {decade.years.map((y) => (
                <button
                  key={y.year}
                  className={chipClass('year', y.year === fortuneYear.year, y.year === thisYear)}
                  aria-pressed={y.year === fortuneYear.year && !off.year}
                  onClick={() => pickYear(y.year)}
                >
                  <small>{y.year}</small>
                  <small className="muted">{ageText(y.age)}</small>
                  <Char g={y.stem} small />
                  <Char g={y.branch} small />
                  <small>{term(y.stem.tenStar ?? '')}</small>
                </button>
              ))}
            </div>
          </FortuneRow>
          <FortuneRow
            title={term('流月')}
            summary={monthLocked ? t('先选流年') : off.month ? unpicked : `${month.ganzhi} · ${t('{date}起', { date: month.start })}`}
            open={open.month}
            onToggle={() => toggle('month')}
          >
            <div className="fortune-row months" data-sounds="jue">
              {months.map((m) => (
                <button
                  key={m.index}
                  className={chipClass('month', m.index === month.index, m.index === todayMonth)}
                  aria-pressed={m.index === month.index && !off.month}
                  disabled={monthLocked}
                  onClick={() => pickMonth(m.index)}
                >
                  <small>{m.start}</small>
                  <Char g={m.stem} small />
                  <Char g={m.branch} small />
                  <small>{term(m.stem.tenStar ?? '')}</small>
                </button>
              ))}
            </div>
          </FortuneRow>
          <FortuneRow
            title={term('流日')}
            summary={dayLocked ? (off.year ? t('先选流年') : t('先选流月')) : off.day ? unpicked : `${day.month}/${day.day} ${day.ganzhi}`}
            open={open.day}
            onToggle={() => toggle('day')}
          >
            <div className="fortune-row days" data-sounds="zhi">
              {days.map((d) => (
                <button
                  key={d.key}
                  className={chipClass('day', d.key === day.key, d.isToday)}
                  aria-pressed={d.key === day.key && !off.day}
                  disabled={dayLocked}
                  onClick={() => pickDay(d.key)}
                >
                  <small>
                    {d.month}/{d.day}
                  </small>
                  <Char g={d.stem} small />
                  <Char g={d.branch} small />
                  <small>{term(d.stem.tenStar ?? '')}</small>
                </button>
              ))}
            </div>
          </FortuneRow>
        </aside>

        <div className="fortune-main" id="bazi-combined">
          <div className="fortunes-head">
            <h3 className="section-title">
              <TitleMark />
              {term('岁运盘')}
            </h3>
            {/* in the head's right part, clear of the 岁运 panel laid over the left */}
            {follow && (
              <span className="follow-tag" role="status">
                <span>{t('跟着解读：{what}', { what: goToText(follow.goTo) })}</span>
                <button type="button" className="ghost" onClick={goBack}>
                  {t('回到原来的')}
                </button>
              </span>
            )}
            <button
              type="button"
              className={`ghost toggle${withNatal ? ' on' : ''}`}
              aria-pressed={withNatal}
              onClick={() => setWithNatal((v) => !v)}
            >
              {t('合参{natal}', { natal: term('原局') })}
            </button>
          </div>

          <p className="muted row-note">
            {shown.length > 0
              ? t('{picks}，合参命主原局', { picks: shown.map(([, , note]) => note).join(' · ') })
              : t('未选中{fortune}，在{fortune}中点选大运、流年、流月或流日', { fortune: term('岁运') })}
          </p>
          <HighlightScope pillars={[...combined, ...chart.pillars]} relations={fortuneRels}>
            <div className={`table-scroll${natalShown ? '' : ' fortune-only'}`} ref={tableRef}>
              <PillarTable
                pillars={natalShown ? [...combined, ...chart.pillars] : combined}
                schools={schools}
                dividerAt={natalShown && combined.length > 0 ? combined.length : undefined}
                dayMaster={chart.dayMaster.char}
                full={fullChart}
                animate
              />
            </div>
            <Relations
              title={term('岁运刑冲合会')}
              items={fortuneRels}
              schools={schools}
              empty={t('与原局无明显刑冲合会')}
            />
          </HighlightScope>
        </div>
      </section>

      {/* At the right edge, opened over the page when wanted */}
      <RightDrawer label={t('解读')} open={drawerOpen} onOpenChange={setDrawerOpen}>
        <BaziReadingCard chart={chart} />
        <AiAnalysis id="bazi-ai" prompt={aiPrompt} ask={{ ...aiAsk, full: fullChart && !tempFull.on, goTo, shown: follow?.goTo ?? null }} />
      </RightDrawer>
      {/* The drawer folded to show a time on the page beneath it: back to it, or to the picks before */}
      {bar && follow && (
        <div className="follow-bar" role="status">
          <span className="follow-bar-what">{goToText(follow.goTo)}</span>
          <button type="button" className="ghost" onClick={backToReading}>
            ‹ {t('回到解读')}
          </button>
          <button type="button" className="ghost" onClick={goBack}>
            {t('回到原来的')}
          </button>
        </div>
      )}
    </div>
  )
}

function Relations({
  title,
  items,
  schools,
  empty,
}: {
  title: string
  items: Relation[]
  schools: SchoolSettings
  empty?: string
}) {
  const t = useT()
  return (
    <div className="relations">
      <h4>
        <TitleMark />
        {title}
      </h4>
      {items.length === 0 ? (
        <p className="muted">{empty ?? t('无')}</p>
      ) : (
        <div className="tags">
          {items.map((r, i) => (
            <RelationChip key={r.text + r.members.join('')} relation={r} index={i} schools={schools} />
          ))}
        </div>
      )}
    </div>
  )
}

function RelationChip({ relation: r, index, schools }: { relation: Relation; index: number; schools: SchoolSettings }) {
  const term = useTerm()
  const { hover, rels } = useHighlight()
  const trigger = useTrigger({ kind: 'rel', index })
  const state = rels.has(index) ? ' hl-on' : hover ? ' hl-dim' : ''
  return (
    <span className={`rel rel-${r.kind} hl-target${state}`} {...trigger}>
      <b>{term(r.members.join('·'))}</b> {term(r.text)}
      {r.school && <SchoolMark school={r.school} settings={schools} />}
    </span>
  )
}

const SIDE_KEY = 'chroniq-fortune-side'

/** The 岁运 levels that can be left out of the 岁运盘 (the 大运 cannot). */
type FortuneLevel = 'year' | 'month' | 'day'

/** The 岁运 as picked, kept to go back to after following the 解读 */
interface Picks {
  picked: number | null
  pickedYear: number | null
  pickedMonth: number | null
  pickedDay: string | null
  off: Record<FortuneLevel, boolean>
  open: { decade: boolean; year: boolean; month: boolean; day: boolean }
  tempFull: boolean
}
