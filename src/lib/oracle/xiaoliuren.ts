// 小六壬 (RFC-oracle-lab §13): six palaces counted on the fingers, 大安 留连 速喜 赤口 小吉 空亡.
// From 大安 count the lunar month, from where that lands count the day, from there the hour (子 1):
// the palace reached is the answer. By numbers, three numbers stand for the month, day and hour.
// Pure; the moment comes from castTime.ts, shared with 梅花 and its settings.
//
// Grades: the reckoning is the common one (B), checked against tyme4ts's own LunarHour.getMinorRen().
// The verses differ from one almanac to the next and no printed text has been checked yet (§13 note),
// so the sayings here are plain summaries (C), not quotations.

import { castTime, type CastClock, type CastTime, type CastTimeSchools } from './castTime'
import type { Element } from './trigrams'

export const XIAOLIUREN_ENGINE = 'xiaoliuren@1'

export const PALACES = ['大安', '留连', '速喜', '赤口', '小吉', '空亡'] as const
export type Palace = (typeof PALACES)[number]

export interface PalaceInfo {
  name: Palace
  /** 吉 or 凶, as tyme4ts has them (every other palace) */
  luck: '吉' | '凶'
  element: Element
  direction: string
  /** The 神 commonly set beside it */
  deity: string
  /** The gist of its verse, in plain words */
  gist: string
  /** What its verse says of someone away */
  traveler: string
}

export const PALACE_INFO: Record<Palace, PalaceInfo> = {
  大安: { name: '大安', luck: '吉', element: '木', direction: '东', deity: '青龙', gist: '事事平安，宜静守', traveler: '行人还没动身' },
  留连: { name: '留连', luck: '凶', element: '水', direction: '北', deity: '玄武', gist: '事难成，拖延未决', traveler: '行人在路上，迟迟未回' },
  速喜: { name: '速喜', luck: '吉', element: '火', direction: '南', deity: '朱雀', gist: '喜事来得快', traveler: '行人很快就到' },
  赤口: { name: '赤口', luck: '凶', element: '金', direction: '西', deity: '白虎', gist: '防口舌是非', traveler: '行人途中有惊扰' },
  小吉: { name: '小吉', luck: '吉', element: '木', direction: '东南', deity: '六合', gist: '小有吉利，好商量', traveler: '行人即将回来' },
  空亡: { name: '空亡', luck: '凶', element: '土', direction: '中', deity: '勾陈', gist: '事多落空，不宜妄动', traveler: '行人没有音信' },
}

export interface XiaoliurenInput {
  method: 'time' | 'numbers'
  at: CastClock
  /** By numbers: three whole numbers ≥ 1, for the month, the day and the hour */
  numbers?: number[]
}

export interface XiaoliurenCast {
  engine: typeof XIAOLIUREN_ENGINE
  input: XiaoliurenInput
  schools: CastTimeSchools
  time: CastTime
  /** What is counted at each stage: month, day, hour */
  counts: [number, number, number]
  /** Where each stage lands (index into PALACES) */
  landings: [number, number, number]
  palace: Palace
}

const mod6 = (n: number) => ((n % 6) + 6) % 6

export function castXiaoliuren(input: XiaoliurenInput, schools: CastTimeSchools): XiaoliurenCast {
  const time = castTime(input.at, schools)
  let counts: [number, number, number]
  if (input.method === 'numbers') {
    const n = input.numbers
    if (!n || n.length !== 3 || !n.every((x) => Number.isInteger(x) && x >= 1 && x <= 1e9)) throw new Error('three whole numbers, each at least 1')
    counts = [n[0], n[1], n[2]]
  } else counts = [time.monthNumber, time.dayNumber, time.hourNumber]
  const m = mod6(counts[0] - 1)
  const d = mod6(m + counts[1] - 1)
  const h = mod6(d + counts[2] - 1)
  return {
    engine: XIAOLIUREN_ENGINE,
    input: { ...input, at: { ...input.at }, ...(input.numbers ? { numbers: [...input.numbers] } : {}) },
    schools: { yearBoundary: schools.yearBoundary, lateZi: schools.lateZi, leapMonth: schools.leapMonth },
    time,
    counts,
    landings: [m, d, h],
    palace: PALACES[h],
  }
}
