// Where the AI 解读 points the chart page: a time named by the program (the layer of a 分步推演, a
// 流月 of the strip, the time asked about) turned into one target, which each page turns into its own
// picks (docs/rfc/RFC-ai-date-sync.md §1.3). A target is a day, not a page's own pick, as 八字 and 紫微
// change years and months at different points (立春 / 正月初一, the 节 / the 农历 month).
import { LunarMonth, SixtyCycleYear, SolarDay } from 'tyme4ts'
import type { BaziChart } from './bazi'
import type { MonthRank, StepWhen } from './baziSteps'
import type { StepLayer } from './steps'
import type { Steps } from './stepsText'
import type { ZiweiChart } from './ziwei'

export interface Ymd {
  year: number
  month: number
  day: number
}

export type GoToLevel = 'decade' | 'year' | 'month' | 'day'

export interface ChartGoTo {
  /** Which layer: 大运 (大限), 流年, 流月, 流日 */
  level: GoToLevel
  /** A day in that layer (公历): a year from its 立春, a month from its first day (its 节) */
  at: Ymd
  /** For the hint: 「2027 丁未年」「壬寅月（3月6日起）」「12月10日」 (Chinese; the page writes its own in its language) */
  label: string
  /** The layer's 干支 (none for a day given only as a date) */
  ganzhi?: string
  /** The same layer reached from two places has the same key: d:乙酉, y:2027, m:2027/2, 2027-03-06 */
  key: string
  /** A 紫微 运限 (a 大限, a 农历 year or month), named as such; left out, a 八字 one */
  system?: 'ziwei'
}

const ymdOf = (d: SolarDay): Ymd => ({ year: d.getYear(), month: d.getMonth(), day: d.getDay() })
const solar = (at: Ymd) => SolarDay.fromYmd(at.year, at.month, at.day)
const iso = (at: Ymd) => `${at.year}-${String(at.month).padStart(2, '0')}-${String(at.day).padStart(2, '0')}`
const parseIso = (s: string): Ymd => {
  const [year, month, day] = s.split('-').map(Number)
  return { year, month, day }
}

/** The 干支 year a day is in (from 立春), and its 流月 (0 = 寅月 … 11 = 丑月) */
function flowOf(d: SolarDay): { year: number; month: number } {
  const sm = d.getSixtyCycleDay().getSixtyCycleMonth()
  const year = sm.getSixtyCycleYear().getYear()
  const month = SixtyCycleYear.fromYear(year)
    .getMonths()
    .findIndex((m) => m.getName() === sm.getName())
  return { year, month }
}

/** The first day (立春) of a 干支 year */
const springOf = (year: number) => SixtyCycleYear.fromYear(year).getFirstMonth().getFirstDay().getSolarDay()

function yearGoTo(year: number): ChartGoTo {
  const gz = SixtyCycleYear.fromYear(year).getSixtyCycle().getName()
  return { level: 'year', at: ymdOf(springOf(year)), label: `${year} ${gz}年`, ganzhi: gz, key: `y:${year}` }
}

function monthGoTo(d: SolarDay): ChartGoTo {
  const sm = d.getSixtyCycleDay().getSixtyCycleMonth()
  const first = sm.getFirstDay().getSolarDay()
  const { year, month } = flowOf(d)
  const gz = sm.getSixtyCycle().getName()
  return { level: 'month', at: ymdOf(first), label: `${gz}月（${first.getMonth()}月${first.getDay()}日起）`, ganzhi: gz, key: `m:${year}/${month}` }
}

function dayGoTo(d: SolarDay): ChartGoTo {
  const at = ymdOf(d)
  return { level: 'day', at, label: `${at.month}月${at.day}日`, ganzhi: d.getSixtyCycleDay().getSixtyCycle().getName(), key: iso(at) }
}

/** A layer of a 紫微 分步推演: its first day (正月初一, the first of its 农历 month), keyed by its 农历 time */
function ziweiGoTo(layer: StepLayer, d: SolarDay): ChartGoTo | null {
  const gz = layer.ganzhi ?? ''
  const at = ymdOf(d)
  const z = { ganzhi: gz, system: 'ziwei' as const }
  switch (layer.kind) {
    case '大限':
      return { level: 'decade', at, label: `大限${gz}`, key: `zd:${gz}`, ...z }
    case '流年':
      return { level: 'year', at, label: `${layer.period} ${gz}年`, key: `zy:${layer.period}`, ...z }
    case '流月':
      return { level: 'month', at, label: `${gz}月`, key: `zm:${layer.period}`, ...z }
    case '流日':
      return { level: 'day', at, label: `${at.month}月${at.day}日`, key: iso(at), ...z }
    default:
      return null
  }
}

/** A layer of a 分步推演: its first day; 本命, or a layer with no days, has none */
export function goToOfLayer(layer: StepLayer, system: 'bazi' | 'ziwei' = 'bazi'): ChartGoTo | null {
  if (!layer.range) return null
  const d = solar(parseIso(layer.range.from))
  if (system === 'ziwei') return ziweiGoTo(layer, d)
  switch (layer.kind) {
    case '大运':
      return { level: 'decade', at: ymdOf(d), label: `${layer.ganzhi}运`, ganzhi: layer.ganzhi, key: `d:${layer.ganzhi}` }
    case '流年':
      return yearGoTo(flowOf(d).year)
    case '流月':
      return monthGoTo(d)
    case '流日':
      return dayGoTo(d)
    default:
      return null
  }
}

/** A 流月 of the strip (`year` the 干支 year it belongs to): from its first day */
export function goToOfMonth(year: number, rank: MonthRank): ChartGoTo {
  const i = Number(rank.period.slice(-2))
  const [, mo, da] = /^(\d+)月(\d+)日/.exec(rank.start) ?? []
  // the twelfth 流月 (丑) starts in January of the next year
  return monthGoTo(SolarDay.fromYmd(i === 12 ? year + 1 : year, Number(mo), Number(da)))
}

/** The time asked about: a year from its 立春; a month as the steps read it (the 流月 its 15th is in) */
export function goToOfWhen(when: StepWhen): ChartGoTo | null {
  switch (when.kind) {
    case 'year':
      return yearGoTo(when.year)
    case 'month':
      return monthGoTo(SolarDay.fromYmd(when.year, when.month, 15))
    case 'day':
      return dayGoTo(SolarDay.fromYmd(when.year, when.month, when.day))
    default:
      return null
  }
}

/**
 * The time a reading was asked about: for 八字 as goToOfWhen reads it; for 紫微 the layer asked about,
 * as its time is a 农历 one (ZiweiStepWhen), read at the 农历 day its 公历 one falls on
 */
export function goToOfSteps(s: Steps): ChartGoTo | null {
  if (s.system === 'bazi') return goToOfWhen(s.when)
  if (s.when.kind === 'natal') return null
  const asked = s.layers[s.layers.length - 1]
  return asked && asked.kind !== '本命' ? goToOfLayer(asked, 'ziwei') : null
}

export const sameGoTo = (a: ChartGoTo | null | undefined, b: ChartGoTo | null | undefined) => !!a && !!b && a.level === b.level && a.key === b.key

/** The picks of the 八字 岁运 (BaziView's): which 大运, 流年, 流月 and 流日, and which levels are left out */
export interface BaziPicks {
  /** Index into chart.decades */
  decade: number
  year: number | null
  /** 0 = 寅月 … 11 = 丑月 of `year` */
  month: number | null
  /** A 流日's key (SolarDay.toString(), as flowDays gives it) */
  day: string | null
  /** The levels under the one gone to are left out of the 岁运盘, as the steps read only down to it */
  off: { year: boolean; month: boolean; day: boolean }
}

/**
 * What the 岁运 shows for a target: the 大运 running on that day (from its 交运日; for a year, the one
 * started by that year, as the steps read a year), the 干支 year from 立春, the 流月 from its 节, the day.
 * Before the first 大运 (童限) the first one is shown.
 */
export function baziPicksAt(chart: BaziChart, at: Ymd, level: GoToLevel): BaziPicks {
  const d = solar(at)
  const flow = flowOf(d)
  const day = Date.UTC(at.year, at.month - 1, at.day)
  const decade =
    level === 'year'
      ? chart.decades.findLastIndex((x) => x.startYear <= flow.year)
      : chart.decades.findLastIndex((x) => Date.UTC(x.startYear, chart.start.month - 1, chart.start.day) <= day)
  const deep = { decade: 0, year: 1, month: 2, day: 3 }[level]
  return {
    decade: Math.max(0, decade),
    year: deep >= 1 ? flow.year : null,
    month: deep >= 2 ? flow.month : null,
    day: deep >= 3 ? d.toString() : null,
    off: { year: deep < 1, month: deep < 2, day: deep < 3 },
  }
}

/** The picks of the 紫微 运限 (ZiweiView's): which 大限, and the 农历 year, month and day; 时辰 is not one */
export interface ZiweiPicks {
  /** Index into chart.decades */
  decade: number
  /** 农历 year, month (1–12, a 闰月 as its number) and day; null for the levels under the one gone to */
  year: number | null
  month: number | null
  day: number | null
  /** How many 运限 the board shows: down to the level gone to */
  depth: 'decadal' | 'yearly' | 'monthly' | 'daily'
}

/**
 * What the 运限 show for a target: the day turned into 农历 as the steps turn it (solarToLunar, a 闰月
 * read as the month of its number, its day kept within that month as buildHoroscope keeps it), and the
 * 大限 whose years hold that 农历 year. Before the first 大限 the first is shown, after the last the last.
 */
export function ziweiPicksAt(chart: Pick<ZiweiChart, 'decades'>, at: Ymd, level: GoToLevel): ZiweiPicks {
  const ld = solar(at).getLunarDay()
  const lm = ld.getLunarMonth()
  const year = lm.getLunarYear().getYear()
  const month = lm.getMonth()
  const day = Math.min(ld.getDay(), LunarMonth.fromYm(year, month).getDayCount())
  const found = chart.decades.findIndex((d) => d.years.includes(year))
  const decade = found >= 0 ? found : year < chart.decades[0].years[0] ? 0 : chart.decades.length - 1
  const deep = { decade: 0, year: 1, month: 2, day: 3 }[level]
  return {
    decade,
    year: deep >= 1 ? year : null,
    month: deep >= 2 ? month : null,
    day: deep >= 3 ? day : null,
    depth: (['decadal', 'yearly', 'monthly', 'daily'] as const)[deep],
  }
}
