// The first message of AI 解读 for a 周易 cast (问事). Kept apart from prompts.ts, which every page's
// AI drawer loads: this one brings the text of the 周易, which only the 问事 page needs.

import type { Cast } from '../lib/oracle/yijing'
import type { CastMethod } from '../lib/oracle/yijingLog'
import { yijingCastText } from '../lib/oracle/yijingReport'

/** The cast, the words to read by 考变占, and what to write */
export function yijingPrompt(question: string, cast: Cast, method: CastMethod): string {
  return [
    '这是用《周易》筮占起的一卦（程序已按问卦人的方式起好，并按朱熹《易学启蒙·考变占》选出要读的经文）：',
    '',
    yijingCastText(question, cast, method),
    '',
    '请解读这一卦：开头先用一两句话回答所问的事（没写问题时，先说这一卦总的意思），不要先讲经文；然后用白话讲清楚按规则要读的那几句经文的字面意思和意象（第一条为主，其余为辅；三爻变时说明贞、悔两卦哪个为主），' +
      '再说它对这件事的提示：处境如何、宜做什么、不宜做什么。可以引用本卦、之卦的其他爻辞作补充，但要说明那是补充，不是主断。' +
      '不要另起卦，也不要改用别家的读卦规则；不推算具体的日期、时辰和方位（这种筮法本身不给）。' +
      '问题涉及别人（尤其是别人的行踪、住处）时，只谈问卦人自己可以怎么做，提醒尊重对方，不帮助打听或跟踪他人。',
  ].join('\n')
}
