// The eight trigrams as 《梅花易數》 uses them: 先天 numbers, 五行, 後天 directions, when each is 旺 or
// 衰, and the 時序, 地理 and 屋舍 lines of 「八卦萬物屬類」. Quoted lines are short and keep the 繁體
// of the source (維基文庫《梅花易數》卷一, CC BY-SA 4.0; see src/lib/DATA_SOURCES.md).
//
// Bits as in yijing.ts: bit 0 is the trigram's bottom line, 1 = 陽.

import type { Trigram } from './yijing'

export type { Trigram }

export type Element = '金' | '木' | '水' | '火' | '土'

export const BRANCHES = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'] as const
export type Branch = (typeof BRANCHES)[number]

export interface TrigramInfo {
  name: Trigram
  /** 先天數: 乾一 兌二 離三 震四 巽五 坎六 艮七 坤八 (卷一「周易卦數」) */
  number: number
  bits: number
  /** 卷一「八宮所屬五行」 */
  element: Element
  /** 後天方位 (總目附錄「乾西北屬金……此為後天之方位也」) */
  direction: string
  /** The branches its 時序 names (卷一「八卦萬物屬類」), in order */
  timeBranches: Branch[]
  /** 「時序」, 「地理」, 「屋舍」 as the source has them */
  timeLine: string
  placeLine: string
  houseLine: string
}

export const TRIGRAMS: Record<Trigram, TrigramInfo> = {
  乾: {
    name: '乾', number: 1, bits: 0b111, element: '金', direction: '西北', timeBranches: ['戌', '亥'],
    timeLine: '秋、九十月之交、戌亥年月日時、一四九年月日時',
    placeLine: '西北方、京都、大郡、形勝之地、高亢之所',
    houseLine: '公廨、樓臺、高堂、大廈、驛舍、西北向之居',
  },
  兑: {
    name: '兑', number: 2, bits: 0b011, element: '金', direction: '西', timeBranches: ['酉'],
    timeLine: '秋八月、酉年月日時、二四九月日',
    placeLine: '澤、水際、缺池、廢井、山崩破裂之地、其地為剛鹵',
    houseLine: '西向之居、近澤之居、敗牆壁宅、戶有損',
  },
  离: {
    name: '离', number: 3, bits: 0b101, element: '火', direction: '南', timeBranches: ['午'],
    timeLine: '夏五月、午火年月日時、三二七日',
    placeLine: '南方、幹亢之地、窖灶、爐冶之所、剛燥厥地、其地面陽',
    houseLine: '南舍之居、陽明之宅、明窗、虛室',
  },
  震: {
    name: '震', number: 4, bits: 0b001, element: '木', direction: '东', timeBranches: ['卯'],
    timeLine: '春三月、卯年月日時、四三八月日',
    placeLine: '東方、樹木、鬧市、大途、竹林、草木茂盛之所',
    houseLine: '東向之居、山林之處、樓閣',
  },
  巽: {
    name: '巽', number: 5, bits: 0b110, element: '木', direction: '东南', timeBranches: ['辰', '巳'],
    timeLine: '春夏之交、三五八之時月日、辰巳月日時',
    placeLine: '東南方之地、草木茂秀之所、花果菜園',
    houseLine: '東南向之居、寺觀樓臺、山林之居',
  },
  坎: {
    name: '坎', number: 6, bits: 0b010, element: '水', direction: '北', timeBranches: ['子'],
    timeLine: '冬十一月、子年月日時、一六月日',
    placeLine: '北方、江湖、溪澗、泉井、卑濕之地（溝瀆、池沼、凡有水處）',
    houseLine: '向北之居、近水、水閣、江樓、花酒長器、宅中混地之處',
  },
  艮: {
    name: '艮', number: 7, bits: 0b100, element: '土', direction: '东北', timeBranches: ['丑', '寅'],
    timeLine: '冬春之月、十二月丑寅年月日時、七五十數月日、土年月日時',
    placeLine: '山徑路、近山城、丘陵、墳墓、東北方',
    houseLine: '東北方之居、山居近石、近路之宅',
  },
  坤: {
    name: '坤', number: 8, bits: 0b000, element: '土', direction: '西南', timeBranches: ['未', '申'],
    timeLine: '辰戌丑未月、未申年月日時、八五十月日',
    placeLine: '田野、鄉裏、平地、西南方',
    houseLine: '西南向、村居、田舍、矮屋、土階、倉庫',
  },
}

const BY_NUMBER: Trigram[] = ['坤', '乾', '兑', '离', '震', '巽', '坎', '艮']
const BY_BITS: Trigram[] = ['坤', '震', '坎', '兑', '艮', '离', '巽', '乾']

/** The trigram a number gives once divided by eight (卷一「卦以八除」: a remainder of 0 is 坤) */
export function trigramOfNumber(n: number): Trigram {
  return BY_NUMBER[((n % 8) + 8) % 8]
}

export function trigramOfBits(bits: number): Trigram {
  return BY_BITS[bits & 7]
}

const GENERATES: Record<Element, Element> = { 金: '水', 水: '木', 木: '火', 火: '土', 土: '金' }
const OVERCOMES: Record<Element, Element> = { 金: '木', 木: '土', 土: '水', 水: '火', 火: '金' }

/** How a stands to b: a 生 b, a 克 b, b 生 a, b 克 a, or 比和 (卷一「五行生克」) */
export type Relation = 'generates' | 'overcomes' | 'generatedBy' | 'overcomeBy' | 'same'

export function relation(a: Element, b: Element): Relation {
  if (a === b) return 'same'
  if (GENERATES[a] === b) return 'generates'
  if (OVERCOMES[a] === b) return 'overcomes'
  if (GENERATES[b] === a) return 'generatedBy'
  return 'overcomeBy'
}

/** 旺 or 衰 by the month's branch (卷一「卦氣旺」「卦氣衰」, 卷二「衰旺論」); 平 otherwise.
 *  The month is the 節氣 month (月建): the source says only 春夏秋冬 and 辰戌丑未月 */
export type Vigor = '旺' | '衰' | '平'

const SEASON: Record<Branch, 'spring' | 'summer' | 'autumn' | 'winter' | 'earth'> = {
  寅: 'spring', 卯: 'spring', 巳: 'summer', 午: 'summer', 申: 'autumn', 酉: 'autumn', 亥: 'winter', 子: 'winter',
  辰: 'earth', 戌: 'earth', 丑: 'earth', 未: 'earth',
}
const STRONG = { spring: ['震', '巽'], summer: ['离'], autumn: ['乾', '兑'], winter: ['坎'], earth: ['坤', '艮'] } as const
const WEAK = { spring: ['坤', '艮'], summer: ['乾', '兑'], autumn: ['震', '巽'], winter: ['离'], earth: ['坎'] } as const

export function vigor(trigram: Trigram, monthBranch: Branch): Vigor {
  const season = SEASON[monthBranch]
  if ((STRONG[season] as readonly Trigram[]).includes(trigram)) return '旺'
  if ((WEAK[season] as readonly Trigram[]).includes(trigram)) return '衰'
  return '平'
}

/** Clock hours of a branch: 子 23–1, 丑 1–3 … */
export function branchHours(branch: Branch): { from: string; to: string } {
  const i = BRANCHES.indexOf(branch)
  const from = (i * 2 + 23) % 24
  const to = (from + 2) % 24
  const pad = (h: number) => `${String(h).padStart(2, '0')}:00`
  return { from: pad(from), to: pad(to) }
}

export const SOURCE_VOL1 = '《梅花易數》卷一'
export const SOURCE_VOL2 = '《梅花易數》卷二'
