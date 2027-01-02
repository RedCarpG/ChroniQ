import { describe, expect, it } from 'vitest'
import { buildBazi } from '../bazi'
import { DAY_MASTER_IMAGE, GROUP_NOTE, TEN_STAR_NOTE, baziReading, decadeOn } from '../baziReading'
import { DEFAULT_SCHOOLS } from '../schools'
import { strengthOf } from '../baziBasis'
import { baziSteps } from '../baziSteps'

const chart = buildBazi({ year: 1990, month: 5, day: 15, hour: 10, minute: 30, gender: 1 }, DEFAULT_SCHOOLS)
const reading = baziReading(chart, 2026)

describe('baziReading', () => {
  it('reads the 日主 and has words for it', () => {
    expect(reading.dayMaster.char).toBe(chart.dayMaster.char)
    expect(DAY_MASTER_IMAGE[reading.dayMaster.char]).toBeTruthy()
  })

  it('counts the eight characters', () => {
    const total = Object.values(chart.elementCount).reduce((a, b) => a + b, 0)
    expect(total).toBe(8)
    expect(reading.most[0].count).toBe(Math.max(...Object.values(chart.elementCount)))
    for (const e of reading.missing) expect(chart.elementCount[e]).toBe(0)
  })

  it('weighs the chart as the step readings do (lib/baziBasis)', () => {
    const s = strengthOf(chart.pillars.map((p) => p.stem.char + p.branch.char))
    expect([reading.support, reading.drain, reading.ratio, reading.band]).toEqual([s.support, s.drain, s.ratio, s.band])
    expect(reading.tendency).toBe(s.band === '身强' || s.band === '偏强' ? 'strong' : s.band === '中和' ? 'balanced' : 'weak')
  })

  it('finds the 日主’s roots in the 藏干, by how deep', () => {
    const glyph = (char: string, element: '金' | '木') => ({ char, element })
    const withHidden = {
      ...chart,
      dayMaster: { ...chart.dayMaster, element: '金' as const },
      pillars: chart.pillars.map((p, i) => ({
        ...p,
        hidden: i === 0 ? [glyph('甲', '木'), glyph('辛', '金')] : i === 1 ? [glyph('庚', '金')] : i === 2 ? [glyph('甲', '木'), glyph('乙', '木'), glyph('辛', '金')] : [glyph('甲', '木')],
      })),
    }
    const r = baziReading(withHidden, 2026)
    expect(r.roots.map((x) => [x.pillar, x.stem, x.qi])).toEqual([
      [chart.pillars[0].label, '辛', '中气'],
      [chart.pillars[1].label, '庚', '本气'],
      [chart.pillars[2].label, '辛', '余气'],
    ])
    const none = baziReading({ ...withHidden, pillars: withHidden.pillars.map((p) => ({ ...p, hidden: [glyph('甲', '木')] })) }, 2026)
    expect(none.roots).toEqual([])
  })

  it('tells whether the season helps: the same element or the one that generates it', () => {
    // 木 helped by 水 and 木, not by 火
    const fake = (day: '木', month: '水' | '木' | '火') =>
      baziReading({ ...chart, dayMaster: { ...chart.dayMaster, element: day }, pillars: chart.pillars.map((p, i) => (i === 1 ? { ...p, branch: { ...p.branch, element: month } } : p)) }, 2026).inSeason
    expect(fake('木', '水')).toBe(true)
    expect(fake('木', '木')).toBe(true)
    expect(fake('木', '火')).toBe(false)
  })

  it('names the heaviest 十神 groups, with words for each', () => {
    expect(reading.groups.length).toBeGreaterThan(0)
    expect(reading.groups.length).toBeLessThanOrEqual(2)
    for (const g of reading.groups) expect(GROUP_NOTE[g.group]).toBeTruthy()
    if (reading.groups[1]) expect(reading.groups[0].count).toBeGreaterThanOrEqual(reading.groups[1].count)
  })

  it('finds the 大运 of the year, and none before the first', () => {
    expect(reading.decade?.from).toBeLessThanOrEqual(2026)
    expect(reading.decade?.to).toBeGreaterThanOrEqual(2026)
    expect(TEN_STAR_NOTE[reading.decade!.tenStar!]).toBeTruthy()
    expect(baziReading(chart, 1990).decade).toBeUndefined()
  })

  it('changes 大运 on the 交运 day when given the day, as the steps do', () => {
    const { startYear, ganzhi } = chart.decades[3]
    const day = (shift: number) => new Date(startYear, chart.start.month - 1, chart.start.day + shift)
    expect(baziReading(chart, startYear, day(-1)).decade?.ganzhi).toBe(chart.decades[2].ganzhi)
    expect(baziReading(chart, startYear, day(0)).decade?.ganzhi).toBe(ganzhi)
    for (const shift of [-1, 0]) {
      const step = baziSteps(chart, { kind: 'natal' }, '整体', DEFAULT_SCHOOLS, day(shift)).layers.find((l) => l.kind === '大运')!
      expect(step.label).toContain(chart.decades[decadeOn(chart, day(shift))].ganzhi)
    }
  })
})
