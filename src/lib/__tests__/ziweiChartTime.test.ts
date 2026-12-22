import { describe, expect, it } from 'vitest'
import { LunarDay, LunarMonth } from 'tyme4ts'
import { buildHoroscope, buildZiwei, daysInMonth, yearGanzhi, yearStart } from '../ziwei'
import { findPatterns } from '../ziweiPatterns'
import { DEFAULT_ZIWEI_SCHOOLS } from '../ziweiSchools'
import { goToOfLayer, goToOfSteps, ziweiPicksAt } from '../chartTime'
import { ziweiStepsFor } from '../../ai/steps'

// The demo chart (docs/screenshots.md): 1990-05-15 22:30, 北京, 男
const INPUT = { year: 1990, month: 5, day: 15, hour: 22, minute: 30, gender: 1 as const }
const chart = buildZiwei(INPUT, DEFAULT_ZIWEI_SCHOOLS)
const patterns = findPatterns(chart)
const at = (year: number, month: number, day: number) => ({ year, month, day })
const decadeOf = (year: number) => chart.decades.findIndex((d) => d.years.includes(year))
const stepsOf = (when: Parameters<typeof ziweiStepsFor>[4]['when'], now = new Date(2026, 11, 7)) =>
  ziweiStepsFor(chart, patterns, INPUT, DEFAULT_ZIWEI_SCHOOLS, { aspect: '事业', when }, now)
/** The 公历 day (ISO) of a 农历 one, or of the day before it */
const solarOfLunar = (y: number, m: number, d: number, before = 0) => {
  const s = LunarDay.fromYmd(y, m, d).getSolarDay().next(-before)
  return `${s.getYear()}-${String(s.getMonth()).padStart(2, '0')}-${String(s.getDay()).padStart(2, '0')}`
}

describe('ziweiPicksAt', () => {
  it('changes the 流年 on 正月初一, not at 立春 or on 1 January', () => {
    // 2027 正月初一 is 2 月 6 日 (立春 2 月 4 日)
    expect(ziweiPicksAt(chart, at(2027, 2, 5), 'day')).toMatchObject({ year: 2026, month: 12, day: 29 })
    expect(ziweiPicksAt(chart, at(2027, 2, 6), 'day')).toMatchObject({ year: 2027, month: 1, day: 1, depth: 'daily' })
    expect(ziweiPicksAt(chart, at(2027, 2, 4), 'year')).toMatchObject({ year: 2026, month: null, day: null, depth: 'yearly' })
  })

  it('reads a day of a 闰月 as the month of its number, kept within it', () => {
    // 2025 has a 闰六月 from 7 月 25 日; its 三十 is kept to the 二十九 of 六月 (29 days)
    expect(ziweiPicksAt(chart, at(2025, 7, 25), 'day')).toMatchObject({ year: 2025, month: 6, day: 1 })
    expect(ziweiPicksAt(chart, at(2025, 7, 25), 'month')).toMatchObject({ year: 2025, month: 6, day: null, depth: 'monthly' })
    const lastLeap = LunarMonth.fromYm(2025, -6)
    const s = lastLeap.getFirstDay().getSolarDay().next(lastLeap.getDayCount() - 1)
    expect(ziweiPicksAt(chart, at(s.getYear(), s.getMonth(), s.getDay()), 'day').day).toBe(Math.min(lastLeap.getDayCount(), daysInMonth(2025, 6)))
  })

  it('changes the 大限 with the 农历 year that starts it', () => {
    const next = chart.decades.find((d, i) => i > 0 && d.years[0] > 2020)!
    const first = next.years[0]
    const eve = LunarDay.fromYmd(first, 1, 1).getSolarDay().next(-1)
    const day1 = LunarDay.fromYmd(first, 1, 1).getSolarDay()
    expect(ziweiPicksAt(chart, at(eve.getYear(), eve.getMonth(), eve.getDay()), 'decade').decade).toBe(decadeOf(first - 1))
    expect(ziweiPicksAt(chart, at(day1.getYear(), day1.getMonth(), day1.getDay()), 'decade')).toMatchObject({
      decade: decadeOf(first),
      year: null,
      depth: 'decadal',
    })
    // before the first 大限: the first
    expect(ziweiPicksAt(chart, at(1990, 6, 1), 'day').decade).toBe(0)
  })
})

describe('紫微 steps: each layer has its 公历 days', () => {
  it('a month asked about: the 流月 is the 农历 month its 15th falls in, as in its label', () => {
    // 2027-03-15 is 农历 二月初八
    const s = stepsOf({ kind: 'month', year: 2027, month: 3 })
    const month = s.layers.find((l) => l.kind === '流月')!
    expect(month.label).toContain('农历2月')
    expect(month.range).toEqual({ from: solarOfLunar(2027, 2, 1), to: solarOfLunar(2027, 3, 1, 1) })
    const year = s.layers.find((l) => l.kind === '流年')!
    expect(year.label).toContain('农历2027年')
    expect(year.range?.from).toBe('2027-02-06')
    expect(year.range?.to).toBe('2028-01-25')
    // the 大限 from 正月初一 of its first year to the eve of the next one's
    const decade = s.layers.find((l) => l.kind === '大限')!
    const d = chart.decades[decadeOf(2027)]
    expect(decade.range).toEqual({ from: solarOfLunar(d.years[0], 1, 1), to: solarOfLunar(d.years[d.years.length - 1] + 1, 1, 1, 1) })
  })

  it('a 闰月 runs with the month of its number', () => {
    // 2025-08-10 is 闰六月十七: read as 六月, whose days run on through the 闰月
    const s = stepsOf({ kind: 'month', year: 2025, month: 8 })
    const month = s.layers.find((l) => l.kind === '流月')!
    expect(month.label).toContain('农历6月')
    expect(month.range?.from).toBe(solarOfLunar(2025, 6, 1))
    expect(month.range?.to).toBe('2025-08-22')
  })

  it('a day asked about: the 流日 is that day, and the target goes back to the same 农历 day', () => {
    const s = stepsOf({ kind: 'day', year: 2027, month: 3, day: 15 })
    const day = s.layers.find((l) => l.kind === '流日')!
    expect(day.range).toEqual({ from: '2027-03-15', to: '2027-03-15' })
    const g = goToOfSteps(s)!
    expect(g).toMatchObject({ level: 'day', at: at(2027, 3, 15), system: 'ziwei' })
    expect(ziweiPicksAt(chart, g.at, g.level)).toMatchObject({ year: 2027, month: 2, day: 8 })
  })

  it('every layer goes to the picks the steps read it at', () => {
    const s = stepsOf({ kind: 'day', year: 2027, month: 3, day: 15 })
    const picks = s.layers.slice(1).map((l) => {
      const g = goToOfLayer(l, 'ziwei')!
      return ziweiPicksAt(chart, g.at, g.level)
    })
    expect(picks.map((p) => p.depth)).toEqual(['decadal', 'yearly', 'monthly', 'daily'])
    expect(picks.every((p) => p.decade === decadeOf(2027))).toBe(true)
    expect(picks[1].year).toBe(2027)
    expect(picks[2]).toMatchObject({ year: 2027, month: 2 })
    // a year asked about: the conclusion goes to the 流年
    expect(goToOfSteps(stepsOf({ kind: 'year', year: 2027 }))).toMatchObject({ level: 'year', key: 'zy:2027', label: '2027 丁未年' })
    expect(goToOfSteps(stepsOf({ kind: 'natal' }))).toBeNull()
  })
})

describe('a 流年 picked with no month: the board and the steps read the same year', () => {
  const LICHUN = { ...DEFAULT_ZIWEI_SCHOOLS, horoscopeDivide: 'exact' as const }
  /** The board's 流年 for a year gone to (ZiweiView: a year other than this one, from yearStart) */
  const boardYear = (schools: typeof DEFAULT_ZIWEI_SCHOOLS, year: number) => {
    const g = goToOfSteps(ziweiStepsFor(chart, patterns, INPUT, schools, { aspect: '事业', when: { kind: 'year', year } }, new Date(2026, 11, 7)))!
    const p = ziweiPicksAt(chart, g.at, g.level)
    expect(p).toMatchObject({ year, month: null, depth: 'yearly' })
    const { month, day } = yearStart(p.year!, schools.horoscopeDivide)
    const y = buildHoroscope(INPUT, schools, { year: p.year!, month, day, hour: 0 }).yearly
    return `${y.stem}${y.branch}`
  }
  const stepsYear = (schools: typeof DEFAULT_ZIWEI_SCHOOLS, year: number) =>
    ziweiStepsFor(chart, patterns, INPUT, schools, { aspect: '事业', when: { kind: 'year', year } }, new Date(2026, 11, 7)).layers.find((l) => l.kind === '流年')!.ganzhi

  it('with 立春: a year whose 正月初一 is before 立春 starts on the 立春 day', () => {
    // 2028 正月初一 is 1 月 26 日, 立春 2 月 4 日 (正月初十); 2031 正月初一 1 月 23 日, 立春 2 月 4 日 (正月十三)
    expect(yearStart(2028, 'exact')).toEqual({ month: 1, day: 10 })
    expect(yearStart(2031, 'exact')).toEqual({ month: 1, day: 13 })
    // on 正月初一 the board would still show the year before
    const eve = buildHoroscope(INPUT, LICHUN, { year: 2028, month: 1, day: 1, hour: 0 }).yearly
    expect(`${eve.stem}${eve.branch}`).toBe(yearGanzhi(2027))
    for (const year of [2028, 2031]) {
      expect(boardYear(LICHUN, year)).toBe(yearGanzhi(year))
      expect(stepsYear(LICHUN, year)).toBe(yearGanzhi(year))
    }
  })

  it('with 立春 before 正月初一 (in the 腊月 before), and with 正月初一: from 正月初一 as before', () => {
    // 2027: 立春 2 月 4 日 is 丙午年腊月廿八, 正月初一 2 月 6 日
    expect(yearStart(2027, 'exact')).toEqual({ month: 1, day: 1 })
    expect(boardYear(LICHUN, 2027)).toBe(yearGanzhi(2027))
    for (const year of [2027, 2028, 2031]) {
      expect(yearStart(year, 'normal')).toEqual({ month: 1, day: 1 })
      expect(boardYear(DEFAULT_ZIWEI_SCHOOLS, year)).toBe(yearGanzhi(year))
      expect(stepsYear(DEFAULT_ZIWEI_SCHOOLS, year)).toBe(yearGanzhi(year))
    }
  })
})
