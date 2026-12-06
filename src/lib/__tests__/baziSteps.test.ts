import { describe, expect, it } from 'vitest'
import { buildBazi } from '../bazi'
import { baziSteps, baziStepsText } from '../baziSteps'
import { blend } from '../steps'

// 样例 A（虚构）：女，1992-03-08 14:20，壬申 癸卯 癸未 己未，1993 年起运，逆排
const A = buildBazi({ year: 1992, month: 3, day: 8, hour: 14, minute: 20, gender: 0 })
const NOW = new Date(2026, 11, 6)

describe('八字 分步推演', () => {
  it('reads a year as 本命, the 大运 then and the 流年, the 流年 at length', () => {
    const s = baziSteps(A, { kind: 'year', year: 2027 }, '事业', undefined, NOW)
    expect(s.layers.map((l) => l.kind)).toEqual(['本命', '大运', '流年'])
    const [natal, decade, year] = s.layers
    expect(decade.ganzhi).toBe('己亥')
    expect(decade.period).toBe('d4')
    expect(decade.range).toEqual({ from: '2023-03-02', to: '2033-03-01' })
    expect(year.ganzhi).toBe('丁未')
    expect(year.range).toEqual({ from: '2027-02-04', to: '2028-02-03' })
    expect(year.depth).toBe('full')
    expect(natal.depth).toBe('brief')
    // 丁火 财 为忌, 未土 官杀 看情况; 壬丁 合住年干壬水 (喜), 癸丁 冲月干癸水 (喜), 卯未 半合木 (忌)
    expect(year.verdict).toBe('阻力')
    expect(year.because.map((b) => b.text).join('\n')).toMatch(/壬丁合木.*合住壬（水为喜），坏/)
    expect(year.because.filter((b) => b.text.includes('不重复计'))).toHaveLength(1)
    expect(s.score).toBe(blend([decade.score, year.score]))
    expect(year.aspect).toMatch(/^事业：未土是官杀/)
  })

  it('ranks the twelve 流月 of a year, best first', () => {
    const s = baziSteps(A, { kind: 'year', year: 2027 }, '整体', undefined, NOW)
    expect(s.months).toHaveLength(12)
    const combined = s.months!.map((m) => m.combined)
    expect([...combined].sort((a, b) => b - a)).toEqual(combined)
    expect(s.months![0].ganzhi).toBe('壬子')
    expect(s.months![0].start).toBe('12月7日')
    expect(s.months!.at(-1)!.verdict).toBe('阻力')
  })

  it('marks the 流月 against the caller\'s today and keeps those over out of the advice', () => {
    const at = (y: number, m: number, d: number) => baziSteps(A, { kind: 'year', year: 2027 }, '整体', undefined, new Date(y, m - 1, d))
    const state = (s: ReturnType<typeof at>) => Object.fromEntries(s.months!.map((m) => [m.ganzhi, m.when]))
    // 丙午月 starts on 芒种, 2027-06-06: that day it is the current one, the day before 乙巳 still is
    const mid = at(2027, 6, 6)
    expect(mid.months!.find((m) => m.ganzhi === '丙午')!.start).toBe('6月6日')
    expect(state(mid)).toMatchObject({ 壬寅: 'past', 乙巳: 'past', 丙午: 'current', 丁未: 'ahead', 癸丑: 'ahead' })
    expect(state(at(2027, 6, 5))).toMatchObject({ 乙巳: 'current', 丙午: 'ahead' })
    const text = baziStepsText(mid)
    const [good, watch, over] = text.split('\n').slice(-3)
    expect(good).toMatch(/^流月较顺（从当前这个月起）：/)
    expect(watch).toMatch(/^流月要留意（从当前这个月起）：/)
    expect(over).toBe('已过的流月：壬寅月（2月4日起）、癸卯月（3月6日起）、甲辰月（4月5日起）、乙巳月（5月6日起）。这些已经过去，不要当成往后的建议。')
    for (const gz of ['壬寅', '癸卯', '甲辰', '乙巳']) expect(`${good}${watch}`).not.toContain(gz)
    expect(text).toMatch(/丙午月（6月6日起，当前，/)
    expect(watch).not.toMatch(/，(偏)?助力：/)
    // the last month of the year, today in it
    const late = baziStepsText(at(2028, 1, 10))
    expect(late).toMatch(/流月较顺（从当前这个月起）：癸丑月（1月6日起，当前，/)
    // before the year, or with it over, or with no today given: all twelve ranked as before
    for (const s of [at(2026, 12, 6), at(2028, 3, 1), baziSteps(A, { kind: 'year', year: 2027 })]) {
      expect(baziStepsText(s)).not.toContain('已过的流月')
      expect(baziStepsText(s)).toMatch(/\n流月较顺：/)
    }
    expect(state(baziSteps(A, { kind: 'year', year: 2027 }))).toMatchObject({ 壬寅: 'ahead' })
  })

  it('goes down to the 流月 and the 流日 asked about', () => {
    const m = baziSteps(A, { kind: 'month', year: 2027, month: 3 }, '整体', undefined, NOW)
    expect(m.layers.map((l) => l.kind)).toEqual(['本命', '大运', '流年', '流月'])
    expect(m.layers[3]).toMatchObject({ ganzhi: '癸卯', period: '2027/m02', range: { from: '2027-03-06', to: '2027-04-04' }, depth: 'full' })
    const d = baziSteps(A, { kind: 'day', year: 2027, month: 3, day: 15 }, '整体', undefined, NOW)
    expect(d.layers.map((l) => l.kind)).toEqual(['本命', '大运', '流年', '流月', '流日'])
    expect(d.layers.map((l) => l.depth)).toEqual(['line', 'line', 'line', 'line', 'full'])
    expect(d.layers[4]).toMatchObject({ ganzhi: '癸巳', period: '2027-03-15' })
    expect(d.score).toBe(blend(d.layers.slice(1).map((l) => l.score)))
  })

  it('takes the 流年 by 立春: a day in January is still the year before', () => {
    const d = baziSteps(A, { kind: 'day', year: 2027, month: 1, day: 20 }, '整体', undefined, NOW)
    expect(d.layers[2].ganzhi).toBe('丙午')
  })

  it('says in which year the 大运 changes, and reads 童限 without a 大运', () => {
    const s = baziSteps(A, { kind: 'year', year: 2033 }, '整体', undefined, NOW)
    expect(s.layers[1].ganzhi).toBe('戊戌')
    expect(s.layers[2].because.map((b) => b.text)).toContain('这一年3月2日交运，之前走己亥')
    const child = baziSteps(A, { kind: 'year', year: 1992 }, '整体', undefined, NOW)
    expect(child.layers.map((l) => l.kind)).toEqual(['本命', '流年'])
    // On a day before the 交运 day the old 大运 still runs
    const before = baziSteps(A, { kind: 'day', year: 2033, month: 2, day: 20 }, '整体', undefined, NOW)
    expect(before.layers[1].ganzhi).toBe('己亥')
  })

  it('does not count a 天干 combining the 日主 as 合绊', () => {
    // 2028 戊申: 戊癸合 with the 日主 癸 (and the 月干 癸)
    const s = baziSteps(A, { kind: 'year', year: 2028 }, '整体', undefined, NOW)
    expect(s.layers[2].because.some((b) => b.text.includes('合日主，不算合绊'))).toBe(true)
  })

  it('marks 本命年 and 岁运并临', () => {
    const s = baziSteps(A, { kind: 'year', year: 2028 }, '整体', undefined, NOW)
    expect(s.layers[2].because.map((b) => b.text)).toContain('本命年（流年地支与年支相同）')
  })

  it('with no time asked about, reads 本命 and the 大运 and 流年 of now at length', () => {
    const s = baziSteps(A, { kind: 'natal' }, '整体', undefined, NOW)
    expect(s.layers.map((l) => l.kind)).toEqual(['本命', '大运', '流年'])
    expect(s.layers.map((l) => l.depth)).toEqual(['full', 'full', 'brief'])
  })

  it('writes the 分步依据 with the 方向 words first in each layer', () => {
    const text = baziStepsText(baziSteps(A, { kind: 'year', year: 2027 }, '事业', undefined, NOW))
    const lines = text.split('\n')
    expect(lines[0]).toMatch(/^分步依据/)
    expect(lines[1]).toBe('结论：阻力（2027 年，事业）')
    expect(text).toMatch(/^① 本命：日主癸水，偏弱（生扶 2\.9 对 克泄耗 6\.6，生扶占 31%/m)
    expect(text).toMatch(/^   喜：金（印，用神/m)
    expect(text).toMatch(/^② 大运 己亥（2023–2032）：(助力|偏助力|平|偏阻力|阻力)[，。]/m)
    expect(text).toMatch(/^③ 流年 丁未（2027）：阻力。/m)
    expect(text).toMatch(/^流月较顺：壬子月（12月7日起/m)
    expect(text).toMatch(/^流月要留意：/m)
  })
})
