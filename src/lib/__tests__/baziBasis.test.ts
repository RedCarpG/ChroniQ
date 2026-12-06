import { describe, expect, it } from 'vitest'
import { basisOf, groupOf, hiddenOf, patternOf, standing, strengthOf } from '../baziBasis'
import { TIAOHOU } from '../tiaohou'
import { blend, nearVerdict, verdictOf } from '../steps'
import cases from './fixtures/ditiansui-cases.json'

/** Cases from 任铁樵《滴天髓阐微》 where the book says outright whether the 日主 is strong or weak */
interface BookCase {
  pillars: string
  verdict: '强' | '弱' | '中和' | '从弱' | '专旺'
  yongshen: string | null
}
const book = cases as BookCase[]
const A = ['壬申', '癸卯', '癸未', '己未']

describe('旺衰', () => {
  it('weighs the 藏干 by 本气 0.6, 中气 0.3, 余气 0.1, the month three times over', () => {
    const s = strengthOf(A)
    // 生扶: 壬 1 + 癸 1 + 申 (庚 0.6, 壬 0.3); 克泄耗: 己 1 + 申戊 0.1 + 卯 3 + 日支未 1.5 + 时支未 1
    expect(s.support).toBe(2.9)
    expect(s.drain).toBe(6.6)
    expect(s.ratio).toBe(0.31)
    expect(s.band).toBe('偏弱')
    expect(s.roots).toEqual([{ pillar: '年支申', stem: '壬', qi: '中气' }])
    expect(s.season).toBe(false)
  })

  it('halves a clashed month', () => {
    // 卯 clashed by 酉 in the day pillar
    expect(strengthOf(['壬申', '癸卯', '癸酉', '己未']).monthClashed).toBe(true)
    expect(strengthOf(A).monthClashed).toBe(false)
  })

  it('agrees with the book on at least 85% of the charts it calls plainly strong or weak', () => {
    const plain = book.filter((c) => c.verdict === '强' || c.verdict === '弱')
    const right = plain.filter((c) => {
      const b = basisOf(c.pillars.split(' '))
      return (b.favor.side === 'strong') === (c.verdict === '强')
    })
    expect(plain.length).toBeGreaterThanOrEqual(15)
    expect(right.length / plain.length).toBeGreaterThanOrEqual(0.85)
  })

  it('flags most charts the book reads as 从 or 专旺, without changing the default', () => {
    const flagged = (v: BookCase['verdict'], c: '从弱' | '专旺') =>
      book.filter((x) => x.verdict === v).filter((x) => strengthOf(x.pillars.split(' ')).candidates.includes(c)).length /
      book.filter((x) => x.verdict === v).length
    expect(flagged('从弱', '从弱')).toBeGreaterThanOrEqual(0.6)
    expect(flagged('专旺', '专旺')).toBeGreaterThanOrEqual(0.6)
  })
})

describe('格局', () => {
  it('takes the month 本气, and lists a 透出 中气 as a candidate', () => {
    const p = patternOf(A)
    expect(p.name).toBe('食神格')
    expect(p.from).toContain('不透')
    expect(patternOf(['甲子', '丙寅', '甲午', '丙寅']).name).toBe('建禄格')
    expect(patternOf(['甲子', '丁卯', '甲午', '丙寅']).name).toBe('羊刃格')
    // 申 本气 庚 not shown, 中气 壬 shown in the year
    expect(patternOf(['壬子', '戊申', '甲午', '乙亥']).candidates.some((c) => c.text.includes('壬透出'))).toBe(true)
  })
})

describe('喜忌', () => {
  it('reads sample A: 食伤 heaviest, so 金 (印) then 水; 木 and 火 avoided, 土 depending', () => {
    const f = basisOf(A).favor
    expect(f.method).toBe('扶抑')
    expect(f.like.map((x) => x.element)).toEqual(['金', '水'])
    expect(f.avoid.map((x) => x.element)).toEqual(['木', '火'])
    expect(f.depends.map((x) => x.element)).toEqual(['土'])
    expect(f.tiaohou.stems).toBe('庚辛')
    expect(standing(f, '火')).toBe(-1)
  })

  it('puts every element in exactly one group', () => {
    for (const c of book) {
      const f = basisOf(c.pillars.split(' ')).favor
      const all = [...f.like, ...f.avoid, ...f.depends].map((x) => x.element).sort()
      expect(all).toEqual(['土', '木', '水', '火', '金'].sort())
    }
  })

  it('in winter, takes the 调候 element first when the chart lacks it (default school)', () => {
    // 甲 born 子月, strong on 水, no 火 anywhere: 调候 丁 (食伤, already liked) comes first
    const f = basisOf(['壬子', '壬子', '甲子', '壬申']).favor
    expect(f.tiaohou.urgent).toBe(true)
    expect(f.tiaohou.present).toBe(false)
    expect(f.like[0].element).toBe('火')
    expect(f.method).toBe('调候')
    // 庚 born 子月, weak: 调候 丁 is 官杀 and avoided, so it only depends
    const g = basisOf(['壬子', '壬子', '庚辰', '戊子']).favor
    expect(g.depends.some((x) => x.element === '火' && x.when.includes('调候'))).toBe(true)
    expect(g.method).toBe('扶抑')
  })

  it('with the 调候 school, always puts the table first', () => {
    const f = basisOf(A, { yongshen: 'tiaohou' }).favor
    expect(f.like[0].element).toBe('金')
    expect(f.method).toBe('调候')
    const g = basisOf(['甲子', '丙寅', '甲午', '丙寅'], { yongshen: 'tiaohou' }).favor
    expect(g.like[0].element).toBe('火') // 甲 寅月 丙癸
  })

  it('gives the other side as well in the 中和 band', () => {
    const mid = book.find((c) => basisOf(c.pillars.split(' ')).strength.band === '中和')!
    const b = basisOf(mid.pillars.split(' '))
    expect(b.alt).toBeDefined()
    expect(b.alt!.side).not.toBe(b.favor.side)
  })

  it('names the 十神 groups by element', () => {
    expect(groupOf('水', '金')).toBe('印')
    expect(groupOf('水', '土')).toBe('官杀')
    expect(groupOf('水', '火')).toBe('财')
    expect(groupOf('水', '木')).toBe('食伤')
    expect(hiddenOf('未')).toEqual(['己', '丁', '乙'])
  })
})

describe('调候表', () => {
  it('has twelve months of valid 天干 for each 日主', () => {
    for (const months of Object.values(TIAOHOU)) {
      expect(months).toHaveLength(12)
      for (const m of months) expect(m).toMatch(/^[甲乙丙丁戊己庚辛壬癸]+$/)
    }
    // checked against the text: 「先庚后壬」
    expect(TIAOHOU.甲[2]).toBe('庚壬丁')
  })
})

describe('方向', () => {
  it('words a score', () => {
    expect(verdictOf(0.6)).toBe('助力')
    expect(verdictOf(0.2)).toBe('偏助力')
    expect(verdictOf(0)).toBe('平')
    expect(verdictOf(-0.3)).toBe('偏阻力')
    expect(verdictOf(-0.7)).toBe('阻力')
    expect(nearVerdict(0.48)).toBe('助力')
    expect(nearVerdict(0.3)).toBeUndefined()
  })
  it('blends the layers, the one asked about weighing most', () => {
    expect(blend([0, 1])).toBe(0.65)
    expect(blend([1, 0, 0, 0])).toBe(0.1)
  })
})
