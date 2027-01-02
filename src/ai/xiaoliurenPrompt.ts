// The first message of AI 解读 for a 小六壬 count (问事), apart from prompts.ts like the others.

import type { XiaoliurenReport } from '../lib/oracle/xiaoliurenRules'
import { PALACES } from '../lib/oracle/xiaoliuren'

const fill = (text: string, params: Record<string, string | number>) => text.replace(/\{(\w+)\}/g, (_, k) => String(params[k] ?? ''))

export function xiaoliurenText(question: string, r: XiaoliurenReport): string {
  const c = r.cast
  const out = [
    `问题：${question.trim() || '（未写）'}`,
    c.input.method === 'time'
      ? `起课：按此刻，${c.time.lunarLabel} ${c.time.hourBranch}时`
      : `起课：报数 ${c.input.numbers!.join('、')}`,
    `数法：从大安起数月 ${c.counts[0]} 落${PALACES[c.landings[0]]}，再数日 ${c.counts[1]} 落${PALACES[c.landings[1]]}，再数时 ${c.counts[2]} 落${PALACES[c.landings[2]]}`,
    `落宫：${c.palace}`,
    '',
    '规则断语（编号、类型、可信度）：',
  ]
  for (const f of r.findings) {
    out.push(`  [${f.ruleId}] ${f.says}（${f.kind}，${f.grade}）`)
    out.push(`    依据：${fill(f.evidence.text, f.evidence.params)}；出处：${f.source}`)
  }
  if (r.candidates.directions.length) out.push('', `候选方向：${r.candidates.directions.map((d) => d.dir).join('、')}（XL-FX-01）`)
  out.push('', `说明：${r.notes.join('；')}；规则版本 ${r.rulesVersion}`)
  return out.join('\n')
}

export function xiaoliurenPrompt(question: string, r: XiaoliurenReport): string {
  return [
    '这是用小六壬（掌上六宫：大安、留连、速喜、赤口、小吉、空亡）数出的一课。程序已按通行的起法数好，并给出了断语：',
    '',
    xiaoliurenText(question, r),
    '',
    '请用白话解读：开头先用一两句话回答所问的事（没写问题时，先说这一课总的意思），再说这一宫的大意、对所问之事的提示。只解释上面给出的断语，引用时写编号（如 XL-SH-01）；不要另起课，不要补出新的时辰、方位，也不要编造编号。' +
      '要说明小六壬只看月日时、结果很粗，诀文各本不同，这里的断语可信度不高。' +
      '问题涉及别人（尤其是别人的行踪）时，先提醒尊重对方隐私，不帮助打听、等候或跟踪他人。结尾提醒这只是传统术数的参考。',
  ].join('\n')
}
