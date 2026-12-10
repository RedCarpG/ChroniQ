// 梅花易數 起卦 (先天, by the time or by numbers): 本卦, 動爻, 互卦, 變卦, 體 and 用. Pure: the same
// moment, numbers and settings always give the same cast. Rules from 《梅花易數》卷一 (「卦以八除」
// 「爻以六除」「互卦起例」「年月日時起例」「物數占例」); see docs/rfc/RFC-oracle-lab.md §4.2.
//
// A hexagram is six bits, bit 0 = 初爻; 互 and 變 come from bit operations, not lookup tables.

import { castTime, type CastClock, type CastTime } from './castTime'
import type { MeihuaSchoolSettings } from './meihuaSchools'
import { trigramOfBits, trigramOfNumber, TRIGRAMS, type Trigram } from './trigrams'
import { hexagram, type Hexagram } from './yijing'

export const MEIHUA_ENGINE = 'meihua@1'

export type MeihuaMethod = 'time' | 'numbers'

export interface MeihuaInput {
  method: MeihuaMethod
  /** The wall clock when it was cast; with numbers it still gives the 時數 and the month for 旺衰 */
  at: CastClock
  /** 報數: one number (物數: 上卦, the hour makes the 下卦), two (上卦, 下卦) or three (the third
   *  alone sets the 動爻, this app's convention) — whole numbers ≥ 1 */
  numbers?: number[]
}

/** One step of the reckoning, for showing the sums: n ÷ by leaves remainder */
export interface Division {
  sum: number
  by: 8 | 6
  remainder: number
  /** What the step gives (a trigram, or the 動爻's place) */
  gives: Trigram | number
}

export interface MeihuaCast {
  engine: typeof MEIHUA_ENGINE
  input: MeihuaInput
  schools: MeihuaSchoolSettings
  time: CastTime
  /** The numbers added up, in order, for showing: e.g. [年 5, 月 12, 日 17] then [時 9] */
  terms: { upper: { label: string; value: number }[]; lower: { label: string; value: number }[]; moving: { label: string; value: number }[] }
  upperStep: Division
  lowerStep: Division
  movingStep: Division
  ben: Hexagram
  /** 1 (初爻) … 6 (上爻) */
  moving: number
  hu: Hexagram
  /** The 互 was taken from the 變卦 (乾、坤 with qianKunHu 'fromBian') */
  huFromBian: boolean
  bian: Hexagram
  /** 體 is the trigram without the moving line, 用 the one with it */
  ti: Trigram
  yong: Trigram
  tiPlace: 'upper' | 'lower'
}

function divide(sum: number, by: 8 | 6): Division {
  const r = sum % by
  return { sum, by, remainder: r, gives: by === 8 ? trigramOfNumber(sum) : r === 0 ? 6 : r }
}

/** 互卦: lines 2–4 make the lower, 3–5 the upper */
export function huBits(bits: number): number {
  return ((bits >> 1) & 7) | (((bits >> 2) & 7) << 3)
}

export function hexBits(upper: Trigram, lower: Trigram): number {
  return (TRIGRAMS[upper].bits << 3) | TRIGRAMS[lower].bits
}

function validNumbers(numbers: number[] | undefined): numbers is number[] {
  return !!numbers && numbers.length >= 1 && numbers.length <= 3 && numbers.every((n) => Number.isInteger(n) && n >= 1 && n <= 1e9)
}

export function castMeihua(input: MeihuaInput, schools: MeihuaSchoolSettings): MeihuaCast {
  const time = castTime(input.at, schools)
  const hour = { label: '时', value: time.hourNumber }
  let upperTerms: { label: string; value: number }[]
  let lowerTerms: { label: string; value: number }[]
  let movingTerms: { label: string; value: number }[]
  if (input.method === 'time') {
    upperTerms = [
      { label: '年', value: time.yearNumber },
      { label: '月', value: time.monthNumber },
      { label: '日', value: time.dayNumber },
    ]
    lowerTerms = [...upperTerms, hour]
    movingTerms = lowerTerms
  } else {
    if (!validNumbers(input.numbers)) throw new Error('one to three whole numbers, each at least 1')
    const [a, b, c] = input.numbers
    upperTerms = [{ label: '一', value: a }]
    if (b === undefined) {
      lowerTerms = [hour]
      movingTerms = [{ label: '一', value: a }, hour]
    } else {
      lowerTerms = [{ label: '二', value: b }]
      movingTerms =
        c !== undefined
          ? [{ label: '三', value: c }]
          : [{ label: '一', value: a }, { label: '二', value: b }, ...(schools.numbersAddHour === 'add' ? [hour] : [])]
    }
  }
  const total = (terms: { value: number }[]) => terms.reduce((s, t) => s + t.value, 0)
  const upperStep = divide(total(upperTerms), 8)
  const lowerStep = divide(total(lowerTerms), 8)
  const movingStep = divide(total(movingTerms), 6)
  const upper = upperStep.gives as Trigram
  const lower = lowerStep.gives as Trigram
  const moving = movingStep.gives as number
  const benBits = hexBits(upper, lower)
  const bianBits = benBits ^ (1 << (moving - 1))
  const pure = benBits === 0 || benBits === 63
  const huFromBian = pure && schools.qianKunHu === 'fromBian'
  const tiPlace = moving <= 3 ? 'upper' : 'lower'
  return {
    engine: MEIHUA_ENGINE,
    input: { ...input, at: { ...input.at }, ...(input.numbers ? { numbers: [...input.numbers] } : {}) },
    schools: { ...schools },
    time,
    terms: { upper: upperTerms, lower: lowerTerms, moving: movingTerms },
    upperStep,
    lowerStep,
    movingStep,
    ben: hexagram(benBits),
    moving,
    hu: hexagram(huBits(huFromBian ? bianBits : benBits)),
    huFromBian,
    bian: hexagram(bianBits),
    ti: tiPlace === 'upper' ? upper : lower,
    yong: tiPlace === 'upper' ? lower : upper,
    tiPlace,
  }
}

/** Upper and lower trigram of a hexagram's bits */
export function trigramsOf(bits: number): { upper: Trigram; lower: Trigram } {
  return { upper: trigramOfBits(bits >> 3), lower: trigramOfBits(bits) }
}
