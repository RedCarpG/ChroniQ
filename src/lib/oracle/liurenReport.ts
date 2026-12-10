// 大六壬 report (RFC-daliuren §4, 乙档, R3): the 《畢法賦》 findings, plus what the chart says of
// 动静, 何时 and 何方 for a 行人 or 出行 question, as candidates the 占验记录 can count. In the same
// shape as 梅花's report, so the page, the AI and the log treat them alike.
//
// The timing and 动静 lines are the book's own (《六壬大全》四庫全書本 卷三「心印賦」一類的歌訣、卷五
// 伏吟返吟); the 何方 ones are borrowed (the book finds a 行人's direction by his 行年, which this page
// does not ask for — RFC-oracle-lab Q6), and marked so.

import type { CastClock } from './castTime'
import { BRANCHES, castLiuren, STEMS, type LiurenChart, type LiurenSchoolSettings } from './liuren'
import { liurenFindings, LIUREN_RULES_VERSION } from './liurenRules'
import type { Finding, Move, QuestionType } from './meihuaRules'
import { branchHours, type Branch } from './trigrams'

export interface LiurenInput {
  method: 'time'
  at: CastClock
}

export interface LiurenReport {
  chart: LiurenChart
  input: LiurenInput
  questionType: QuestionType
  rulesVersion: typeof LIUREN_RULES_VERSION
  findings: Finding[]
  candidates: {
    move?: Move
    hours: { branch: Branch; from: string; to: string; ruleIds: string[] }[]
    directions: { dir: string; ruleIds: string[] }[]
    places: never[]
  }
  conflicts: { a: string; b: string; note: string }[]
  notes: string[]
}

export const LIUREN_CANDIDATE_RULE_IDS = ['LR-CX-01', 'LR-CX-02', 'LR-XR-01', 'LR-XR-02', 'LR-YQ-01', 'LR-YQ-02', 'LR-YQ-03', 'LR-FX-01', 'LR-FX-02'] as const

const V3 = '《六壬大全》卷三'
const V5 = '《六壬大全》卷五「伏吟」「返吟」'

const m12 = (n: number) => ((n % 12) + 12) % 12
const bi = (x: string) => BRANCHES.indexOf(x as never)
const BRANCH_EL = ['水', '土', '木', '木', '土', '火', '火', '土', '金', '金', '土', '水']
/** 墓: 木未 火戌 金丑 水土辰 */
const TOMB: Record<string, number> = { 木: 7, 火: 10, 金: 1, 水: 4, 土: 4 }
/** 絕: 木申 火亥 金寅 水土巳 */
const CUT: Record<string, number> = { 木: 8, 火: 11, 金: 2, 水: 5, 土: 5 }
/** 驛馬 of a branch: 申子辰寅, 寅午戌申, 巳酉丑亥, 亥卯未巳 */
const HORSE = (x: number) => [2, 11, 8, 5][x % 4]
/** Each branch's own quarter, in eight */
const DIR = ['北', '东北', '东北', '东', '东南', '东南', '南', '西南', '西南', '西', '西北', '西北']
const DIRS8 = ['北', '东北', '东', '东南', '南', '西南', '西', '西北']
const opposite = (a: string, b: string) => Math.abs(DIRS8.indexOf(a) - DIRS8.indexOf(b)) === 4

export function liurenReport(input: LiurenInput, schools: LiurenSchoolSettings, questionType: QuestionType): LiurenReport {
  const chart = castLiuren(input.at, schools)
  const findings = liurenFindings(chart)
  const hours: LiurenReport['candidates']['hours'] = []
  const directions: LiurenReport['candidates']['directions'] = []
  let move: Move | undefined
  const conflicts: LiurenReport['conflicts'] = []
  const addHour = (x: number, id: string) => {
    const b = BRANCHES[x] as Branch
    const h = hours.find((y) => y.branch === b)
    if (h) h.ruleIds.push(id)
    else hours.push({ branch: b, ...branchHours(b), ruleIds: [id] })
  }
  const addDir = (dir: string, id: string) => {
    const d = directions.find((y) => y.dir === dir)
    if (d) d.ruleIds.push(id)
    else directions.push({ dir, ruleIds: [id] })
  }
  const push = (f: Omit<Finding, 'grade' | 'kind'> & Partial<Pick<Finding, 'grade' | 'kind'>>) => findings.push({ kind: '原文', grade: 'B', ...f })

  if (questionType !== 'general') {
    const chain = chart.transmissions.map((s) => bi(s.branch))
    const first = chain[0]
    const last = chain[2]
    const firstEl = BRANCH_EL[first]
    const yang = STEMS.indexOf(chart.day.stem) % 2 === 0
    const horse = HORSE(bi(chart.day.branch))
    const dingOrHorse = chart.transmissions.some((s) => s.stem === '丁') || chain.includes(horse)

    // 动静: 伏吟 keeps still (unless 丁 or 馬 is in the 傳), 返吟 moves
    if (chart.gate === '伏吟') {
      if (dingOrHorse) {
        move = 'likely'
        push({ ruleId: 'LR-CX-01', topic: 'move', says: '伏吟本主静，三传见丁或驿马，可言动', quote: '若有丁馬俱可言動', source: V5, evidence: { text: '伏吟，三传{c}见丁或驿马{h}', params: { c: chart.transmissions.map((s) => s.branch).join(''), h: BRANCHES[horse] } } })
      } else {
        move = 'unlikely'
        push({ ruleId: 'LR-CX-01', topic: 'move', says: '伏吟主静：欲行中止，静则宜、动则滞', quote: '静則宜動則滯', source: V5, evidence: { text: '十二神各居本位（伏吟），三传不见丁、驿马', params: {} } })
      }
    } else if (chart.gate === '返吟') {
      move = 'likely'
      push({ ruleId: 'LR-CX-02', topic: 'move', says: '返吟主动，往复不定', quote: '反吟常占主身動', source: V3, evidence: { text: '天盘各加冲位（返吟）', params: {} } })
    }

    // 行人: 伏吟 剛日 at once, 柔日 not soon; 进茹 not back yet, 退茹 back together
    if (questionType === 'traveler') {
      if (chart.gate === '伏吟')
        push({
          ruleId: 'LR-XR-01',
          topic: 'move',
          says: yang ? '伏吟刚日，行人立至（本是暂出未远）' : '伏吟柔日，行人归期难定',
          quote: '行人則自任立至自信難期',
          source: V5,
          evidence: { text: yang ? '{d}日是刚日' : '{d}日是柔日', params: { d: `${chart.day.stem}${chart.day.branch}` } },
        })
      const forward = chain[1] === m12(first + 1) && last === m12(chain[1] + 1)
      const back = chain[1] === m12(first - 1) && last === m12(chain[1] - 1)
      if (forward || back)
        push({
          ruleId: 'LR-XR-02',
          topic: 'move',
          says: forward ? '三传顺进，行人未还' : '三传退逆，行人将归',
          quote: forward ? '三傳順行人未還' : '三傳退逆見團圓',
          source: V3,
          evidence: { text: forward ? '三传{c}一位一位顺进' : '三传{c}一位一位退逆', params: { c: chart.transmissions.map((s) => s.branch).join('') } },
        })
    }

    // 何时: the 用神's 墓 and 絕 (the book's days; here as hours to check against)
    addHour(TOMB[firstEl], 'LR-YQ-01')
    addHour(CUT[firstEl], 'LR-YQ-01')
    push({
      ruleId: 'LR-YQ-01',
      topic: 'when',
      says: '以用神（初传）五行的墓、绝之支为期',
      quote: '百事皆詳尅應時五行墓絶俱預知假令用神見從魁便于寅丑日為期',
      source: `${V3}「尅應」`,
      evidence: { text: '初传{x}属{el}，{el}墓在{tomb}、绝在{cut}', params: { x: BRANCHES[first], el: firstEl, tomb: BRANCHES[TOMB[firstEl]], cut: BRANCHES[CUT[firstEl]] } },
    })
    if (chart.transmissions[0].void) {
      const stem = STEMS.indexOf(chart.day.stem)
      const days = 10 - stem
      push({
        ruleId: 'LR-YQ-02',
        topic: 'when',
        says: '初传旬空：本旬难成，要过了这一旬',
        quote: '空亡用起喜無成…要遂當在别旬中',
        source: `${V3}「空亡」`,
        evidence: { text: '初传{x}旬空；{n} 天后{gz}日入下一旬', params: { x: BRANCHES[first], n: days, gz: `甲${BRANCHES[m12(bi(chart.day.branch) + days)]}` } },
      })
    }
    addHour(last, 'LR-YQ-03')
    push({ ruleId: 'LR-YQ-03', topic: 'when', says: '末传是事的归结，取末传之支的时辰', kind: '借用', grade: 'C', source: '借用：书中以末传为事之终（「用始為終」），没有说取它定时辰', evidence: { text: '末传{x}', params: { x: BRANCHES[last] } } })

    // 何方: borrowed
    const lastDir = DIR[last]
    addDir(lastDir, 'LR-FX-01')
    push({ ruleId: 'LR-FX-01', topic: 'where-dir', says: '末传之支的方位', kind: '借用', grade: 'C', source: '借用：书中行人方位看行年所临（卷三），本页不问行年，改看末传', evidence: { text: '末传{x}在{dir}', params: { x: BRANCHES[last], dir: lastDir } } })
    const horsePlace = chart.heaven.indexOf(BRANCHES[horse])
    const horseDir = DIR[horsePlace]
    addDir(horseDir, 'LR-FX-02')
    push({
      ruleId: 'LR-FX-02',
      topic: 'where-dir',
      says: '驿马所临之方',
      kind: '借用',
      grade: 'C',
      source: '借用：驿马主出行远动（卷三「天馬」），书中没有说取它所临定方向',
      evidence: { text: '日支{z}的驿马{h}临地盘{p}，在{dir}', params: { z: chart.day.branch, h: BRANCHES[horse], p: BRANCHES[horsePlace], dir: horseDir } },
    })
    if (opposite(lastDir, horseDir)) conflicts.push({ a: 'LR-FX-01', b: 'LR-FX-02', note: '末传方位和驿马所临方位正相对' })
  }

  return {
    chart,
    input,
    questionType,
    rulesVersion: LIUREN_RULES_VERSION,
    findings,
    candidates: { ...(move ? { move } : {}), hours, directions, places: [] },
    conflicts,
    notes: questionType === 'general' ? [] : ['书中的应期多指日，这里按时辰列候选，便于占验核对'],
  }
}
