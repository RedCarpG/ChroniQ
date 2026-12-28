import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { hant, loadHant } from '../hant'
import { HANT_FIXES } from '../hantFixes'
import { toTrad } from '../trad'

beforeAll(() => loadHant())

describe('hant', () => {
  it('converts by word, not by character', () => {
    expect(hant('头发与发展')).toBe('頭髮與發展')
    expect(hant('历法数据由 {lib} 提供 · 仅供参考')).toBe('曆法數據由 {lib} 提供 · 僅供參考')
  })

  it('keeps the 命理 forms of the terms, in 繁體 already or inside a 简体 sentence', () => {
    for (const term of ['天干', '藏干', '相冲', '丑未相刑', '斗柄指月']) {
      expect(hant(toTrad(term))).toBe(toTrad(term))
    }
    expect(hant('日主在地支藏干里的同类五行。')).toContain('藏干')
    expect(hant('天干是{star}。')).toBe('天干是{star}。')
  })

  it('takes 丑, 斗 and 冲 in the sense this app uses them', () => {
    expect(hant('丑未相刑')).toBe('丑未相刑')
    expect(hant('北斗七星的斗柄')).toBe('北斗七星的斗柄')
    expect(hant('原局刑冲合会，冲太岁')).toBe('原局刑沖合會，沖太歲')
    expect(hant('土星冲日，主冲劲，易冲动，与冲突')).toBe('土星衝日，主衝勁，易衝動，與衝突')
  })

  it('keeps 咸, 凶 and the star 天梁 as they are', () => {
    for (const s of ['咸', '泽山咸', '咸池', '东咸']) expect(hant(s)).not.toContain('鹹')
    expect(hant('用克体，诸事凶')).toContain('諸事凶')
    expect(toTrad('天梁')).toBe('天梁')
    expect(hant('天梁')).toBe('天梁')
    expect(hant('天梁在命宫')).toContain('天梁')
    expect(toTrad('作梁')).toBe('作樑')
  })

  it('keeps 占 for divining, 佔 for occupying', () => {
    for (const s of ['占', '占法', '占卜', '占星', '占验记录', '记入占验', '换占法', '静占', '行人占', '考变占', '物数占例', '西方占星']) {
      expect(hant(s)).not.toContain('佔')
    }
    expect(hant('记入占验')).toBe('記入占驗')
    expect(hant('数据库占用')).toContain('佔用')
    expect(hant('尚未占有')).toContain('佔有')
    expect(hant('帮扶占 62%')).toContain('佔')
    expect(hant('截路空亡按年干起，占相邻两宫')).toContain('佔相鄰')
    expect(hant('人数占 30%')).toContain('佔')
  })

  it('has no lookbehind in its source', () => {
    // hant.ts is in the entry chunk: Safari 16.3 and before (iOS 16.3) fail to parse a regex literal with
    // a lookbehind, and the whole site would load blank
    const src = readFileSync(join(__dirname, '../hant.ts'), 'utf8')
    expect(src).not.toContain('(?<=')
    expect(src).not.toContain('(?<!')
  })

  it('leaves text with no Chinese, and its slots, alone', () => {
    expect(hant('Saturn {n}')).toBe('Saturn {n}')
  })

  it('has fixes that say something', () => {
    for (const [wrong, right] of HANT_FIXES) expect(wrong).not.toBe(right)
  })
})
