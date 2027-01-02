// The first message of AI 解读 for a 梅花易数 cast (问事). Kept apart from prompts.ts like
// yijingPrompt.ts: only the 问事 page loads it. RFC-oracle-lab §4.5.

import type { OracleReport } from '../lib/oracle/meihuaRules'
import { meihuaReportText } from '../lib/oracle/meihuaText'

export function meihuaPrompt(question: string, report: OracleReport): string {
  return [
    '这是用梅花易数起的一卦。程序已按《梅花易数》的规则起好卦，并按规则表给出了断语（每条有编号、类型和可信度）：',
    '',
    meihuaReportText(question, report),
    '',
    '请用白话解读：开头先用一两句话回答所问的事（没写问题时，先说这一卦总的意思），再说体用和旺衰给出的总体判断，再按问题类型讲动静、何时、何方、何处的候选。' +
      '只解释上面给出的断语，引用时写出编号（如 MH-TY-02）；不要另起卦，不要改体用，不要补出新的时辰、方位或场所，也不要编造规则编号。' +
      '「借用」「现代扩展」的断语要照实说明不是古法定论；有矛盾就把两边都说出来，不替问卦人取舍。不给概率。' +
      '问题涉及别人（尤其是别人的行踪、去处）时，先提醒尊重对方隐私，只谈问卦人自己可以怎么做，不帮助打听、等候或跟踪他人。' +
      '结尾提醒：这只是传统术数的参考，不代表真实行踪。',
  ].join('\n')
}
