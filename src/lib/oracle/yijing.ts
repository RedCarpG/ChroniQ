// 周易筮占: six tosses make a hexagram (本卦); its 老阴 and 老阳 lines turn over to give the 之卦; then
// which words of the 經 to read follows 朱熹《易學啟蒙·考變占》. The tossing takes a random source,
// so tests can pass their own; everything after the six numbers is pure.
//
// Lines are held as bits, bit 0 = 初爻 (the bottom line), 1 = 陽. See docs/rfc/RFC-oracle-lab.md.

import { BITS, TEXT_HANS, TEXT_HANT, type YijingText } from './yijingText'

/** 6 老阴 (changes to 陽), 7 少阳, 8 少阴, 9 老阳 (changes to 陰) */
export type LineValue = 6 | 7 | 8 | 9

export type Trigram = '乾' | '兑' | '离' | '震' | '巽' | '坎' | '艮' | '坤'

/** Trigram by its three bits (bit 0 = its bottom line) */
const TRIGRAMS: Trigram[] = ['坤', '震', '坎', '兑', '艮', '离', '巽', '乾']
/** What each trigram stands for in the full names (水雷屯, 乾为天) */
const IMAGE: Record<Trigram, string> = { 乾: '天', 兑: '泽', 离: '火', 震: '雷', 巽: '风', 坎: '水', 艮: '山', 坤: '地' }

const INDEX_BY_BITS = new Map(BITS.map((b, i) => [b, i]))

export interface Hexagram {
  /** King Wen number, 1–64 */
  number: number
  bits: number
  name: string
  /** 水雷屯, 乾为天 */
  fullName: string
  upper: Trigram
  lower: Trigram
}

export function hexagram(bits: number): Hexagram {
  const i = INDEX_BY_BITS.get(bits & 63)
  if (i === undefined) throw new Error(`no hexagram ${bits}`)
  const lower = TRIGRAMS[bits & 7]
  const upper = TRIGRAMS[(bits >> 3) & 7]
  const name = TEXT_HANS[i].name
  return {
    number: i + 1,
    bits: bits & 63,
    name,
    fullName: upper === lower ? `${name}为${IMAGE[upper]}` : `${IMAGE[upper]}${IMAGE[lower]}${name}`,
    upper,
    lower,
  }
}

/** The 經 of a hexagram, 简体 or 繁體 */
export function yijingText(number: number, script: 'hans' | 'hant' = 'hans'): YijingText {
  return (script === 'hant' ? TEXT_HANT : TEXT_HANS)[number - 1]
}

/** 初九, 六二 … 上六: the 爻's name from its place (1–6) and whether it is 陽 */
export function lineLabel(place: number, yang: boolean): string {
  const n = yang ? '九' : '六'
  if (place === 1) return `初${n}`
  if (place === 6) return `上${n}`
  return `${n}${'二三四五'[place - 2]}`
}

export interface Cast {
  /** 初爻 first */
  values: LineValue[]
  ben: Hexagram
  /** 之卦; the same as ben when nothing changes */
  zhi: Hexagram
  /** Places (1–6) of the 老阴 and 老阳 lines */
  changing: number[]
}

export function castFromValues(values: readonly number[]): Cast {
  if (values.length !== 6 || values.some((v) => v < 6 || v > 9 || !Number.isInteger(v)))
    throw new Error('six values, each 6, 7, 8 or 9')
  let ben = 0
  let zhi = 0
  const changing: number[] = []
  values.forEach((v, i) => {
    const yang = v === 7 || v === 9
    if (yang) ben |= 1 << i
    if (yang !== (v === 6 || v === 9)) zhi |= 1 << i
    if (v === 6 || v === 9) changing.push(i + 1)
  })
  return { values: values as LineValue[], ben: hexagram(ben), zhi: hexagram(zhi), changing }
}

// ── Tossing ────────────────────────────────────────────────────────────────────────────────────

/** A random integer in [0, n): crypto by default, any function in tests */
export type Random = (n: number) => number

export const cryptoRandom: Random = (n) => {
  // rejection sampling: no bias for any n up to 2^32
  const limit = Math.floor(0x1_0000_0000 / n) * n
  const buf = new Uint32Array(1)
  for (;;) {
    crypto.getRandomValues(buf)
    if (buf[0] < limit) return buf[0] % n
  }
}

/**
 * 金钱卦: three coins; 字 (the inscribed side) counts 2, 背 counts 3, so the sum is 6–9. Three 背 make
 * 老阳 (9), one 背 少阳 (7), two 背 少阴 (8), none 老阴 (6), as in the 火珠林 tradition.
 */
export function tossCoins(random: Random = cryptoRandom): { coins: [boolean, boolean, boolean]; value: LineValue } {
  const coins = [0, 1, 2].map(() => random(2) === 1) as [boolean, boolean, boolean]
  const value = coins.reduce<number>((s, back) => s + (back ? 3 : 2), 0) as LineValue
  return { coins, value }
}

/**
 * 大衍筮法 (《繫辭上》「大衍之數五十，其用四十有九」), played out: 49 stalks, three changes per line. Each
 * change splits the stalks at random, takes one, counts each heap by fours and sets the remainders
 * aside (1–4 each, 4 when it comes out even). Gives 6 : 7 : 8 : 9 as 1 : 5 : 7 : 3 out of 16.
 */
export function tossYarrow(random: Random = cryptoRandom): { removed: [number, number, number]; value: LineValue } {
  let stalks = 49
  const removed: number[] = []
  for (let change = 0; change < 3; change++) {
    // split into two heaps; one stalk from the right heap is hung between the fingers, and both
    // heaps keep at least one stalk to count
    const left = 1 + random(stalks - 2)
    const right = stalks - left - 1
    const rest = (n: number) => (n % 4 === 0 ? 4 : n % 4)
    const out = 1 + rest(left) + rest(right)
    removed.push(out)
    stalks -= out
  }
  // what is left is 36, 32, 28 or 24 stalks: divided by 4 gives 9, 8, 7, 6
  return { removed: removed as [number, number, number], value: (stalks / 4) as LineValue }
}

// ── Which words to read: 朱熹《易學啟蒙·考變占》 ─────────────────────────────────────────────────

export type Passage =
  | { hex: 'ben' | 'zhi'; part: 'judgment' }
  | { hex: 'ben' | 'zhi'; part: 'line'; place: number }
  | { hex: 'ben' | 'zhi'; part: 'extra' }

export interface Reading {
  /** e.g. ZX-2 (考变占, two lines change) */
  ruleId: string
  /** The words to read, the main one first */
  passages: Passage[]
  /** The rule in plain words */
  says: string
  /** The rule as 朱熹 wrote it */
  quote: string
  /** A: the text says so; B: worked out from his chart (三爻变, which ten 主贞) */
  grade: 'A' | 'B'
  /** 贞 (本卦) and 悔 (之卦): which one leads, when both are read */
  lead?: 'ben' | 'zhi'
}

export const KAOBIANZHAN_SOURCE =
  '朱熹《易學啟蒙·考變占》，據胡方平《易學啟蒙通釋》卷下（四庫全書本，維基文庫）'

export function reading(cast: Cast): Reading {
  const c = cast.changing
  const unchanged = [1, 2, 3, 4, 5, 6].filter((p) => !c.includes(p))
  switch (c.length) {
    case 0:
      return {
        ruleId: 'ZX-0',
        passages: [{ hex: 'ben', part: 'judgment' }],
        says: '六爻都不变：读本卦卦辞（内卦为贞，外卦为悔）。',
        quote: '六爻皆不變，則占本卦彖辭，而以内卦為貞，外卦為悔。',
        grade: 'A',
      }
    case 1:
      return {
        ruleId: 'ZX-1',
        passages: [{ hex: 'ben', part: 'line', place: c[0] }],
        says: '一爻变：读本卦这一变爻的爻辞。',
        quote: '一爻變，則以本卦變爻辭占。',
        grade: 'A',
      }
    case 2:
      return {
        ruleId: 'ZX-2',
        passages: [
          { hex: 'ben', part: 'line', place: c[1] },
          { hex: 'ben', part: 'line', place: c[0] },
        ],
        says: '二爻变：读本卦两个变爻的爻辞，以上面那一爻为主。',
        quote: '二爻變，則以本卦二變爻辭占，仍以上爻為主。',
        grade: 'A',
      }
    case 3: {
      // 朱熹's chart lists the twenty three-line changes in order; the first ten are exactly those that
      // move the 初爻 (from 乾: 否 漸 旅 咸 渙 未濟 困 蠱 井 恆), so they lead with the 本卦 (貞)
      const lead = c.includes(1) ? 'ben' : 'zhi'
      return {
        ruleId: 'ZX-3',
        passages:
          lead === 'ben'
            ? [{ hex: 'ben', part: 'judgment' }, { hex: 'zhi', part: 'judgment' }]
            : [{ hex: 'zhi', part: 'judgment' }, { hex: 'ben', part: 'judgment' }],
        says:
          '三爻变：读本卦和之卦的卦辞，本卦为贞、之卦为悔。' +
          (lead === 'ben' ? '变爻含初爻，属前十卦，以本卦为主。' : '变爻不含初爻，属后十卦，以之卦为主。'),
        quote: '三爻變，則占本卦及之卦之彖辭，即以本卦為貞，之卦為悔。前十卦主貞，後十卦主悔。',
        grade: 'B',
        lead,
      }
    }
    case 4:
      return {
        ruleId: 'ZX-4',
        passages: [
          { hex: 'zhi', part: 'line', place: unchanged[0] },
          { hex: 'zhi', part: 'line', place: unchanged[1] },
        ],
        says: '四爻变：读之卦里两个不变爻的爻辞，以下面那一爻为主。',
        quote: '四爻變，則以之卦二不變爻占，仍以下爻為主。',
        grade: 'A',
      }
    case 5:
      return {
        ruleId: 'ZX-5',
        passages: [{ hex: 'zhi', part: 'line', place: unchanged[0] }],
        says: '五爻变：读之卦里那个不变爻的爻辞。',
        quote: '五爻變，則以之卦不變爻占。',
        grade: 'A',
      }
    default: {
      // 乾 and 坤 have their 用九 / 用六
      const qianKun = cast.ben.number <= 2
      return {
        ruleId: 'ZX-6',
        passages: qianKun ? [{ hex: 'ben', part: 'extra' }] : [{ hex: 'zhi', part: 'judgment' }],
        says: qianKun
          ? `六爻全变：${cast.ben.name}卦读「${cast.ben.number === 1 ? '用九' : '用六'}」。`
          : '六爻全变：读之卦的卦辞。',
        quote: '六爻變，則乾坤占二用，餘卦占之卦彖辭。',
        grade: 'A',
      }
    }
  }
}

/** The words of one passage, with its label (卦辞, 初九, 用九 …) */
export function passageText(cast: Cast, p: Passage, script: 'hans' | 'hant' = 'hans'): { label: string; text: string } {
  const hex = p.hex === 'ben' ? cast.ben : cast.zhi
  const t = yijingText(hex.number, script)
  if (p.part === 'judgment') return { label: '卦辞', text: t.judgment }
  if (p.part === 'extra') return { label: t.extra!.label, text: t.extra!.text }
  return { label: lineLabel(p.place, ((hex.bits >> (p.place - 1)) & 1) === 1), text: t.lines[p.place - 1] }
}
