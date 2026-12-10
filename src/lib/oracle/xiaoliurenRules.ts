// 小六壬 findings (RFC-oracle-lab §13.2): the palace's luck, the gist of its verse, what it says of
// someone away, its element, direction and 神, and the one candidate it gives: a direction. Each with
// its rule number, kind and grade, in the same shape as 梅花's, so the page and the AI treat them alike.

import type { Finding, QuestionType } from './meihuaRules'
import { PALACE_INFO, type XiaoliurenCast } from './xiaoliuren'

export const XIAOLIUREN_RULES_VERSION = 'xiaoliuren-rules@1'

export const XIAOLIUREN_RULE_IDS = ['XL-JX-01', 'XL-SH-01', 'XL-XR-01', 'XL-WX-01', 'XL-FX-01', 'XL-JZ-01'] as const

export interface XiaoliurenReport {
  cast: XiaoliurenCast
  questionType: QuestionType
  rulesVersion: typeof XIAOLIUREN_RULES_VERSION
  findings: Finding[]
  candidates: { hours: never[]; directions: { dir: string; ruleIds: string[] }[]; places: never[] }
  conflicts: { a: string; b: string; note: string }[]
  notes: string[]
}

const COMMON = '通行的小六壬掌诀（「六壬时课」「马前课」），各本诀文出入较大，未核对刊本'

export function xiaoliurenReport(cast: XiaoliurenCast, questionType: QuestionType): XiaoliurenReport {
  const p = PALACE_INFO[cast.palace]
  const name = { palace: p.name }
  const findings: Finding[] = [
    {
      ruleId: 'XL-JX-01',
      topic: 'overall',
      says: p.luck === '吉' ? '落在吉宫' : '落在凶宫',
      evidence: { text: '落{palace}', params: name },
      kind: '流派',
      grade: 'B',
      source: '大安、速喜、小吉为吉，留连、赤口、空亡为凶（与 tyme4ts 的 MinorRen 一致）',
    },
    {
      ruleId: 'XL-SH-01',
      topic: 'overall',
      says: p.gist,
      evidence: { text: '落{palace}', params: name },
      kind: '流派',
      grade: 'C',
      source: COMMON,
    },
  ]
  if (questionType === 'traveler') {
    findings.push({
      ruleId: 'XL-XR-01',
      topic: 'move',
      says: p.traveler,
      evidence: { text: '落{palace}', params: name },
      kind: '流派',
      grade: 'C',
      source: COMMON,
    })
  }
  findings.push({
    ruleId: 'XL-WX-01',
    topic: 'overall',
    says: '所属五行、方位和所配之神',
    evidence: { text: '{palace}：{element}，{dir}，{deity}', params: { palace: p.name, element: p.element, dir: p.direction, deity: p.deity } },
    kind: '流派',
    grade: 'C',
    source: '五行与 tyme4ts 的 MinorRen 一致；方位、所配之神各本有出入（留连、小吉尤甚）',
  })
  const directions: XiaoliurenReport['candidates']['directions'] = []
  if (questionType !== 'general' && p.direction !== '中') {
    directions.push({ dir: p.direction, ruleIds: ['XL-FX-01'] })
    findings.push({
      ruleId: 'XL-FX-01',
      topic: 'where-dir',
      says: '落宫的方位，是可能的方向',
      evidence: { text: '{palace}在{dir}', params: { palace: p.name, dir: p.direction } },
      kind: '借用',
      grade: 'C',
      source: '以落宫五行方位定去向，是本应用的借用；诀里求财、失物的方位另有说法',
    })
  }
  findings.push({
    ruleId: 'XL-JZ-01',
    topic: 'note',
    says: '小六壬只看月、日、时，结果很粗：同一个时辰里问什么都落同一宫',
    evidence: { text: '月{m}、日{d}、时{h}', params: { m: cast.counts[0], d: cast.counts[1], h: cast.counts[2] } },
    kind: '流派',
    grade: 'A',
    source: '起法本身',
  })
  return {
    cast,
    questionType,
    rulesVersion: XIAOLIUREN_RULES_VERSION,
    findings,
    candidates: { hours: [], directions, places: [] },
    conflicts: [],
    notes: ['只看月日时，结果粗略'],
  }
}
