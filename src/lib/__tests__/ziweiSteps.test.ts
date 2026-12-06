import { describe, expect, it } from 'vitest'
import { buildHoroscope, buildZiwei } from '../ziwei'
import { findPatterns } from '../ziweiPatterns'
import { DEFAULT_ZIWEI_SCHOOLS } from '../ziweiSchools'
import { blend } from '../steps'
import { palaceBand, palaceScore, ziweiNatal, ziweiSteps, ziweiStepsText } from '../ziweiSteps'

// 样例 A（虚构）：女，1992-03-08 14:20
const INPUT = { year: 1992, month: 3, day: 8, hour: 14, minute: 20, gender: 0 as const }
const A = buildZiwei(INPUT, DEFAULT_ZIWEI_SCHOOLS)
const P = findPatterns(A)
const L = buildHoroscope(INPUT, DEFAULT_ZIWEI_SCHOOLS, { year: 2027, month: 2, day: 8, hour: 7 })

describe('紫微 分步推演', () => {
  it('scores a palace by its 主星 brightness, 吉煞, 生年四化, and half its 三方四正', () => {
    // 命宫申: 七杀庙 +2, 对宫迁移 (紫微天府 …) and 三合 官禄、财帛 at half
    const soul = palaceScore(A, '申')
    expect(soul.name).toBe('命宫')
    expect(soul.because[0]).toBe('七杀庙+2')
    expect(soul.because.filter((b) => b.includes('半分'))).toHaveLength(3)
    expect(soul.score).toBe(5.63)
    expect(soul.band).toBe('强')
    expect(palaceBand(0)).toBe('弱')
    expect(palaceBand(3.4)).toBe('中')
  })

  it('borrows the opposite 主星 for an empty palace', () => {
    const empty = Object.values(A.palaces).find((p) => p.major.length === 0)
    if (!empty) return
    const s = palaceScore(A, empty.branch)
    expect(s.borrowed).toBe(true)
    expect(s.because.some((b) => b.startsWith('借对宫'))).toBe(true)
  })

  it('reads the 本命 with its 身宫, 生年四化 and the palace of the 方面', () => {
    const n = ziweiNatal(A, P, '事业')
    expect(n.body).toBe('福德宫')
    expect(n.aspect?.name).toBe('官禄')
    expect(n.mutagens.map((m) => `${m.star}${m.mutagen}`).sort()).toEqual(['天梁禄', '左辅科', '武曲忌', '紫微权'].sort())
  })

  it('reads a year as 本命, 大限 and 流年, and finds the 方面 palace of each layer', () => {
    const s = ziweiSteps(A, P, L, { kind: 'year', year: 2027 }, '事业')
    expect(s.layers.map((l) => l.kind)).toEqual(['本命', '大限', '流年'])
    expect(s.layers.map((l) => l.period)).toEqual(['natal', 'd4', '2027'])
    expect(s.layers[1].label).toBe('大限 乙巳（35–44岁，命宫在本命子女宫）')
    expect(s.layers[2].because[1].text).toMatch(/^流年官禄宫在本命田宅宫（亥）/)
    expect(s.layers[2].aspect).toMatch(/^事业：流年官禄宫在本命田宅宫/)
    // 巨门化忌 lands in 子女 (巳), facing the 流年官禄 (亥): half of −1.25
    expect(s.layers[2].because[2].text).toMatch(/巨门化忌入本命子女宫，冲官禄宫（-0.625）/)
    expect(s.score).toBe(blend([s.layers[1].score, s.layers[2].score]))
  })

  it('marks 忌叠 when a layer\'s 化忌 meets one above it or the 生年忌', () => {
    const s = ziweiSteps(A, P, L, { kind: 'day', year: 2027, month: 2, day: 8 })
    expect(s.layers.map((l) => l.period)).toEqual(['natal', 'd4', '2027', '2027/m02', '2027/m02/d08'])
    const day = s.layers[4].because.map((b) => b.text).join('\n')
    expect(day).toMatch(/忌叠：流日化忌与流月忌同宫、生年忌对冲（3忌）/)
    expect(s.layers.map((l) => l.depth)).toEqual(['line', 'line', 'line', 'line', 'full'])
  })

  it('writes the 分步依据 with the 方向 word first', () => {
    const s = ziweiSteps(A, P, L, { kind: 'year', year: 2027 }, '事业')
    const text = ziweiStepsText(s)
    expect(text.split('\n')[1]).toBe(`结论：${s.verdict}（农历 2027 年，事业${s.near ? `，接近${s.near}` : ''}）`)
    expect(text).toMatch(/^① 本命：命宫申：七杀庙；宫位分 5\.63（强）/m)
    expect(text).toMatch(new RegExp(`^③ 流年 丁未（农历2027年）：${s.layers[2].verdict}[，。]`, 'm'))
  })
})
