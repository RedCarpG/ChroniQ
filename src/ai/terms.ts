// What a 干支 or a term in an AI answer means, in a line or two, worked out by the program (no
// tokens): tapped in the answer, it opens under the word. Every line is a t() key, so the English
// dictionary and the 繁體 page conversion take it like any other text; the word itself stays as written.
import { HeavenStem } from 'tyme4ts'
import { hiddenOf } from '../lib/baziBasis'

const STEMS = '甲乙丙丁戊己庚辛壬癸'
const BRANCHES = '子丑寅卯辰巳午未申酉戌亥'

export interface TermLine {
  /** A t() key */
  text: string
  vars?: Record<string, string>
  /** A word set before the line, as written (a 十神) */
  label?: string
}

export interface TermInfo {
  lines: TermLine[]
  /** A 干支's 天干 element (木 火 土 金 水), for the underline's colour */
  element?: string
}

/** What each 十神 stands for */
export const TEN_GODS: Record<string, string> = {
  正官: '规矩、名分、上司：讲章法的压力，用得好是稳步上升。',
  七杀: '竞争、挑战、强势的压力；用得好是魄力，用不好是被逼得紧。',
  正印: '贵人、学习、证书、被照顾：给你撑腰的力量。',
  偏印: '偏门学问、灵感，也有想太多、孤独的一面。',
  正财: '稳定收入、踏实经营得来的钱和资源。',
  偏财: '机会之财、人脉、意外收获。',
  食神: '才艺、口福、从容的输出：做自己擅长的事。',
  伤官: '锋芒、创意、不服管：有想法，也容易和规矩顶。',
  比肩: '同伴、自我、独立：和你一样的人。',
  劫财: '竞争者、合伙分利、冲动花钱。',
}

/** The other words of a reading */
export const CONCEPTS: Record<string, string> = {
  大运: '十年一步的运程，是这十年的大环境。',
  流年: '某一年的干支，叠在大运上看这一年。',
  流月: '一年里按节气分的十二个月，各有干支。',
  流日: '某一天的日柱干支。',
  日主: '日柱的天干，代表你自己；别的字都按和它的关系来看。',
  喜用: '对这张盘有帮助的五行，碰到时人会舒展。',
  相冲: '两个地支对撞，主变动、拉扯，不一定是坏事。',
  六合: '两个地支相合，主牵绊、合作。',
  相害: '两个地支互相妨碍，主小摩擦、暗里不顺。',
  相破: '两个地支相破，主计划被打断、要返工。',
  本命年: '流年地支和出生年支相同，传统说这一年变动多。',
  大限: '紫微里十年一步的运限。',
  化禄: '四化之一：顺、有收获。',
  化权: '四化之一：掌控、主动、有压力的推进。',
  化科: '四化之一：名声、贵人、体面。',
  化忌: '四化之一：卡住、执着、要多花力气的地方。',
}

const elementOf = (stem: string) => HeavenStem.fromName(stem).getElement().getName()
const yang = (stem: string) => STEMS.indexOf(stem) % 2 === 0

/** A real 干支 (one of the sixty): the 天干 and 地支 of the same 阴阳 */
const isGanzhi = (w: string) => w.length === 2 && STEMS.includes(w[0]) && BRANCHES.includes(w[1]) && STEMS.indexOf(w[0]) % 2 === BRANCHES.indexOf(w[1]) % 2

/** The words an answer is scanned for: 干支, 十神 and the terms above (longest first, so 本命年 before 本命) */
export const TERM_RE = new RegExp(
  `[${STEMS}][${BRANCHES}]|${[...Object.keys(TEN_GODS), ...Object.keys(CONCEPTS)].sort((a, b) => b.length - a.length).join('|')}`,
  'g',
)

/** What a word in an answer means; undefined for a word that is not one (甲丑 is no 干支) */
export function termInfo(word: string, dayMaster?: string): TermInfo | undefined {
  if (isGanzhi(word)) {
    const [s, b] = word
    const main = hiddenOf(b)[0]
    const lines: TermLine[] = [
      { text: yang(s) ? '{stem}是阳{el}；{branch}里主要是{main}（{mainEl}）。' : '{stem}是阴{el}；{branch}里主要是{main}（{mainEl}）。', vars: { stem: s, el: elementOf(s), branch: b, main, mainEl: elementOf(main) } },
    ]
    if (dayMaster && STEMS.includes(dayMaster)) {
      const me = HeavenStem.fromName(dayMaster)
      const a = me.getTenStar(HeavenStem.fromName(s)).getName()
      const m = me.getTenStar(HeavenStem.fromName(main)).getName()
      lines.push({ text: '对日主{me}来说，{stem}是{a}，{main}是{m}。', vars: { me: dayMaster, stem: s, a, main, m } })
      if (TEN_GODS[a]) lines.push({ text: TEN_GODS[a], label: a })
    }
    return { lines, element: elementOf(s) }
  }
  const what = TEN_GODS[word] ?? CONCEPTS[word]
  return what ? { lines: [{ text: what }] } : undefined
}
