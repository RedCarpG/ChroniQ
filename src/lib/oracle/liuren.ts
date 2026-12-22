// 大六壬 起課 (docs/rfc/RFC-daliuren.md §2): 月將 from the 中氣, the 天盤 turned so the 月將 sits
// on the hour, the 四課 from the day's stem and branch, the 三傳 by the 九宗門, the twelve 天將 from
// the 貴人, and the 遁干, 六親 and 旬空. Pure; the same moment and settings give the same 課.
//
// The rules are the common ones (grade B until checked against 《六壬大全》); where the books differ
// there is a setting (liurenSchools.ts). The cross-check of all 720 課 against other implementations is
// scripts/liuren-crosscheck (to be run once allowed; RFC-daliuren §7).

import { SolarDay, SolarTime } from 'tyme4ts'
import { hourBranchIndex, type CastClock } from './castTime'
import type { Element } from './trigrams'

export const LIUREN_ENGINE = 'liuren@1'

export const STEMS = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'] as const
export const BRANCHES = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'] as const
export type Stem = (typeof STEMS)[number]
export type Branch = (typeof BRANCHES)[number]

const STEM_EL: Element[] = ['木', '木', '火', '火', '土', '土', '金', '金', '水', '水']
const BRANCH_EL: Element[] = ['水', '土', '木', '木', '土', '火', '火', '土', '金', '金', '土', '水']
/** 日干寄宮: 甲寅 乙辰 丙戊巳 丁己未 庚申 辛戌 壬亥 癸丑 */
export const JI_GONG = [2, 4, 5, 7, 5, 7, 8, 10, 11, 1]
/** 月將 names by branch */
export const GENERAL_NAMES: Record<Branch, string> = {
  子: '神后', 丑: '大吉', 寅: '功曹', 卯: '太冲', 辰: '天罡', 巳: '太乙', 午: '胜光', 未: '小吉', 申: '传送', 酉: '从魁', 戌: '河魁', 亥: '登明',
}
export const TIANJIANG = ['贵人', '腾蛇', '朱雀', '六合', '勾陈', '青龙', '天空', '白虎', '太常', '玄武', '太阴', '天后'] as const
export type Tianjiang = (typeof TIANJIANG)[number]

const GEN: Record<Element, Element> = { 金: '水', 水: '木', 木: '火', 火: '土', 土: '金' }
const KE: Record<Element, Element> = { 金: '木', 木: '土', 土: '水', 水: '火', 火: '金' }
const ke = (a: Element, b: Element) => KE[a] === b
const m12 = (n: number) => ((n % 12) + 12) % 12

export interface LiurenSchoolSettings {
  /** 貴人訣: 甲戊庚牛羊 (庚 丑未) or 甲戊兼牛羊…庚辛逢馬虎 (庚 午寅) */
  nobleRhyme: 'jiaWuGeng' | 'gengXinHorseTiger'
  /** 晝夜: 卯至申為晝 or 由日出日落 (not yet: needs the place) */
  dayNight: 'maoToShen'
  /** 涉害: compare depth first, then 孟仲季; or 孟仲季 straight away */
  shehai: 'depth' | 'mengZhong'
  /** 23:00 is the next day (as 梅花) or still today */
  lateZi: 'nextDay' | 'sameDay'
}

export const DEFAULT_LIUREN_SCHOOLS: LiurenSchoolSettings = { nobleRhyme: 'jiaWuGeng', dayNight: 'maoToShen', shehai: 'depth', lateZi: 'nextDay' }

export interface Lesson {
  /** 上神 */
  upper: Branch
  /** 下: the stem for the first lesson, else a branch */
  lower: Stem | Branch
  general: Tianjiang
}

export type NineGate = '贼克' | '比用' | '涉害' | '遥克' | '昴星' | '别责' | '八专' | '伏吟' | '返吟'

export interface Step {
  branch: Branch
  /** 遁干, or null when the branch is 旬空 */
  stem: Stem | null
  kin: '父母' | '兄弟' | '子孙' | '妻财' | '官鬼'
  general: Tianjiang
  void: boolean
}

export interface LiurenChart {
  engine: typeof LIUREN_ENGINE
  schools: LiurenSchoolSettings
  day: { stem: Stem; branch: Branch }
  hour: Branch
  general: { branch: Branch; name: string; term: string }
  daytime: boolean
  /** heaven[i]: the 天盤 branch over 地盤 branch i */
  heaven: Branch[]
  /** generals[i]: the 天將 on 地盤 position i */
  generals: Tianjiang[]
  noble: { branch: Branch; forward: boolean }
  lessons: [Lesson, Lesson, Lesson, Lesson]
  gate: NineGate
  /** 課名: 元首, 重審, 知一, 涉害, 蒿矢, 彈射, 虎視, 冬蛇掩目, 別責, 八專, 自任, 自信, 井欄… */
  lessonName: string
  /** For 返吟 with 克: which of 賊克, 比用, 涉害 chose the first transmission */
  via?: NineGate
  transmissions: [Step, Step, Step]
  void: [Branch, Branch]
}

// ── the parts ──────────────────────────────────────────────────────────────────────────────────

/** 貴人 by day stem, 晝 and 夜 */
export function nobleOf(stem: number, daytime: boolean, rhyme: LiurenSchoolSettings['nobleRhyme']): number {
  // 甲戊庚牛羊，乙己鼠猴鄉，丙丁豬雞位，壬癸蛇兔藏，六辛逢馬虎: 晝 first, 夜 second. 六壬 books have 蛇兔
  // (壬癸 晝巳夜卯), the 子平 ones 兔蛇; kinliuren and mingpan both take 蛇兔
  const table: [number, number][] = [
    [1, 7], // 甲 丑未
    [0, 8], // 乙 子申
    [11, 9], // 丙 亥酉
    [11, 9], // 丁 亥酉
    [1, 7], // 戊 丑未
    [0, 8], // 己 子申
    rhyme === 'gengXinHorseTiger' ? [6, 2] : [1, 7], // 庚
    [6, 2], // 辛 午寅
    [5, 3], // 壬 巳卯
    [5, 3], // 癸 巳卯
  ]
  return table[stem][daytime ? 0 : 1]
}

/** 刑: 子卯, 寅巳申, 丑戌未; 辰午酉亥 自刑 */
export function punish(b: number): number {
  return [3, 10, 5, 0, 4, 8, 6, 1, 2, 9, 7, 11][b]
}

const kinOf = (dayStem: number, b: number): Step['kin'] => {
  const me = STEM_EL[dayStem]
  const it = BRANCH_EL[b]
  if (me === it) return '兄弟'
  if (GEN[it] === me) return '父母'
  if (GEN[me] === it) return '子孙'
  if (KE[me] === it) return '妻财'
  return '官鬼'
}

/** 月將 at a moment: the branch for the last 中氣 before it (雨水 亥 … 大寒 子) */
export function monthGeneral(at: SolarTime): { branch: number; term: string } {
  let term = at.getTerm()
  // tyme4ts numbers the 24 terms from 冬至 (0); even ones are 中氣
  if (term.getIndex() % 2 === 1) term = term.next(-1)
  // the term may start later this very day: step back if the moment is before it
  if (at.isBefore(term.getJulianDay().getSolarTime())) term = term.next(-2)
  const k = term.getIndex() / 2
  return { branch: m12(1 - k), term: term.getName() }
}

// ── 三傳 ───────────────────────────────────────────────────────────────────────────────────────

interface Raw {
  upper: number
  /** the 地盤 place it sits on */
  place: number
  /** element below: the stem's for the first lesson */
  lowerEl: Element
}

/** 涉害 depth: from where it sits, forward round the 地盤 to its own place, how many times it is
 *  克 there (by the branch and by the stems lodged there) — or, for an 上克下 candidate, how many it 克s */
function depth(c: Raw, byBelow: boolean): number {
  let n = 0
  const el = BRANCH_EL[c.upper]
  for (let p = c.place; p !== c.upper; p = (p + 1) % 12) {
    const here = [BRANCH_EL[p], ...STEMS.map((_, s) => s).filter((s) => JI_GONG[s] === p).map((s) => STEM_EL[s])]
    for (const e of here) if (byBelow ? ke(e, el) : ke(el, e)) n++
  }
  return n
}

const MENG = [2, 5, 8, 11]
const ZHONG = [0, 3, 6, 9]

export function threeTransmissions(
  dayStem: number,
  dayBranch: number,
  up: (b: number) => number,
  shehai: LiurenSchoolSettings['shehai'],
): { gate: NineGate; name: string; chain: [number, number, number]; via?: NineGate } {
  const g = JI_GONG[dayStem]
  const yangDay = dayStem % 2 === 0
  const raws: Raw[] = [
    { upper: up(g), place: g, lowerEl: STEM_EL[dayStem] },
    { upper: up(up(g)), place: up(g), lowerEl: BRANCH_EL[up(g)] },
    { upper: up(dayBranch), place: dayBranch, lowerEl: BRANCH_EL[dayBranch] },
    { upper: up(up(dayBranch)), place: up(dayBranch), lowerEl: BRANCH_EL[up(dayBranch)] },
  ]
  const chain = (first: number): [number, number, number] => [first, up(first), up(up(first))]
  const ganUp = raws[0].upper
  const zhiUp = raws[2].upper
  const fuyin = up(0) === 0
  const fanyin = up(0) === 6

  // 伏吟: 天地盤同位
  if (fuyin) {
    const hasKe = ke(raws[0].lowerEl, BRANCH_EL[ganUp]) || ke(BRANCH_EL[ganUp], raws[0].lowerEl)
    const first = hasKe || yangDay ? ganUp : zhiUp
    // 《六壬大全》卷一「伏吟法」: 迤邐刑之作中末; 若也自刑為發用，次傳顛倒日辰併 (陽日用辰，陰日用日);
    // 次傳更復自刑者，冲取末傳不論刑
    let mid = punish(first)
    if (mid === first) mid = yangDay ? zhiUp : ganUp
    let last = punish(mid)
    if (last === mid) last = m12(mid + 6)
    const name = hasKe ? '伏吟·有克' : yangDay ? '自任' : '自信'
    return { gate: '伏吟', name, chain: [first, mid, last] }
  }

  // 上下克
  const below = raws.filter((r) => ke(r.lowerEl, BRANCH_EL[r.upper]))
  const above = raws.filter((r) => ke(BRANCH_EL[r.upper], r.lowerEl))
  const ke1 = below.length ? below : above
  const distinct = (rs: Raw[]) => rs.filter((r, i) => rs.findIndex((x) => x.upper === r.upper) === i)

  if (fanyin) {
    if (!ke1.length) {
      // 返吟無克 (無依): 驛馬 first, then 支上神, 干上神
      const horse = [2, 11, 8, 5][dayBranch % 4]
      // 《六壬大全》卷一「返吟法」: 無尅别有井欄名…丑日登明未太乙，辰上作申日上作未
      return { gate: '返吟', name: '井栏', chain: [horse, zhiUp, ganUp] }
    }
  }

  if (ke1.length) {
    const cands = distinct(ke1)
    const kind = below.length ? '重审' : '元首'
    if (cands.length === 1) return { gate: fanyin ? '返吟' : '贼克', name: fanyin ? '返吟' : kind, chain: chain(cands[0].upper), ...(fanyin ? { via: '贼克' as const } : {}) }
    const same = cands.filter((r) => r.upper % 2 === dayStem % 2)
    if (same.length === 1) return { gate: fanyin ? '返吟' : '比用', name: fanyin ? '返吟' : '知一', chain: chain(same[0].upper), ...(fanyin ? { via: '比用' as const } : {}) }
    const pool = same.length ? same : cands
    let pick: Raw[] = pool
    if (shehai === 'depth') {
      const ds = pool.map((r) => depth(r, below.length > 0))
      const max = Math.max(...ds)
      pick = pool.filter((_, i) => ds[i] === max)
    }
    if (pick.length > 1) {
      const meng = pick.filter((r) => MENG.includes(r.place))
      const zhong = pick.filter((r) => ZHONG.includes(r.place))
      pick = meng.length ? meng : zhong.length ? zhong : pick
    }
    // still level (復等): 陽日 the 干上神's, 陰日 the 支上神's
    let first = pick[0].upper
    if (pick.length > 1) {
      const prefer = yangDay ? ganUp : zhiUp
      first = pick.some((r) => r.upper === prefer) ? prefer : pick[0].upper
    }
    return { gate: fanyin ? '返吟' : '涉害', name: fanyin ? '返吟' : '涉害', chain: chain(first), ...(fanyin ? { via: '涉害' as const } : {}) }
  }

  // 八專: 干支同位, no 克
  if (g === dayBranch) {
    const first = yangDay ? m12(ganUp + 2) : m12(raws[3].upper - 2)
    return { gate: '八专', name: '八专', chain: [first, ganUp, ganUp] }
  }

  // 遙克: the 上神 of lessons 2–4 with the day stem; 神克日 first, then 日克神
  const far = raws.slice(1)
  const shenKeRi = distinct(far.filter((r) => ke(BRANCH_EL[r.upper], STEM_EL[dayStem])))
  const riKeShen = distinct(far.filter((r) => ke(STEM_EL[dayStem], BRANCH_EL[r.upper])))
  const yao = shenKeRi.length ? shenKeRi : riKeShen
  if (yao.length) {
    const same = yao.filter((r) => r.upper % 2 === dayStem % 2)
    const first = (same.length ? same : yao)[0].upper
    return { gate: '遥克', name: shenKeRi.length ? '蒿矢' : '弹射', chain: chain(first) }
  }

  // four distinct lessons: 昴星; one missing: 別責
  // a lesson is the same as another when the same 上神 sits on the same place (the stem's lesson sits on its 寄宮)
  const keyOf = (r: Raw) => `${r.upper}/${r.place}`
  const complete = new Set(raws.map(keyOf)).size === 4
  if (complete) {
    if (yangDay) return { gate: '昴星', name: '虎视', chain: [up(9), zhiUp, ganUp] }
    const underYou = BRANCHES.findIndex((_, b) => up(b) === 9)
    return { gate: '昴星', name: '冬蛇掩目', chain: [underYou, ganUp, zhiUp] }
  }
  if (yangDay) {
    // 干合 (甲己 乙庚 丙辛 丁壬 戊癸): the 上神 of the partner stem's lodging
    const partner = (dayStem + 5) % 10
    return { gate: '别责', name: '别责', chain: [up(JI_GONG[partner]), ganUp, ganUp] }
  }
  // 陰日: the next of the day branch's 三合 (申子辰: 子 → 辰)
  return { gate: '别责', name: '别责', chain: [m12(dayBranch + 4), ganUp, ganUp] }
}

// ── the chart ──────────────────────────────────────────────────────────────────────────────────

/** A 課 from a day (stem and branch indices), the 月將 and the hour: the 720 課 are these with the
 *  difference 月將 − hour; the 天將 also need the hour itself */
export function liurenChart(dayStem: number, dayBranch: number, generalBranch: number, hour: number, schools: LiurenSchoolSettings, term = ''): LiurenChart {
  const shift = m12(generalBranch - hour)
  const heaven = BRANCHES.map((_, b) => m12(b + shift))
  const up = (b: number) => heaven[b]
  const daytime = hour >= 3 && hour <= 8
  const nobleBranch = nobleOf(dayStem, daytime, schools.nobleRhyme)
  const noblePlace = heaven.indexOf(nobleBranch)
  const forward = [11, 0, 1, 2, 3, 4].includes(noblePlace)
  const generals: Tianjiang[] = new Array(12)
  for (let k = 0; k < 12; k++) generals[m12(noblePlace + (forward ? k : -k))] = TIANJIANG[k]
  const genOf = (b: number) => generals[heaven.indexOf(b)]
  // 旬: the decade of the day's 干支
  const sixty = [...Array(60)].findIndex((_, n) => n % 10 === dayStem && n % 12 === dayBranch)
  const xunBranch = m12(sixty - (sixty % 10))
  const stemOf = (b: number): Stem | null => {
    const k = m12(b - xunBranch)
    return k < 10 ? STEMS[k] : null
  }
  const g = JI_GONG[dayStem]
  const lessons = [
    { upper: up(g), lower: STEMS[dayStem] as Stem | Branch },
    { upper: up(up(g)), lower: BRANCHES[up(g)] },
    { upper: up(dayBranch), lower: BRANCHES[dayBranch] },
    { upper: up(up(dayBranch)), lower: BRANCHES[up(dayBranch)] },
  ].map((l) => ({ upper: BRANCHES[l.upper], lower: l.lower, general: genOf(l.upper) })) as [Lesson, Lesson, Lesson, Lesson]
  const t = threeTransmissions(dayStem, dayBranch, up, schools.shehai)
  const step = (b: number): Step => ({ branch: BRANCHES[b], stem: stemOf(b), kin: kinOf(dayStem, b), general: genOf(b), void: stemOf(b) === null })
  return {
    engine: LIUREN_ENGINE,
    schools: { ...schools },
    day: { stem: STEMS[dayStem], branch: BRANCHES[dayBranch] },
    hour: BRANCHES[hour],
    general: { branch: BRANCHES[generalBranch], name: GENERAL_NAMES[BRANCHES[generalBranch]], term },
    daytime,
    heaven: heaven.map((b) => BRANCHES[b]),
    generals,
    noble: { branch: BRANCHES[nobleBranch], forward },
    lessons,
    gate: t.gate,
    lessonName: t.name,
    ...(t.via ? { via: t.via } : {}),
    transmissions: t.chain.map(step) as [Step, Step, Step],
    void: [BRANCHES[m12(xunBranch + 10)], BRANCHES[m12(xunBranch + 11)]],
  }
}

/** The 課 at a moment (wall clock) */
export function castLiuren(at: CastClock, schools: LiurenSchoolSettings): LiurenChart {
  const t = SolarTime.fromYmdHms(at.year, at.month, at.day, at.hour, at.minute, 0)
  let day = SolarDay.fromYmd(at.year, at.month, at.day).getLunarDay().getSixtyCycle()
  if (at.hour >= 23 && schools.lateZi === 'nextDay') day = day.next(1)
  const g = monthGeneral(t)
  return liurenChart(day.getHeavenStem().getIndex(), day.getEarthBranch().getIndex(), g.branch, hourBranchIndex(at.hour), schools, g.term)
}
