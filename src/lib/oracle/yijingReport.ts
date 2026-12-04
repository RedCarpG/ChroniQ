// A cast written out as plain text: for AI 解读 and 复制提示词, the way lib/chartText writes a chart.

import type { CastMethod } from './yijingLog'
import { KAOBIANZHAN_SOURCE, lineLabel, passageText, reading, yijingText, type Cast } from './yijing'

export const METHOD_NAME: Record<CastMethod, string> = {
  coins: '金钱卦（页面随机抛三枚硬币，六次）',
  coinsByHand: '金钱卦（问卦人自己抛硬币，逐爻录入）',
  yarrow: '大衍筮法（页面模拟揲蓍，每爻三变）',
  entered: '问卦人直接输入的六个数',
}

const VALUE_NAME: Record<number, string> = { 6: '老阴（变）', 7: '少阳', 8: '少阴', 9: '老阳（变）' }

export function yijingCastText(question: string, cast: Cast, method: CastMethod): string {
  const r = reading(cast)
  const out: string[] = []
  out.push(`问题：${question.trim() || '（未写）'}`)
  out.push(`起卦方式：${METHOD_NAME[method]}`)
  out.push('')
  out.push('六爻（自下而上）：')
  cast.values.forEach((v, i) => {
    out.push(`  ${lineLabel(i + 1, v === 7 || v === 9)}：${v}，${VALUE_NAME[v]}`)
  })
  out.push('')
  out.push(`本卦：第${cast.ben.number}卦 ${cast.ben.fullName}（${cast.ben.lower}下${cast.ben.upper}上）`)
  if (cast.changing.length > 0) {
    out.push(`变爻：${cast.changing.map((p) => lineLabel(p, ((cast.ben.bits >> (p - 1)) & 1) === 1)).join('、')}`)
    out.push(`之卦：第${cast.zhi.number}卦 ${cast.zhi.fullName}（${cast.zhi.lower}下${cast.zhi.upper}上）`)
  } else {
    out.push('变爻：无')
  }
  out.push('')
  out.push(`读卦规则（${r.ruleId}，可信度 ${r.grade}）：${r.says}`)
  out.push(`  原文：${r.quote}`)
  out.push(`  出处：${KAOBIANZHAN_SOURCE}`)
  out.push('')
  out.push('按规则要读的经文（第一条为主）：')
  r.passages.forEach((p, i) => {
    const hex = p.hex === 'ben' ? cast.ben : cast.zhi
    const { label, text } = passageText(cast, p)
    out.push(`  ${i + 1}. ${p.hex === 'ben' ? '本卦' : '之卦'}${hex.name}·${label}：${text}`)
  })
  out.push('')
  for (const [role, hex] of cast.changing.length > 0 ? ([['本卦', cast.ben], ['之卦', cast.zhi]] as const) : ([['本卦', cast.ben]] as const)) {
    const t = yijingText(hex.number)
    out.push(`${role}${hex.name}全文：`)
    out.push(`  卦辞：${t.judgment}`)
    t.lines.forEach((line, i) => out.push(`  ${lineLabel(i + 1, ((hex.bits >> i) & 1) === 1)}：${line}`))
    if (t.extra) out.push(`  ${t.extra.label}：${t.extra.text}`)
  }
  return out.join('\n')
}
