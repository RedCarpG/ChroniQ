// The moment a 卦 (or 課) is cast, as the counting methods need it: the year's branch, the lunar
// month and day, the hour's branch, and the 節氣 month for 旺衰. Shared by 梅花易數 and 小六壬.
//
// It never calls getEightChar(): tyme4ts keeps the 八字 provider in a static, which the 八字 page
// switches with its own 晚子時 setting (research note §5.1). The clock is the wall clock where the
// question was asked; turning another zone's time into it is the page's business.

import { SolarDay, SolarTime } from 'tyme4ts'
import type { MeihuaSchoolSettings } from './meihuaSchools'
import { BRANCHES, type Branch } from './trigrams'

export interface CastClock {
  year: number
  month: number
  day: number
  hour: number
  minute: number
}

export type CastTimeSchools = Pick<MeihuaSchoolSettings, 'yearBoundary' | 'lateZi' | 'leapMonth'>

export interface CastTime {
  clock: CastClock
  /** 子 1 … 亥 12 */
  yearNumber: number
  yearBranch: Branch
  /** The month's number as counted (a 閏月 per the leapMonth setting) */
  monthNumber: number
  /** The lunar month as it is, and whether it is a 閏月 */
  lunarMonth: number
  leap: boolean
  /** 初一 1 … 三十 30, of the day counted (the next day from 23:00 with lateZi 'nextDay') */
  dayNumber: number
  /** 子 1 … 亥 12 */
  hourNumber: number
  hourBranch: Branch
  /** Branch of the 節氣 month (月建), for 旺衰 */
  monthBranch: Branch
  /** e.g. 农历甲辰年三月十六, of the day counted */
  lunarLabel: string
}

export function hourBranchIndex(hour: number): number {
  return Math.floor((hour + 1) / 2) % 12
}

export function castTime(clock: CastClock, schools: CastTimeSchools): CastTime {
  const { year, month, day, hour, minute } = clock
  const at = SolarTime.fromYmdHms(year, month, day, hour, minute, 0)
  const hourIndex = hourBranchIndex(hour)
  let lunarDay = SolarDay.fromYmd(year, month, day).getLunarDay()
  if (hour >= 23 && schools.lateZi === 'nextDay') lunarDay = lunarDay.next(1)
  const lunarMonth = lunarDay.getLunarMonth()
  const leap = lunarMonth.isLeap()
  const m = lunarMonth.getMonth()
  const monthNumber = leap && schools.leapMonth === 'next' ? (m % 12) + 1 : m
  const cycleHour = at.getSixtyCycleHour()
  const yearIndex =
    schools.yearBoundary === 'lichun'
      ? cycleHour.getYear().getEarthBranch().getIndex()
      : lunarMonth.getLunarYear().getSixtyCycle().getEarthBranch().getIndex()
  return {
    clock: { ...clock },
    yearNumber: yearIndex + 1,
    yearBranch: BRANCHES[yearIndex],
    monthNumber,
    lunarMonth: m,
    leap,
    dayNumber: lunarDay.getDay(),
    hourNumber: hourIndex + 1,
    hourBranch: BRANCHES[hourIndex],
    monthBranch: cycleHour.getMonth().getEarthBranch().getName() as Branch,
    lunarLabel: lunarDay.toString(),
  }
}
