// The four ways of casting on the 问事 table (RFC-oracle-3d §2). `method` is what a kept cast records
// (yijingLog), so it must not change: old records, the 2D page's before S5 among them, open by it.
import type { CastMethod } from '../../lib/oracle/yijingLog'

export const METHODS: { method: CastMethod; short: string; note: string }[] = [
  { method: 'coins', short: '页面掷', note: '点一次抛一爻，三枚硬币，字为 2、背为 3，相加得 6–9。' },
  { method: 'coinsByHand', short: '手里掷', note: '手里抛三枚硬币，每次点选有几个「背」（没有字的一面），从下往上共六次。' },
  { method: 'yarrow', short: '揲蓍', note: '按「大衍之数五十」模拟分蓍、挂一、揲四、归奇，每爻三变。' },
  { method: 'entered', short: '输入六个数', note: '已用蓍草或别的方式起好卦：从初爻到上爻填 6、7、8、9。' },
]

/** The ways of asking on the table (RFC-oracle-lab §3.1); each brings its own props and result */
export type OracleSystem = 'yijing' | 'meihua' | 'xiaoliuren' | 'liuren'

export const SYSTEMS: { system: OracleSystem; short: string; note: string }[] = [
  { system: 'yijing', short: '周易', note: '三枚铜钱六掷成卦，按朱熹《易学启蒙》的规则读卦辞爻辞。' },
  { system: 'meihua', short: '梅花', note: '梅花易数：按此刻或报数起卦，看本卦、互卦、变卦和体用，给出何时、何方、何处的候选。' },
  { system: 'liuren', short: '六壬', note: '大六壬：月将加时起课，排天地盘、四课、三传和十二天将，取传据《六壬大全》。' },
  { system: 'xiaoliuren', short: '小六壬', note: '掌上六宫：从大安起数月、日、时，看落在哪一宫。规则极简，结果粗略。' },
]

const SYSTEM_KEY = 'chroniq.oracleSystem'

export function loadSystem(): OracleSystem {
  try {
    const s = localStorage.getItem(SYSTEM_KEY)
    return SYSTEMS.some((x) => x.system === s) ? (s as OracleSystem) : 'yijing'
  } catch {
    return 'yijing'
  }
}

export function saveSystem(s: OracleSystem): void {
  try {
    localStorage.setItem(SYSTEM_KEY, s)
  } catch {
    // Storage unavailable: the choice lasts for this visit.
  }
}

export type MeihuaWay = 'time' | 'numbers'

export const MEIHUA_METHODS: { method: MeihuaWay; short: string; note: string }[] = [
  { method: 'time', short: '按此刻起卦', note: '以起卦时刻的年支、农历月日和时辰起卦（可改时间）。' },
  { method: 'numbers', short: '报数起卦', note: '报一到三个正整数：一个数为上卦、时辰为下卦；两个数分作上下卦；第三个数单独定动爻（本应用的约定）。' },
]

export const QUESTION_TYPES = [
  { type: 'traveler', short: '行人去向', note: '某人动不动、何时、往何方、去何处' },
  { type: 'travel', short: '出行', note: '自己出行顺不顺、怎么走' },
  { type: 'general', short: '通用', note: '只看体用吉凶' },
] as const

export const POSTURES = [
  { posture: 'walk', short: '走' },
  { posture: 'stand', short: '站' },
  { posture: 'sit', short: '坐' },
  { posture: 'lie', short: '躺' },
] as const

export const XL_METHODS: { method: MeihuaWay; short: string; note: string }[] = [
  { method: 'time', short: '按此刻起课', note: '以起课时刻的农历月、日和时辰数（可改时间）。' },
  { method: 'numbers', short: '报三个数', note: '报三个正整数，代替月、日、时去数（民间做法）。' },
]

export const LR_METHODS: { method: MeihuaWay; short: string; note: string }[] = [
  { method: 'time', short: '按此刻起课', note: '以起课时刻定月将（中气换将）、日干支和占时（可改时间）。' },
]
