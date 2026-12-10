// The first message of AI 解读 for a 大六壬 課 (问事), apart from prompts.ts like the others. R2 gives the
// chart only; the rule findings (《畢法賦》 and the rest) come in R3 (RFC-daliuren §4).

import type { LiurenChart } from '../lib/oracle/liuren'
import { BRANCHES } from '../lib/oracle/liuren'
import { liurenFindings } from '../lib/oracle/liurenRules'

export function liurenText(question: string, c: LiurenChart, at: string): string {
  const out = [
    `问题：${question.trim() || '（未写）'}`,
    `起课：${at}，${c.day.stem}${c.day.branch}日 ${c.hour}时，${c.general.term ? `${c.general.term}后` : ''}${c.general.branch}将（${c.general.name}）加${c.hour}时；${c.daytime ? '昼' : '夜'}贵人在${c.noble.branch}，${c.noble.forward ? '顺' : '逆'}行`,
    `天地盘（地盘→天盘）：${BRANCHES.map((b, i) => `${b}上${c.heaven[i]}`).join('，')}`,
    `四课（上神/下，天将）：${c.lessons.map((l, i) => `${['一', '二', '三', '四'][i]}课 ${l.upper}/${l.lower} ${l.general}`).join('；')}`,
    `三传（${c.gate}，${c.lessonName}）：${c.transmissions.map((t, i) => `${['初', '中', '末'][i]}传 ${t.branch}（遁${t.stem ?? '空'}，${t.kin}，${t.general}${t.void ? '，旬空' : ''}）`).join('；')}`,
    `旬空：${c.void.join('、')}`,
    '取传规则据《六壬大全》卷一「入手法」，课例已核对；规则版本 liuren@1。',
  ]
  const fs = liurenFindings(c)
  out.push('', fs.length ? '《毕法赋》可由盘面判定的条目（编号、可信度）：' : '《毕法赋》可由盘面判定的条目：无')
  for (const f of fs) out.push(`  [${f.ruleId}] ${f.says}（${f.grade}）原句：${f.quote}；出处：${f.source}`)
  return out.join('\n')
}

export function liurenPrompt(question: string, c: LiurenChart, at: string): string {
  return [
    '这是用大六壬起的一课。程序已按《六壬大全》的取法起好天地盘、四课、三传和十二天将：',
    '',
    liurenText(question, c, at),
    '',
    '请用白话解读：先说课名和三传的走向（初传为事之起，中传为事之中，末传为事之终），再结合天将、六亲、旬空说对所问之事的提示。' +
      '不要另起课，不要改三传；引用上面的毕法条目时写编号（如 LR-BF-07），不要编造编号；程序没列出的古法，引用时要说明是你的解释、不是程序的规则。不给概率。' +
      '问题涉及别人（尤其是别人的行踪）时，先提醒尊重对方隐私，不帮助打听、等候或跟踪他人。结尾提醒这只是传统术数的参考。',
  ].join('\n')
}
