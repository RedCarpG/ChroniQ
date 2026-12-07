import { describe, expect, it } from 'vitest'
import { buildBazi, flowDays, flowMonths } from '../bazi'
import { baziSteps } from '../baziSteps'
import { baziPicksAt, goToOfLayer, goToOfMonth, goToOfWhen, sameGoTo } from '../chartTime'

// The demo chart (docs/screenshots.md): 交运 on 1997-07-02, 大运 乙酉 from 2027-07-02
const chart = buildBazi({ year: 1990, month: 5, day: 15, hour: 22, minute: 30, gender: 1 })
const decadeOf = (gz: string) => chart.decades.findIndex((d) => d.ganzhi === gz)
const at = (year: number, month: number, day: number) => ({ year, month, day })

describe('baziPicksAt', () => {
  it('changes the 流年 at 立春, not on 1 January', () => {
    // 2027 立春 is 2 月 4 日
    expect(baziPicksAt(chart, at(2027, 2, 3), 'day').year).toBe(2026)
    expect(baziPicksAt(chart, at(2027, 2, 4), 'day').year).toBe(2027)
    expect(baziPicksAt(chart, at(2027, 2, 3), 'month')).toMatchObject({ year: 2026, month: 11 })
    expect(baziPicksAt(chart, at(2027, 2, 4), 'month')).toMatchObject({ year: 2027, month: 0 })
  })

  it('changes the 流月 at its 节', () => {
    // 惊蛰 2027-03-06 starts 卯月
    expect(baziPicksAt(chart, at(2027, 3, 5), 'month').month).toBe(0)
    expect(baziPicksAt(chart, at(2027, 3, 6), 'month').month).toBe(1)
    expect(flowMonths(2027, chart.dayMaster.char)[1].ganzhi).toBe('癸卯')
  })

  it('changes the 大运 on the 交运 day', () => {
    expect(baziPicksAt(chart, at(2027, 7, 1), 'day').decade).toBe(decadeOf('甲申'))
    expect(baziPicksAt(chart, at(2027, 7, 2), 'day').decade).toBe(decadeOf('乙酉'))
    // a year as the steps read it: the 大运 started by it
    expect(baziPicksAt(chart, at(2027, 2, 4), 'year').decade).toBe(decadeOf('乙酉'))
    // before the first 大运 (童限): the first one
    expect(baziPicksAt(chart, at(1993, 6, 1), 'day').decade).toBe(0)
  })

  it('puts the 丑月 in January of the next year under its 干支 year', () => {
    // 小寒 2028-01-06 starts 癸丑, the last 流月 of 2027
    const p = baziPicksAt(chart, at(2028, 1, 20), 'day')
    expect(p).toMatchObject({ year: 2027, month: 11 })
    const days = flowDays(p.year!, p.month!, chart.dayMaster.char)
    expect(days.some((d) => d.key === p.day)).toBe(true)
    expect(baziPicksAt(chart, at(2028, 1, 5), 'month')).toMatchObject({ year: 2027, month: 10 })
  })

  it('leaves out the levels under the one gone to', () => {
    expect(baziPicksAt(chart, at(2027, 2, 4), 'decade')).toMatchObject({ year: null, month: null, day: null, off: { year: true, month: true, day: true } })
    expect(baziPicksAt(chart, at(2027, 2, 4), 'year').off).toEqual({ year: false, month: true, day: true })
    expect(baziPicksAt(chart, at(2027, 2, 4), 'month').off).toEqual({ year: false, month: false, day: true })
    expect(baziPicksAt(chart, at(2027, 2, 4), 'day').off).toEqual({ year: false, month: false, day: false })
  })
})

describe('targets', () => {
  const NOW = new Date(2026, 11, 6)
  it('from the layers of a reading, the same as from the time asked', () => {
    const s = baziSteps(chart, { kind: 'day', year: 2027, month: 3, day: 10 }, '整体', undefined, NOW)
    const gos = s.layers.map((l) => goToOfLayer(l))
    expect(gos[0]).toBeNull()
    expect(gos.slice(1).map((g) => g?.label)).toEqual(['甲申运', '2027 丁未年', '癸卯月（3月6日起）', '3月10日'])
    expect(gos.slice(1).map((g) => g?.level)).toEqual(['decade', 'year', 'month', 'day'])
    expect(sameGoTo(gos[2], goToOfWhen({ kind: 'year', year: 2027 }))).toBe(true)
    expect(sameGoTo(gos[3], goToOfWhen({ kind: 'month', year: 2027, month: 3 }))).toBe(true)
    expect(sameGoTo(gos[4], goToOfWhen({ kind: 'day', year: 2027, month: 3, day: 10 }))).toBe(true)
    expect(goToOfWhen({ kind: 'natal' })).toBeNull()
    // each lands on the picks the steps read
    for (const g of gos.slice(1)) {
      const p = baziPicksAt(chart, g!.at, g!.level)
      if (g!.level === 'decade') expect(chart.decades[p.decade].ganzhi).toBe('甲申')
      else expect(p.year).toBe(2027)
    }
  })

  it('from a 流月 of the strip, 丑月 in the next January', () => {
    const s = baziSteps(chart, { kind: 'year', year: 2027 }, '整体', undefined, NOW)
    const chou = s.months!.find((m) => m.ganzhi === '癸丑')!
    const g = goToOfMonth(2027, chou)
    expect(g.at).toEqual({ year: 2028, month: 1, day: 6 })
    expect(baziPicksAt(chart, g.at, g.level)).toMatchObject({ year: 2027, month: 11 })
    const yin = goToOfMonth(2027, s.months!.find((m) => m.ganzhi === '壬寅')!)
    expect(yin.at).toEqual({ year: 2027, month: 2, day: 4 })
  })
})
