// AI 解读 hands over the 流年 (and, for a day, 流月 and 流日) as ChroniQ works them out, so the model
// never casts them itself; and the year is the one the moment falls in, 立春 for 八字, 正月初一 for 紫微.
import { describe, expect, it } from 'vitest'
import { buildBazi } from '../../lib/bazi'
import { buildZiwei } from '../../lib/ziwei'
import { DEFAULT_ZIWEI_SCHOOLS } from '../../lib/ziweiSchools'
import { findPatterns } from '../../lib/ziweiPatterns'
import { baziPrompt, baziYearOf, dayPrompt, lunarYearOf, ziweiPrompt } from '../prompts'

// A made-up birth: 1990-05-17 10:30 (北京)
const INPUT = { year: 1990, month: 5, day: 17, hour: 10, minute: 30, gender: 1 as const }
const at = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12)

describe('the year now', () => {
  // 2027: 立春 falls on 4 February, 正月初一 on 6 February
  it('turns at 立春 for 八字 and at 正月初一 for 紫微', () => {
    expect(baziYearOf(at(2027, 2, 3))).toBe(2026)
    expect(baziYearOf(at(2027, 2, 4))).toBe(2027)
    expect(lunarYearOf(at(2027, 2, 5))).toBe(2026)
    expect(lunarYearOf(at(2027, 2, 6))).toBe(2027)
  })
})

describe('八字 prompt', () => {
  const chart = buildBazi(INPUT)

  it('carries the 大运, 流年 and twelve 流月 of the year now, with their 刑冲合会', () => {
    const p = baziPrompt(chart, undefined, at(2026, 11, 11))
    expect(p).toContain('岁运（2026年）：')
    expect(p).toMatch(/^ {2}大运 甲申/m)
    expect(p).toMatch(/^ {2}流年 丙午（2026年立春起/m)
    expect(p).toContain('岁运与原局、岁运之间的刑冲合会：')
    expect(p).toContain('壬丙相冲（日、流年）')
    expect(p).toMatch(/^ {2}寅月 庚寅（2月4日起）/m)
    expect(p).toMatch(/^ {2}丑月 辛丑（2027年1月5日起）/m)
    // asks to quote the data, not cast it, and to say when a year is not covered
    expect(p).toContain('照上面「岁运」一段看当前大运和 2026 年流年')
    expect(p).toContain('没有那段时间的数据')
  })

  it('reads the day before 立春 as last year', () => {
    expect(baziPrompt(chart, undefined, at(2027, 2, 3))).toMatch(/^ {2}流年 丙午（2026年立春起/m)
    const after = baziPrompt(chart, undefined, at(2027, 2, 4))
    expect(after).toMatch(/^ {2}流年 丁未（2027年立春起/m)
    expect(after).not.toContain('流年 丙午')
  })

  it('lists the 岁运 once', () => {
    const p = baziPrompt(chart, undefined, at(2026, 11, 11))
    expect(p.split('岁运（2026年）').length).toBe(2)
  })
})

describe('紫微 prompt', () => {
  const chart = buildZiwei(INPUT, DEFAULT_ZIWEI_SCHOOLS)
  const prompt = (now: Date) => ziweiPrompt(chart, findPatterns(chart), INPUT, DEFAULT_ZIWEI_SCHOOLS, now)

  it('carries the 大限 and 流年 of the lunar year now', () => {
    const p = prompt(at(2026, 11, 11))
    expect(p).toContain('运限（农历 2026 年，虚岁 37）')
    expect(p).toMatch(/^ {2}大限 己卯，36–45岁：大限命宫在本命田宅宫/m)
    expect(p).toMatch(/^ {2}流年 丙午：流年命宫在本命迁移宫（午）；流年四化 天同化禄/m)
    expect(p).not.toMatch(/^ {2}流月 /m)
    expect(p).toContain('照上面「运限」一段看现在所在的大限和 2026 年流年')
  })

  it('reads the day before 正月初一 as last year', () => {
    expect(prompt(at(2027, 2, 5))).toMatch(/^ {2}流年 丙午：/m)
    expect(prompt(at(2027, 2, 6))).toMatch(/^ {2}流年 丁未：/m)
  })
})

describe('今日 prompt', () => {
  const bazi = buildBazi({ ...INPUT, gender: 0 })

  it('carries the day’s 大运, 流年, 流月 and 流日 against the chart, and names the person', () => {
    const p = dayPrompt(2026, 12, 5, { name: '小林', bazi, notes: [] })
    expect(p).toContain('岁运（2026年12月5日）：')
    expect(p).toMatch(/^ {2}大运 丁丑/m)
    expect(p).toMatch(/^ {2}流年 丙午/m)
    expect(p).toMatch(/^ {2}流月 己亥（11月7日立冬起）/m)
    expect(p).toMatch(/^ {2}流日 癸丑：天干 癸水（劫财）/m)
    expect(p).toContain('丁癸相冲（大运、流日）')
    // a day has no twelve 流月
    expect(p).not.toContain('流月（以节为界）')
    expect(p).toContain('对「小林」来说')
    expect(p).not.toContain('对他来说')
  })

  it('the day before 立春 is still in last year’s 流年', () => {
    const p = dayPrompt(2027, 2, 3, { name: '小林', bazi, notes: [] })
    expect(p).toMatch(/^ {2}流年 丙午（2026年立春起/m)
    expect(p).toMatch(/^ {2}流月 辛丑/m)
    expect(dayPrompt(2027, 2, 4, { name: '小林', bazi, notes: [] })).toMatch(/^ {2}流年 丁未（2027年立春起/m)
  })
})
