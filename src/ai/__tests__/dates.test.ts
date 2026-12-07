import { describe, expect, it } from 'vitest'
import { PICK_CASES, WEB_CASES, pickOf, stepsOf } from '../../../scripts/ai-eval-cases'
import { datesOfRound, findDates, type DateList } from '../dates'
import { toTrad } from '../../lib/trad'

const caseOf = (id: string) => WEB_CASES.find((c) => c.id === id)!
/** 八字 A asked about 2027: 大运 己亥, 流年 丁未, and the twelve 流月 of 2027 (丁未月 among them) */
const year2027 = datesOfRound({ steps: stepsOf(caseOf('web-bazi-next-year-x3')) })
/** 八字 A asked about 2027-01: 流年 丙午, 流月 辛丑 (from 1月5日) */
const month = datesOfRound({ steps: stepsOf(caseOf('web-bazi-next-month')) })
/** 紫微 B asked about the 农历 month of 2026-12: 大限 己卯, 流年 丙午, 流月 辛丑 (农历12月) */
const ziwei = datesOfRound({ steps: stepsOf(caseOf('web-ziwei-next-month')) })
/** 今日 择日: 下个月哪天搬家 (better: 1月1日, 1月5日, 1月31日; avoid: 1月7日, 1月28日) */
const pick = datesOfRound({ pick: pickOf(PICK_CASES[1]).ask.result })

/** What each tag covers and where it goes */
const linked = (text: string, list: DateList) => findDates(text, list).map((h) => [text.slice(h.start, h.end), h.entry.key])

describe('dates in an answer, on this round\'s list only', () => {
  it('links a 流月 by its 干支: 「三月（壬寅月）」 goes to 壬寅月', () => {
    const hits = findDates('三月（壬寅月）宜主动', year2027)
    expect(hits).toHaveLength(1)
    expect('三月（壬寅月）宜主动'.slice(hits[0].start, hits[0].end)).toBe('壬寅月')
    expect(hits[0].entry.ganzhi).toBe('壬寅')
    expect(hits[0].entry.level).toBe('month')
    expect(hits[0].entry.goTo?.at).toEqual({ year: 2027, month: 2, day: 4 })
  })

  it('does not link a relative time, a bare month number or a bare 干支', () => {
    expect(findDates('明年起转好，下半年更顺，下个月留意，今年平稳', year2027)).toEqual([])
    expect(findDates('三月宜主动', year2027)).toEqual([])
    expect(findDates('丁未和日主相冲', year2027)).toEqual([])
  })

  it('does not link a day the program did not pick', () => {
    expect(findDates('12 月 15 日签约', pick)).toEqual([])
    expect(findDates('1月15日搬家', pick)).toEqual([])
    expect(linked('首选1月1日，避开1月7日', pick)).toEqual([
      ['1月1日', 'pick:2027-01-01'],
      ['1月7日', 'pick:2027-01-07'],
    ])
    expect(findDates('首选1月1日', pick)[0].entry.pick).toBe('best')
    expect(findDates('避开1月7日', pick)[0].entry.pick).toBe('avoid')
  })

  it('a 干支 on two layers is linked by the word with it; with no such word it is not linked', () => {
    // 丁未 is both the 流年 2027 and its sixth 流月
    expect(year2027.entries.filter((e) => e.ganzhi === '丁未').map((e) => e.layer)).toEqual(['流年', '流月'])
    expect(linked('丁未年阻力大', year2027)).toEqual([['丁未年', 'y:2027']])
    expect(linked('流年丁未阻力大', year2027)).toEqual([['流年丁未', 'y:2027']])
    expect(linked('丁未月小心', year2027)).toEqual([['丁未月', 'm:2027/5']])
    expect(linked('流月丁未小心', year2027)).toEqual([['流月丁未', 'm:2027/5']])
    expect(findDates('丁未这一年', year2027)).toEqual([])
  })

  it('a word that could mean two times on the list is not linked', () => {
    // two entries with the same 干支 and level, made up: no guessing which
    const two: DateList = {
      system: 'bazi',
      entries: [
        { level: 'month', layer: '流月', goTo: null, ganzhi: '丙午', key: 'm:2026/4' },
        { level: 'month', layer: '流月', goTo: null, ganzhi: '丙午', key: 'm:2031/4' },
      ],
    }
    expect(findDates('丙午月', two)).toEqual([])
  })

  it('links years, the month asked about, and a 流月 by its first day', () => {
    expect(linked('2027 年事业受阻', year2027)).toEqual([['2027 年', 'y:2027']])
    expect(findDates('2028 年再看', year2027)).toEqual([])
    expect(findDates('2023–2032 年这步运', year2027)).toEqual([])
    expect(linked('己亥运偏助力，大运己亥', year2027)).toEqual([
      ['己亥运', 'd:己亥'],
      ['大运己亥', 'd:己亥'],
    ])
    expect(linked('2027年1月财运平', month)).toEqual([['2027年1月', 'm:2026/11']])
    expect(linked('流月辛丑（1月5日起）', month)).toEqual([
      ['流月辛丑', 'm:2026/11'],
      ['1月5日', 'm:2026/11'],
    ])
    expect(linked('1 月 5 日之后先收款', month)).toEqual([['1 月 5 日', 'm:2026/11']])
    expect(findDates('1月6日签约', month)).toEqual([])
    expect(linked('丑月要守', month)).toEqual([['丑月', 'm:2026/11']])
    expect(findDates('2027年3月', month)).toEqual([])
  })

  it('紫微: 大限, the 农历 year and month', () => {
    expect(linked('大限己卯偏助力，农历2026年，流月辛丑（农历12月），腊月', ziwei).map((x) => x[0])).toEqual(['大限己卯', '农历2026年', '流月辛丑', '农历12月', '腊月'])
    // a 农历 year with its month is the month, not the year
    expect(linked('农历 2026 年 12 月要守', ziwei).map((x) => x[0])).toEqual(['农历 2026 年 12 月'])
    expect(findDates('农历 2026 年 12 月', ziwei)[0].entry.level).toBe('month')
    expect(findDates('农历 2027 年 1 月', ziwei)).toEqual([])
    expect(findDates('己卯运', ziwei)).toEqual([])
    expect(findDates('子月', ziwei)).toEqual([])
  })

  it('reads 繁體: the answer written in it, and 干支 as term() gives them', () => {
    expect(linked(toTrad('己亥运'), year2027)).toEqual([['己亥運', 'd:己亥']])
    expect(linked('大運己亥、流年丁未、壬寅月', year2027).map((x) => x[1])).toEqual(['d:己亥', 'y:2027', 'm:2027/0'])
    expect(linked('流月辛丑（農曆12月），臘月', ziwei).map((x) => x[0])).toEqual(['流月辛丑', '農曆12月', '臘月'])
  })

  it('reads English: a 干支 with its level, a picked day by name', () => {
    expect(linked('the 丁未 year is hard; the 壬寅 month helps', year2027).map((x) => x[1])).toEqual(['y:2027', 'm:2027/0'])
    expect(linked('Best on Jan 5; avoid January 7th', pick).map((x) => x[1])).toEqual(['pick:2027-01-05', 'pick:2027-01-07'])
  })

  it('the time asked about is on the list without steps (an older reading)', () => {
    const w = datesOfRound({ when: { kind: 'year', year: 2027 } })
    expect(linked('2027 年', w)).toEqual([['2027 年', 'y:2027']])
    expect(findDates('2027 年', datesOfRound({}))).toEqual([])
  })
})
