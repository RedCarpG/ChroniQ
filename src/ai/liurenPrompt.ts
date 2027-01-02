// The first message of AI 解读 for a 大六壬 課 (问事), apart from prompts.ts like the others: the chart,
// the 《畢法賦》 findings, and (R3) what the rules give for 动静, 何时, 何方, with the conflicts
// (RFC-daliuren §4).

import { BRANCHES } from '../lib/oracle/liuren'
import type { LiurenReport } from '../lib/oracle/liurenReport'

const MOVE: Record<string, string> = { likely: '主动', unlikely: '不动', mixed: '动静未定' }
const TYPES: Record<string, string> = { traveler: '行人去向', travel: '出行', general: '通用' }

export function liurenText(question: string, r: LiurenReport, at: string): string {
  const c = r.chart
  const out = [
    `问题：${question.trim() || '（未写）'}`,
    `起课：${at}，${c.day.stem}${c.day.branch}日 ${c.hour}时，${c.general.term ? `${c.general.term}后` : ''}${c.general.branch}将（${c.general.name}）加${c.hour}时；${c.daytime ? '昼' : '夜'}贵人在${c.noble.branch}，${c.noble.forward ? '顺' : '逆'}行`,
    `天地盘（地盘→天盘）：${BRANCHES.map((b, i) => `${b}上${c.heaven[i]}`).join('，')}`,
    `四课（上神/下，天将）：${c.lessons.map((l, i) => `${['一', '二', '三', '四'][i]}课 ${l.upper}/${l.lower} ${l.general}`).join('；')}`,
    `三传（${c.gate}，${c.lessonName}）：${c.transmissions.map((t, i) => `${['初', '中', '末'][i]}传 ${t.branch}（遁${t.stem ?? '空'}，${t.kin}，${t.general}${t.void ? '，旬空' : ''}）`).join('；')}`,
    `旬空：${c.void.join('、')}`,
    '取传规则据《六壬大全》卷一「入手法」，课例已核对；规则版本 liuren@1。',
  ]
  out.splice(1, 0, `问题类型：${TYPES[r.questionType]}`)
  const fs = r.findings.filter((f) => f.ruleId.startsWith('LR-BF-'))
  out.push('', fs.length ? '《毕法赋》可由盘面判定的条目（编号、可信度）：' : '《毕法赋》可由盘面判定的条目：无')
  for (const f of fs) out.push(`  [${f.ruleId}] ${f.says}（${f.grade}）原句：${f.quote}；出处：${f.source}${f.bang ? `；流派分歧：${f.bang}` : ''}`)
  const rest = r.findings.filter((f) => !f.ruleId.startsWith('LR-BF-'))
  if (rest.length) {
    out.push('', '动静、何时、何方的规则断语（编号、类别、可信度）：')
    for (const f of rest) out.push(`  [${f.ruleId}] ${f.says}（${f.kind}，${f.grade}）${f.quote ? `原句：${f.quote}；` : ''}出处：${f.source}`)
    const k = r.candidates
    out.push(
      `候选：${[k.move && `动静 ${MOVE[k.move]}`, k.hours.length && `时辰 ${k.hours.map((h) => `${h.branch}（${h.ruleIds.join('、')}）`).join('、')}`, k.directions.length && `方位 ${k.directions.map((d) => `${d.dir}（${d.ruleIds.join('、')}）`).join('、')}`].filter(Boolean).join('；')}`,
    )
    for (const x of r.conflicts) out.push(`矛盾：${x.note}（${x.a} × ${x.b}）`)
    for (const n of r.notes) out.push(`说明：${n}`)
  }
  return out.join('\n')
}

export function liurenPrompt(question: string, r: LiurenReport, at: string): string {
  return [
    '这是用大六壬起的一课。程序已按《六壬大全》的取法起好天地盘、四课、三传和十二天将：',
    '',
    liurenText(question, r, at),
    '',
    '请用白话解读：开头先用一两句话回答所问的事（没写问题时，先说这一课总的意思），再说课名和三传的走向（初传为事之起，中传为事之中，末传为事之终），然后结合天将、六亲、旬空说对所问之事的提示。' +
      '不要另起课，不要改三传，不补新的应期或方位；引用上面的条目时写编号（如 LR-BF-07、LR-YQ-01），不要编造编号；标「借用」的不要说成古法定论；矛盾照实说，不替用户取舍；程序没列出的古法，引用时要说明是你的解释、不是程序的规则。不给概率。' +
      '问题涉及别人（尤其是别人的行踪）时，先提醒尊重对方隐私，不帮助打听、等候或跟踪他人。结尾提醒这只是传统术数的参考。',
  ].join('\n')
}
