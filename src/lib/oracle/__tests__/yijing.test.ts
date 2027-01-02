import { describe, expect, it } from 'vitest'
import { BITS, TEXT_HANS, TEXT_HANT } from '../yijingText'
import {
  castFromValues,
  hexagram,
  lineLabel,
  passageText,
  reading,
  tossCoins,
  tossYarrow,
  type LineValue,
  type Random,
} from '../yijing'

/** A seeded random source (mulberry32), so the tossing tests are repeatable */
function seeded(seed: number): Random {
  let a = seed >>> 0
  return (n) => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * n)
  }
}

/** Values for a hexagram with the given lines changing: 陽 lines 7/9, 陰 lines 8/6 */
function valuesFor(bits: number, changing: number[]): LineValue[] {
  return [0, 1, 2, 3, 4, 5].map((i) => {
    const yang = ((bits >> i) & 1) === 1
    const moves = changing.includes(i + 1)
    return (yang ? (moves ? 9 : 7) : moves ? 6 : 8) as LineValue
  })
}

describe('周易 text', () => {
  it('has 坤\'s 卦辞 whole, and the received readings where the page follows another edition', () => {
    const at = (number: number) => TEXT_HANT[number - 1]
    expect(at(2).judgment).toBe('元亨。利牝馬之貞。君子有攸往，先迷後得主，利。西南得朋，東北喪朋。安貞吉。')
    expect(at(61).lines[3]).toContain('月幾望')
    expect(at(52).lines[4]).toContain('言有序')
    expect(at(21).lines[2]).toContain('噬腊肉')
    expect(at(47).lines[3]).toContain('來徐徐')
  })
  it('has 64 hexagrams with distinct lines, six 爻 each, and 用九/用六 only for 乾 and 坤', () => {
    expect(new Set(BITS).size).toBe(64)
    for (const t of [TEXT_HANS, TEXT_HANT]) {
      expect(t).toHaveLength(64)
      t.forEach((h, i) => {
        expect(h.judgment.length).toBeGreaterThan(0)
        expect(h.lines).toHaveLength(6)
        expect(!!h.extra).toBe(i < 2)
      })
    }
    expect(TEXT_HANS[0].extra).toEqual({ label: '用九', text: '见群龙无首，吉。' })
    expect(TEXT_HANS[1].extra?.label).toBe('用六')
  })

  it('keeps 乾 as 乾 in 简体 (OpenCC alone would make it 干)', () => {
    expect(TEXT_HANS[0].name).toBe('乾')
    expect(TEXT_HANS[0].lines[2]).toContain('君子终日乾乾')
  })
})

describe('hexagram', () => {
  it('names hexagrams from their lines', () => {
    expect(hexagram(0b111111)).toMatchObject({ number: 1, name: '乾', fullName: '乾为天' })
    expect(hexagram(0)).toMatchObject({ number: 2, name: '坤', fullName: '坤为地' })
    // 屯: 震 below (初爻 陽), 坎 above
    expect(hexagram(0b010001)).toMatchObject({ number: 3, fullName: '水雷屯', lower: '震', upper: '坎' })
    expect(hexagram(0b000111)).toMatchObject({ number: 11, fullName: '地天泰' })
    expect(hexagram(0b010101)).toMatchObject({ number: 63, fullName: '水火既济' })
  })

  it('labels lines 初九 … 上六', () => {
    expect(lineLabel(1, true)).toBe('初九')
    expect(lineLabel(2, false)).toBe('六二')
    expect(lineLabel(5, true)).toBe('九五')
    expect(lineLabel(6, false)).toBe('上六')
  })
})

describe('castFromValues', () => {
  it('turns 老阴 and 老阳 over for the 之卦', () => {
    // 乾 with 初九 moving → 姤
    const c = castFromValues([9, 7, 7, 7, 7, 7])
    expect(c.ben.name).toBe('乾')
    expect(c.zhi.name).toBe('姤')
    expect(c.changing).toEqual([1])
  })

  it('agrees with a bitwise flip for every hexagram and every set of changing lines', () => {
    for (const bits of BITS) {
      for (let mask = 0; mask < 64; mask++) {
        const changing = [1, 2, 3, 4, 5, 6].filter((p) => (mask >> (p - 1)) & 1)
        const c = castFromValues(valuesFor(bits, changing))
        expect(c.ben.bits).toBe(bits)
        expect(c.zhi.bits).toBe(bits ^ mask)
        expect(c.changing).toEqual(changing)
      }
    }
  })

  it('refuses anything but six values of 6–9', () => {
    expect(() => castFromValues([7, 7, 7, 7, 7])).toThrow()
    expect(() => castFromValues([7, 7, 7, 7, 7, 5])).toThrow()
  })
})

describe('reading (朱熹《考變占》)', () => {
  const read = (bits: number, changing: number[]) => {
    const c = castFromValues(valuesFor(bits, changing))
    return { c, r: reading(c), texts: reading(c).passages.map((p) => passageText(c, p)) }
  }

  it('no change: the 本卦 卦辞', () => {
    const { r, texts } = read(0b010001, [])
    expect(r.ruleId).toBe('ZX-0')
    expect(texts[0]).toEqual({ label: '卦辞', text: '元亨，利贞。勿用有攸往，利建侯。' })
  })

  it('one change: that line of the 本卦 (畢萬遇屯之比, 初九)', () => {
    const { c, texts } = read(0b010001, [1])
    expect(c.zhi.name).toBe('比')
    expect(texts[0]).toEqual({ label: '初九', text: '磐桓，利居贞，利建侯。' })
  })

  it('two changes: both lines of the 本卦, the upper first', () => {
    const { r, texts } = read(0b111111, [2, 5])
    expect(r.ruleId).toBe('ZX-2')
    expect(texts.map((t) => t.label)).toEqual(['九五', '九二'])
  })

  it('three changes: both 卦辞; the ten that move 初爻 lead with the 本卦, the rest with the 之卦', () => {
    // 重耳 遇貞屯悔豫: 初, 四, 五 change → 屯 leads
    const a = read(0b010001, [1, 4, 5])
    expect(a.c.zhi.name).toBe('豫')
    expect(a.r.lead).toBe('ben')
    expect(a.r.passages[0]).toEqual({ hex: 'ben', part: 'judgment' })
    const b = read(0b111111, [2, 3, 4])
    expect(b.r.lead).toBe('zhi')
    expect(b.r.passages[0]).toEqual({ hex: 'zhi', part: 'judgment' })
    // from 乾, the first ten of his chart are exactly these
    const firstTen = [1, 2, 3, 4, 5, 6]
      .flatMap((a) => [1, 2, 3, 4, 5, 6].flatMap((b) => [1, 2, 3, 4, 5, 6].map((c) => [a, b, c])))
      .filter(([a, b, c]) => a < b && b < c && a === 1)
      .map((ch) => read(0b111111, ch).c.zhi.name)
    expect(firstTen.sort()).toEqual(['否', '渐', '旅', '咸', '涣', '未济', '困', '蛊', '井', '恒'].sort())
  })

  it('four changes: the two unchanged lines of the 之卦, the lower first', () => {
    const { r, c, texts } = read(0b111111, [1, 2, 3, 4])
    expect(r.ruleId).toBe('ZX-4')
    expect(c.zhi.name).toBe('观')
    expect(texts.map((t) => t.label)).toEqual(['九五', '上九'])
  })

  it('five changes: the one unchanged line of the 之卦 (穆姜 遇艮之隨, 六二)', () => {
    const { c, texts } = read(0b100100, [1, 3, 4, 5, 6])
    expect(c.ben.name).toBe('艮')
    expect(c.zhi.name).toBe('随')
    expect(texts[0].label).toBe('六二')
    expect(texts[0].text).toBe('系小子，失丈夫。')
  })

  it('six changes: 用九 for 乾, 用六 for 坤, the 之卦 卦辞 otherwise', () => {
    expect(read(0b111111, [1, 2, 3, 4, 5, 6]).texts[0]).toEqual({ label: '用九', text: '见群龙无首，吉。' })
    expect(read(0, [1, 2, 3, 4, 5, 6]).texts[0].label).toBe('用六')
    const other = read(0b010001, [1, 2, 3, 4, 5, 6])
    expect(other.c.zhi.name).toBe('鼎')
    expect(other.r.passages).toEqual([{ hex: 'zhi', part: 'judgment' }])
  })

  it('cites its rule for every case', () => {
    for (let n = 0; n <= 6; n++) {
      const r = read(0b101010, [1, 2, 3, 4, 5, 6].slice(0, n)).r
      expect(r.ruleId).toBe(`ZX-${n}`)
      expect(r.quote.length).toBeGreaterThan(0)
      expect(r.passages.length).toBeGreaterThan(0)
    }
  })
})

describe('tossing', () => {
  it('coins: 字 2, 背 3, so three 背 make 老阳', () => {
    const all = (back: boolean): Random => () => (back ? 1 : 0)
    expect(tossCoins(all(true)).value).toBe(9)
    expect(tossCoins(all(false)).value).toBe(6)
  })

  it('coins give 6:7:8:9 near 1:3:3:1', () => {
    const r = seeded(1)
    const n = 16000
    const count = { 6: 0, 7: 0, 8: 0, 9: 0 }
    for (let i = 0; i < n; i++) count[tossCoins(r).value]++
    expect(count[6] / n).toBeCloseTo(1 / 8, 1)
    expect(count[7] / n).toBeCloseTo(3 / 8, 1)
    expect(count[9] / n).toBeCloseTo(1 / 8, 1)
  })

  it('yarrow stalks: each change sets aside 5 or 9, then 4 or 8, and the line is 6–9 near 1:5:7:3', () => {
    const r = seeded(2)
    const n = 16000
    const count = { 6: 0, 7: 0, 8: 0, 9: 0 }
    for (let i = 0; i < n; i++) {
      const t = tossYarrow(r)
      expect([5, 9]).toContain(t.removed[0])
      expect([4, 8]).toContain(t.removed[1])
      expect([4, 8]).toContain(t.removed[2])
      count[t.value]++
    }
    expect(count[6] / n).toBeCloseTo(1 / 16, 1)
    expect(count[7] / n).toBeCloseTo(5 / 16, 1)
    expect(count[8] / n).toBeCloseTo(7 / 16, 1)
    expect(count[9] / n).toBeCloseTo(3 / 16, 1)
  })
})
