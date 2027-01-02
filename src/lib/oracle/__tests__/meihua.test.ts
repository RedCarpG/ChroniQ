import { DefaultEightCharProvider, LunarHour, LunarSect2EightCharProvider } from 'tyme4ts'
import { afterEach, describe, expect, it } from 'vitest'
import { castTime, hourBranchIndex, type CastClock } from '../castTime'
import { castMeihua, hexBits, huBits, type MeihuaInput } from '../meihua'
import { DEFAULT_MEIHUA_SCHOOLS, loadMeihuaSchools, MEIHUA_SCHOOLS, saveMeihuaSchools, type MeihuaSchoolSettings } from '../meihuaSchools'
import { branchHours, relation, trigramOfBits, trigramOfNumber, TRIGRAMS, vigor } from '../trigrams'
import { hexagram } from '../yijing'

const S = DEFAULT_MEIHUA_SCHOOLS
const at = (year: number, month: number, day: number, hour: number, minute = 0): CastClock => ({ year, month, day, hour, minute })
const byTime = (clock: CastClock, schools: MeihuaSchoolSettings = S) => castMeihua({ method: 'time', at: clock }, schools)
const byNumbers = (numbers: number[], schools: MeihuaSchoolSettings = S, clock = at(2025, 6, 1, 12)) =>
  castMeihua({ method: 'numbers', at: clock, numbers }, schools)

describe('八卦表', () => {
  it('先天數 and 除八: 乾1 … 坤8, a remainder of 0 is 坤', () => {
    expect(Object.values(TRIGRAMS).map((t) => [t.name, t.number])).toEqual([
      ['乾', 1], ['兑', 2], ['离', 3], ['震', 4], ['巽', 5], ['坎', 6], ['艮', 7], ['坤', 8],
    ])
    for (const t of Object.values(TRIGRAMS)) {
      expect(trigramOfNumber(t.number)).toBe(t.name)
      expect(trigramOfNumber(t.number + 8 * 7)).toBe(t.name)
      expect(trigramOfBits(t.bits)).toBe(t.name)
    }
    expect(trigramOfNumber(0)).toBe('坤')
  })

  it('bits agree with yijing.ts: 乾为天 and 水雷屯', () => {
    expect(hexagram(hexBits('乾', '乾')).fullName).toBe('乾为天')
    expect(hexagram(hexBits('坎', '震')).fullName).toBe('水雷屯')
  })

  it('旺衰 follows 卷一「卦氣旺」「卦氣衰」', () => {
    expect(vigor('震', '卯')).toBe('旺')
    expect(vigor('坤', '寅')).toBe('衰')
    expect(vigor('离', '午')).toBe('旺')
    expect(vigor('兑', '巳')).toBe('衰')
    expect(vigor('乾', '酉')).toBe('旺')
    expect(vigor('巽', '申')).toBe('衰')
    expect(vigor('坎', '子')).toBe('旺')
    expect(vigor('离', '亥')).toBe('衰')
    expect(vigor('艮', '辰')).toBe('旺')
    expect(vigor('坎', '未')).toBe('衰')
    expect(vigor('乾', '子')).toBe('平')
  })

  it('五行生克 both ways', () => {
    expect(relation('金', '木')).toBe('overcomes')
    expect(relation('木', '金')).toBe('overcomeBy')
    expect(relation('土', '金')).toBe('generates')
    expect(relation('金', '土')).toBe('generatedBy')
    expect(relation('水', '水')).toBe('same')
  })

  it('時辰 hours', () => {
    expect(branchHours('子')).toEqual({ from: '23:00', to: '01:00' })
    expect(branchHours('午')).toEqual({ from: '11:00', to: '13:00' })
    expect([0, 1, 2, 22, 23].map(hourBranchIndex)).toEqual([0, 1, 1, 11, 0])
  })

  it('every trigram has its quoted lines and 時序 branches', () => {
    for (const t of Object.values(TRIGRAMS)) {
      expect(t.placeLine.length).toBeGreaterThan(3)
      expect(t.houseLine.length).toBeGreaterThan(3)
      expect(t.timeBranches.length).toBeGreaterThan(0)
      for (const b of t.timeBranches) expect(t.timeLine).toContain(b)
    }
  })
})

describe('黄金样例 (O-01)', () => {
  it('觀梅占: 辰年十二月十七日申時 → 澤火革, 初爻動, 互乾巽, 變咸, 兌為體', () => {
    // 2025-01-16 is 甲辰年腊月十七, before 立春: 辰年 either way
    const c = byTime(at(2025, 1, 16, 16))
    expect(c.time).toMatchObject({ yearNumber: 5, monthNumber: 12, dayNumber: 17, hourNumber: 9 })
    expect(c.upperStep).toMatchObject({ sum: 34, remainder: 2, gives: '兑' })
    expect(c.lowerStep).toMatchObject({ sum: 43, remainder: 3, gives: '离' })
    expect(c.movingStep).toMatchObject({ sum: 43, remainder: 1, gives: 1 })
    expect(c.ben.fullName).toBe('泽火革')
    expect(c.moving).toBe(1)
    expect([c.hu.upper, c.hu.lower]).toEqual(['乾', '巽'])
    expect(c.bian.fullName).toBe('泽山咸')
    expect([c.ti, c.yong, c.tiPlace]).toEqual(['兑', '离', 'upper'])
    expect(byTime(at(2025, 1, 16, 16), { ...S, yearBoundary: 'lichun' }).ben.fullName).toBe('泽火革')
  })

  it('牡丹占: 巳年三月十六日卯時 → 天風姤, 五爻動, 互重乾, 變鼎, 巽為體', () => {
    const c = byTime(at(2025, 4, 13, 6))
    expect(c.time).toMatchObject({ yearNumber: 6, monthNumber: 3, dayNumber: 16, hourNumber: 4 })
    expect(c.upperStep).toMatchObject({ sum: 25, gives: '乾' })
    expect(c.lowerStep).toMatchObject({ sum: 29, gives: '巽' })
    expect(c.ben.fullName).toBe('天风姤')
    expect(c.moving).toBe(5)
    expect(c.hu.fullName).toBe('乾为天')
    expect(c.bian.fullName).toBe('火风鼎')
    expect([c.ti, c.yong]).toEqual(['巽', '乾'])
  })

  it('今日動靜如何: 聲調 8、5, 不加時 → 地風升, 初爻動, 互震兌, 變泰', () => {
    const c = byNumbers([8, 5], { ...S, numbersAddHour: 'none' })
    expect(c.ben.fullName).toBe('地风升')
    expect(c.movingStep).toMatchObject({ sum: 13, remainder: 1 })
    expect([c.hu.upper, c.hu.lower]).toEqual(['震', '兑'])
    expect(c.bian.fullName).toBe('地天泰')
  })

  it('西林寺牌額占: 7、8 畫, 不加時 → 山地剝, 三爻動, 互重坤, 變艮', () => {
    const c = byNumbers([7, 8], { ...S, numbersAddHour: 'none' })
    expect(c.ben.fullName).toBe('山地剥')
    expect(c.moving).toBe(3)
    expect(c.hu.fullName).toBe('坤为地')
    expect(c.bian.fullName).toBe('艮为山')
  })
})

describe('互卦、變卦穷举 (O-02)', () => {
  /** Written apart from meihua.ts: lines as an array, bottom first */
  const lines = (bits: number) => [0, 1, 2, 3, 4, 5].map((i) => (bits >> i) & 1)
  const fromLines = (ls: number[]) => ls.reduce((b, l, i) => b | (l << i), 0)

  it('every hexagram × every moving line', () => {
    for (let bits = 0; bits < 64; bits++) {
      const ls = lines(bits)
      expect(huBits(bits)).toBe(fromLines([ls[1], ls[2], ls[3], ls[2], ls[3], ls[4]]))
      const { upper, lower } = hexagram(bits)
      for (let m = 1; m <= 6; m++) {
        // numbers that give this upper, lower and moving line, without the hour
        const c = byNumbers([TRIGRAMS[upper].number, TRIGRAMS[lower].number, m], S)
        expect(c.ben.bits).toBe(bits)
        const flipped = [...ls]
        flipped[m - 1] ^= 1
        expect(c.bian.bits).toBe(fromLines(flipped))
        expect(c.hu.bits).toBe(huBits(bits))
        expect(c.ti).toBe(m <= 3 ? upper : lower)
        expect(c.yong).toBe(m <= 3 ? lower : upper)
      }
    }
  })
})

describe('provider 隔离 (O-03)', () => {
  const original = LunarHour.provider
  afterEach(() => {
    LunarHour.provider = original
  })

  it('switching the 八字 provider changes nothing', () => {
    const clocks = [at(2025, 1, 16, 16), at(2024, 2, 9, 23, 30), at(2024, 2, 10, 0, 10), at(2023, 3, 22, 23, 5), at(2024, 2, 4, 16, 30)]
    LunarHour.provider = new DefaultEightCharProvider()
    const a = clocks.map((c) => byTime(c))
    LunarHour.provider = new LunarSect2EightCharProvider()
    const b = clocks.map((c) => byTime(c))
    expect(b).toEqual(a)
  })
})

describe('流派设置 (O-04)', () => {
  it('defaults are the first option of each, as the docs list them', () => {
    for (const key of Object.keys(MEIHUA_SCHOOLS) as (keyof MeihuaSchoolSettings)[]) {
      expect(DEFAULT_MEIHUA_SCHOOLS[key]).toBe(MEIHUA_SCHOOLS[key].options[0].value)
    }
  })

  it('yearBoundary: differs between 立春 and 正月初一, same after both', () => {
    // 2024-02-05: after 立春 (02-04 16:27) but before 正月初一 (02-10): 卯 vs 辰
    const a = byTime(at(2024, 2, 5, 12)).time
    const b = byTime(at(2024, 2, 5, 12), { ...S, yearBoundary: 'lichun' }).time
    expect([a.yearBranch, b.yearBranch]).toEqual(['卯', '辰'])
    expect(byTime(at(2024, 3, 1, 12)).time.yearBranch).toBe(byTime(at(2024, 3, 1, 12), { ...S, yearBoundary: 'lichun' }).time.yearBranch)
  })

  it('lateZi: 23:30 counts the next day or today; 22:30 is the same either way', () => {
    const next = byTime(at(2025, 1, 16, 23, 30)).time
    const same = byTime(at(2025, 1, 16, 23, 30), { ...S, lateZi: 'sameDay' }).time
    expect([next.dayNumber, same.dayNumber]).toEqual([18, 17])
    expect(next.hourBranch).toBe('子')
    expect(byTime(at(2025, 1, 16, 22, 30)).time.dayNumber).toBe(byTime(at(2025, 1, 16, 22, 30), { ...S, lateZi: 'sameDay' }).time.dayNumber)
  })

  it('23:30 on 除夕 crosses into the new year with nextDay', () => {
    // 2024-02-09 is 癸卯年除夕 (腊月三十)
    const t = byTime(at(2024, 2, 9, 23, 30)).time
    expect([t.yearBranch, t.monthNumber, t.dayNumber]).toEqual(['辰', 1, 1])
    const s = byTime(at(2024, 2, 9, 23, 30), { ...S, lateZi: 'sameDay' }).time
    expect([s.yearBranch, s.monthNumber, s.dayNumber]).toEqual(['卯', 12, 30])
  })

  it('leapMonth: 閏二月 counts 2 or 3; a plain month is the same', () => {
    // 2023-03-22 is 癸卯年閏二月初一
    const a = byTime(at(2023, 3, 22, 12)).time
    expect(a.leap).toBe(true)
    expect(a.monthNumber).toBe(2)
    expect(byTime(at(2023, 3, 22, 12), { ...S, leapMonth: 'next' }).time.monthNumber).toBe(3)
    expect(byTime(at(2023, 5, 1, 12), { ...S, leapMonth: 'next' }).time.monthNumber).toBe(byTime(at(2023, 5, 1, 12)).time.monthNumber)
  })

  it('numbersAddHour: two numbers add the hour or not; three numbers never do', () => {
    const clock = at(2025, 6, 1, 12) // 午時, 7
    expect(byNumbers([7, 8], S, clock).movingStep.sum).toBe(22)
    expect(byNumbers([7, 8], { ...S, numbersAddHour: 'none' }, clock).movingStep.sum).toBe(15)
    expect(byNumbers([7, 8, 4], S, clock).movingStep.sum).toBe(byNumbers([7, 8, 4], { ...S, numbersAddHour: 'none' }, clock).movingStep.sum)
  })

  it('one number (物數): it is the 上卦, the hour the 下卦, both make the 動爻', () => {
    const c = byNumbers([10], S, at(2025, 6, 1, 12))
    expect(c.upperStep).toMatchObject({ sum: 10, gives: '兑' })
    expect(c.lowerStep).toMatchObject({ sum: 7, gives: '艮' })
    expect(c.movingStep).toMatchObject({ sum: 17, remainder: 5, gives: 5 })
  })

  it('qianKunHu: 乾为天 (third line moving) takes its 互 from the 變卦 履, or stays 乾; other hexagrams are the same', () => {
    const a = byNumbers([1, 1, 3], S)
    const b = byNumbers([1, 1, 3], { ...S, qianKunHu: 'fromBian' })
    expect(a.hu.fullName).toBe('乾为天')
    expect(b.huFromBian).toBe(true)
    expect(b.hu.bits).toBe(huBits(b.bian.bits))
    expect(b.hu.bits).not.toBe(a.hu.bits)
    expect(byNumbers([7, 8, 3], { ...S, qianKunHu: 'fromBian' }).hu).toEqual(byNumbers([7, 8, 3], S).hu)
  })

  it('saved settings load back; unknown values fall back to the default', () => {
    const store = new Map<string, string>()
    const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) }
    saveMeihuaSchools({ ...S, lateZi: 'sameDay' }, storage)
    expect(loadMeihuaSchools(storage).lateZi).toBe('sameDay')
    store.set('chroniq-meihua-schools', JSON.stringify({ lateZi: 'bogus', leapMonth: 'next' }))
    expect(loadMeihuaSchools(storage)).toEqual({ ...S, leapMonth: 'next' })
    store.set('chroniq-meihua-schools', '{not json')
    expect(loadMeihuaSchools(storage)).toEqual(S)
  })
})

describe('边界时刻 (O-05)', () => {
  it('00:00, 正月初一, 立春, 閏月 and 23:59 all cast', () => {
    const clocks = [at(2025, 1, 1, 0), at(2024, 2, 10, 0, 0), at(2024, 2, 4, 16, 26), at(2024, 2, 4, 16, 28), at(2023, 3, 22, 0), at(2025, 12, 31, 23, 59)]
    for (const clock of clocks) {
      for (const schools of [S, { ...S, yearBoundary: 'lichun', lateZi: 'sameDay', leapMonth: 'next' } as MeihuaSchoolSettings]) {
        const c = byTime(clock, schools)
        expect(c.moving).toBeGreaterThanOrEqual(1)
        expect(c.moving).toBeLessThanOrEqual(6)
      }
    }
  })

  it('the 節氣 month turns at 立春 for 旺衰', () => {
    expect(castTime(at(2024, 2, 4, 16, 0), S).monthBranch).toBe('丑')
    expect(castTime(at(2024, 2, 4, 17, 0), S).monthBranch).toBe('寅')
  })

  it('bad numbers are refused', () => {
    for (const numbers of [[], [0, 3], [1.5, 2], [1, 2, 3, 4], [-1]]) {
      expect(() => castMeihua({ method: 'numbers', at: at(2025, 6, 1, 12), numbers } as MeihuaInput, S)).toThrow()
    }
    expect(() => castMeihua({ method: 'numbers', at: at(2025, 6, 1, 12) }, S)).toThrow()
  })
})

describe('确定性 (O-07)', () => {
  it('the same input gives a deep-equal cast, and does not keep the caller’s arrays', () => {
    const numbers = [3, 9]
    const a = castMeihua({ method: 'numbers', at: at(2025, 6, 1, 12), numbers }, S)
    numbers.push(1)
    const b = castMeihua({ method: 'numbers', at: at(2025, 6, 1, 12), numbers: [3, 9] }, S)
    expect(a).toEqual(b)
    expect(byTime(at(2025, 1, 16, 16))).toEqual(byTime(at(2025, 1, 16, 16)))
  })
})
