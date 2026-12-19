// A 梅花 report as plain text: for the AI's first message and for 复制提示词. Simplified Chinese,
// with the rule numbers so the answer can cite them; unknownRuleIds() finds numbers an answer made up.

import { MEIHUA_RULE_IDS, type OracleReport } from './meihuaRules'
import { MEIHUA_SCHOOLS } from './meihuaSchools'
import { TRIGRAMS } from './trigrams'

const TYPE: Record<OracleReport['questionType'], string> = { traveler: '行人去向', travel: '出行', general: '通用（只看体用吉凶）' }
const MOVE: Record<string, string> = { likely: '主动', unlikely: '不动', mixed: '动静未定' }

const fill = (text: string, params: Record<string, string | number>) => text.replace(/\{(\w+)\}/g, (_, k) => String(params[k] ?? ''))

export function meihuaReportText(question: string, report: OracleReport): string {
  const { cast } = report
  const out: string[] = []
  out.push(`问题：${question.trim() || '（未写）'}`)
  out.push(`问题类型：${TYPE[report.questionType]}`)
  out.push(
    cast.input.method === 'time'
      ? `起卦：按此刻起卦，${cast.time.lunarLabel} ${cast.time.hourBranch}时（${cast.input.at.year}-${cast.input.at.month}-${cast.input.at.day} ${String(cast.input.at.hour).padStart(2, '0')}:${String(cast.input.at.minute).padStart(2, '0')}）`
      : `起卦：报数 ${cast.input.numbers!.join('、')}（${cast.time.hourBranch}时）`,
  )
  const line = (label: string, terms: { label: string; value: number }[], s: { sum: number; by: number; remainder: number; gives: string | number }) =>
    `  ${label}：${terms.map((x) => `${x.label}${x.value}`).join('+')}=${s.sum}，除${s.by}余${s.remainder} → ${typeof s.gives === 'number' ? `第${s.gives}爻` : s.gives}`
  out.push('算式：')
  out.push(line('上卦', cast.terms.upper, cast.upperStep))
  out.push(line('下卦', cast.terms.lower, cast.lowerStep))
  out.push(line('动爻', cast.terms.moving, cast.movingStep))
  out.push('')
  out.push(`本卦：${cast.ben.fullName}（${cast.ben.upper}上${cast.ben.lower}下），第${cast.moving}爻动`)
  out.push(`互卦：${cast.hu.fullName}${cast.huFromBian ? '（乾坤无互，取自变卦）' : ''}`)
  out.push(`变卦：${cast.bian.fullName}`)
  out.push(`体：${cast.ti}（${TRIGRAMS[cast.ti].element}），用：${cast.yong}（${TRIGRAMS[cast.yong].element}）；旺衰按${cast.time.monthBranch}月（节气月）`)
  out.push('')
  out.push('规则断语（编号、类型、可信度）：')
  for (const f of report.findings) {
    out.push(`  [${f.ruleId}] ${f.says}${f.extra?.length ? `：${f.extra.join('，')}` : ''}（${f.kind}，${f.grade}）`)
    out.push(`    依据：${fill(f.evidence.text, f.evidence.params)}`)
    if (f.quote) out.push(`    原文：${f.quote}`)
    out.push(`    出处：${f.source}`)
  }
  const c = report.candidates
  if (report.questionType !== 'general') {
    out.push('')
    out.push('候选：')
    if (c.move) out.push(`  动静：${MOVE[c.move]}`)
    if (c.hours.length) out.push(`  何时：${c.hours.map((h) => `${h.branch}时 ${h.from}–${h.to}（${h.ruleIds.join('、')}）`).join('；')}`)
    if (c.directions.length) out.push(`  何方：${c.directions.map((d) => `${d.dir}（${d.ruleIds.join('、')}）`).join('；')}`)
    if (c.places.length) out.push(`  何处：${c.places.map((p) => p.category).join('、')}（${c.places[0].ruleIds.join('、')}）`)
  }
  if (report.conflicts.length) {
    out.push('')
    out.push('矛盾（并列，不取舍）：')
    for (const x of report.conflicts) out.push(`  ${x.a} × ${x.b}：${x.note}`)
  }
  out.push('')
  out.push(
    `流派设置：${(Object.keys(MEIHUA_SCHOOLS) as (keyof typeof MEIHUA_SCHOOLS)[])
      .map((k) => `${MEIHUA_SCHOOLS[k].title}=${MEIHUA_SCHOOLS[k].options.find((o) => o.value === cast.schools[k])!.label}`)
      .join('；')}`,
  )
  out.push(`说明：${report.notes.join('；')}；规则版本 ${report.rulesVersion}`)
  return out.join('\n')
}

/** MH- numbers in an answer that the report does not have (or that no rule has) */
export function unknownRuleIds(answer: string, report: OracleReport): string[] {
  const given = new Set(report.findings.map((f) => f.ruleId))
  const known = new Set<string>(MEIHUA_RULE_IDS)
  const found = answer.match(/MH-[A-Z]{2}-\d{2}/g) ?? []
  return [...new Set(found)].filter((id) => !given.has(id) || !known.has(id))
}
