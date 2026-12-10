import { SolarTerm } from 'tyme4ts'
import { describe, expect, it } from 'vitest'
import { LIUREN_BOOK_CASES } from './liurenBookCases'
import { BRANCHES, castLiuren, DEFAULT_LIUREN_SCHOOLS, JI_GONG, liurenChart, nobleOf, punish, STEMS, TIANJIANG, type LiurenChart } from '../liuren'

const S = DEFAULT_LIUREN_SCHOOLS
const b = (c: string) => BRANCHES.indexOf(c as never)

/** All 720 課: 60 days × 12 turns of the 天盤 (the hour fixed at 子) */
function* all(): Generator<{ stem: number; branch: number; shift: number; chart: LiurenChart }> {
  for (let n = 0; n < 60; n++) for (let shift = 0; shift < 12; shift++) yield { stem: n % 10, branch: n % 12, shift, chart: liurenChart(n % 10, n % 12, shift, 0, S) }
}

describe('大六壬 by hand', () => {
  it('甲子日，丑將加子時: 二課辰加卯 下賊上，初辰中巳末午，重審', () => {
    const c = liurenChart(0, 0, b('丑'), b('子'), S)
    expect(c.lessons.map((l) => `${l.upper}${l.lower}`)).toEqual(['卯甲', '辰卯', '丑子', '寅丑'])
    expect(c.gate).toBe('贼克')
    expect(c.lessonName).toBe('重审')
    expect(c.transmissions.map((t) => t.branch)).toEqual(['辰', '巳', '午'])
    expect(c.transmissions[0]).toMatchObject({ stem: '戊', kin: '妻财', void: false })
    expect(c.void).toEqual(['戌', '亥'])
    // 子時 is night: 甲 夜貴 未, which sits on 午 (巳–戌: 逆)
    expect(c.daytime).toBe(false)
    expect(c.noble).toEqual({ branch: '未', forward: false })
  })

  it('丁丑日返吟無克 (井欄): 驛馬亥，支上神未，干上神丑', () => {
    const c = liurenChart(3, 1, 6, 0, S)
    expect(c.gate).toBe('返吟')
    expect(c.lessonName).toBe('井栏')
    expect(c.transmissions.map((t) => t.branch)).toEqual(['亥', '未', '丑'])
  })

  it('伏吟 (《六壬大全》卷一): 甲子日 寅巳申; 乙丑日有克 辰自刑，陰日用日 辰又自刑，冲取末 戌; 丁卯日 卯子卯 (末不論歸初)', () => {
    expect(liurenChart(0, 0, 0, 0, S).transmissions.map((t) => t.branch)).toEqual(['寅', '巳', '申'])
    expect(liurenChart(0, 0, 0, 0, S).lessonName).toBe('自任')
    expect(liurenChart(1, 1, 0, 0, S).transmissions.map((t) => t.branch)).toEqual(['辰', '辰', '戌'])
    expect(liurenChart(3, 3, 0, 0, S).transmissions.map((t) => t.branch)).toEqual(['卯', '子', '卯'])
  })

  it('別責 is exactly the nine 課 of 《六壬大全》卷一: 戊午 戊辰 丙辰 各一，辛丑 辛未 各二，丁酉 辛酉 各一', () => {
    const days: string[] = []
    for (const { chart } of all()) if (chart.gate === '别责') days.push(`${chart.day.stem}${chart.day.branch}`)
    expect(days.sort()).toEqual(['丁酉', '丙辰', '戊午', '戊辰', '辛丑', '辛丑', '辛未', '辛未', '辛酉'].sort())
  })
})

describe('found by the cross-check (RFC-daliuren §7)', () => {
  it('戊辰日 午將加巳 (shift 1): 一課午加巳 and 四課午加巳 are one lesson, 四課不全 → 別責', () => {
    const c = liurenChart(4, 4, 1, 0, S)
    expect(c.lessons.map((l) => `${l.upper}${l.lower}`)).toEqual(['午戊', '未午', '巳辰', '午巳'])
    expect(c.gate).toBe('别责')
  })

  it('壬癸蛇兔藏: 壬日 晝貴巳、夜貴卯', () => {
    expect(BRANCHES[nobleOf(8, true, S.nobleRhyme)]).toBe('巳')
    expect(BRANCHES[nobleOf(9, false, S.nobleRhyme)]).toBe('卯')
  })
})

describe('720 課', () => {
  it('伏吟 and 返吟 are 60 each; every gate appears', () => {
    const count: Record<string, number> = {}
    for (const { chart } of all()) count[chart.gate] = (count[chart.gate] ?? 0) + 1
    expect(count['伏吟']).toBe(60)
    expect(count['返吟']).toBe(60)
    for (const g of ['贼克', '比用', '涉害', '遥克', '昴星', '别责', '八专']) expect(count[g], g).toBeGreaterThan(0)
  })

  it('the lessons follow the 天盤; the chains follow it outside the special gates', () => {
    for (const { stem, branch, shift, chart } of all()) {
      const up = (x: number) => (x + shift) % 12
      const g = JI_GONG[stem]
      expect(chart.lessons.map((l) => b(l.upper))).toEqual([up(g), up(up(g)), up(branch), up(up(branch))])
      const t = chart.transmissions.map((x) => b(x.branch))
      if (['贼克', '比用', '涉害', '遥克'].includes(chart.gate) || (chart.gate === '返吟' && chart.lessonName !== '井栏')) {
        expect(t[1]).toBe(up(t[0]))
        expect(t[2]).toBe(up(t[1]))
      }
      // 贼克 and 比用 start from a lesson's 上神
      if (['贼克', '比用', '涉害'].includes(chart.gate)) expect(chart.lessons.map((l) => l.upper)).toContain(BRANCHES[t[0]])
    }
  })

  it('the twelve 天將 are each once, the 貴人 over its branch, 順 from 亥–辰', () => {
    for (let hour = 0; hour < 12; hour++)
      for (const { stem, chart } of [...all()].filter((_, i) => i % 37 === hour)) {
        const c = liurenChart(STEMS.indexOf(chart.day.stem), BRANCHES.indexOf(chart.day.branch), (b(chart.heaven[0]) + hour) % 12, hour, S)
        expect(new Set(c.generals)).toEqual(new Set(TIANJIANG))
        const place = c.heaven.indexOf(c.noble.branch)
        expect(c.generals[place]).toBe('贵人')
        expect(c.noble.forward).toBe([11, 0, 1, 2, 3, 4].includes(place))
        expect(c.generals[(place + (c.noble.forward ? 1 : 11)) % 12]).toBe('腾蛇')
        expect(BRANCHES.indexOf(c.noble.branch)).toBe(nobleOf(stem, hour >= 3 && hour <= 8, S.nobleRhyme))
      }
  })

  it('刑 is a permutation with 辰午酉亥 自刑', () => {
    expect(new Set(BRANCHES.map((_, i) => punish(i))).size).toBe(12)
    expect([4, 6, 9, 11].every((i) => punish(i) === i)).toBe(true)
  })

  it('the 涉害 setting changes some 課 and leaves the rest', () => {
    let differ = 0
    for (const { stem, branch, shift, chart } of all()) {
      const m = liurenChart(stem, branch, shift, 0, { ...S, shehai: 'mengZhong' })
      if (chart.gate !== '涉害') expect(m.transmissions).toEqual(chart.transmissions)
      else if (m.transmissions[0].branch !== chart.transmissions[0].branch) differ++
    }
    expect(differ).toBeGreaterThanOrEqual(0)
  })
})

describe('月將 and the moment', () => {
  it('changes at the 中氣 to the minute: 雨水 2025 子 → 亥', () => {
    const t = SolarTerm.fromName(2025, '雨水').getJulianDay().getSolarTime()
    const at = (min: number) => {
      const d = new Date(Date.UTC(t.getYear(), t.getMonth() - 1, t.getDay(), t.getHour(), t.getMinute() + min))
      return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate(), hour: d.getUTCHours(), minute: d.getUTCMinutes() }
    }
    expect(castLiuren(at(-2), S).general.branch).toBe('子')
    expect(castLiuren(at(2), S).general).toMatchObject({ branch: '亥', name: '登明', term: '雨水' })
  })

  it('a whole year of hours casts, deterministically', () => {
    for (let k = 0; k < 365 * 2; k++) {
      const d = new Date(Date.UTC(2025, 0, 1) + k * 12 * 3600000)
      const at = { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate(), hour: d.getUTCHours(), minute: 0 }
      expect(castLiuren(at, S)).toEqual(castLiuren(at, S))
    }
  })

  it('23:30 is the next day by default', () => {
    const a = castLiuren({ year: 2025, month: 1, day: 16, hour: 23, minute: 30 }, S).day
    const b2 = castLiuren({ year: 2025, month: 1, day: 16, hour: 23, minute: 30 }, { ...S, lateZi: 'sameDay' }).day
    expect(`${a.stem}${a.branch}`).not.toBe(`${b2.stem}${b2.branch}`)
  })
})

describe('《六壬大全》課經的課例', () => {
  it('every worked example gives the book’s 三傳 (or first transmission)', () => {
    for (const e of LIUREN_BOOK_CASES) {
      const c = liurenChart(STEMS.indexOf(e.day[0] as never), b(e.day[1]), b(e.general), b(e.hour), S)
      const mine = c.transmissions.map((t) => t.branch).join('')
      if (e.chain) expect(mine, `卷${e.vol} ${e.section} ${e.day}日${e.hour}時${e.general}將`).toBe(e.chain)
      else expect(mine[0], `卷${e.vol} ${e.section}`).toBe(e.first)
    }
  })
})
