// The requests of a 分步推演 (docs/rfc/RFC-ai-steps.md §3.2): one per layer, down to the layer asked
// about, then one for the 结论. A layer request holds that layer's 依据 and the program's summaries of
// the layers above it (never the AI's text), so layers do not depend on each other and can be sent
// together, reused, or re-run one at a time.
import type { ElementName } from '../bazi'
import { baziConclusionLine, baziLayerText, baziMonthsText } from '../baziSteps'
import type { Because } from '../steps'
import type { Steps } from '../stepsText'
import { ziweiConclusionLine, ziweiLayerText } from '../ziweiSteps'

export interface AskAbout {
  /** The reader's own question, if any */
  question?: string
  /** The chart in full (lib/chartText), given to the 本命 layer only */
  chartText?: string
  /** Data the asked layer needs besides its 依据: the day's 黄历 for a 流日 */
  extra?: string
}

/** The fixed opening of a layer: what the program decided, which the AI copies word for word */
export function leadOf(s: Steps, i: number): string {
  const l = s.layers[i]
  if (l.kind === '本命') return s.system === 'bazi' ? `旺衰：${s.basis.strength.band}` : `命宫：${s.natal.soul.band}`
  return `方向：${l.verdict}`
}

export const conclusionLead = (s: Steps) => `结论：${s.verdict}`

export const layerText = (s: Steps, i: number) => (s.system === 'bazi' ? baziLayerText(s, i) : ziweiLayerText(s, i))

const NUM = ['①', '②', '③', '④', '⑤', '⑥']

/** The key reasons of a layer for a summary: the ones that help or harm, else the first two */
function keyReasons(because: Because[]): string[] {
  const weighed = because.filter((b) => /[，：](帮|坏)|忌叠|入官禄|入财帛|入夫妻|化忌|为喜|为忌/.test(b.text))
  return (weighed.length ? weighed : because).slice(0, 3).map((b) => b.text)
}

/**
 * The program's summary of a layer, which the layers below it and the 结论 cite: the 方向 word and
 * two or three key reasons. Written by the program, so a layer's request does not change when the
 * AI re-writes a layer above it.
 */
export function layerSummary(s: Steps, i: number): string {
  const l = s.layers[i]
  if (l.kind === '本命') {
    if (s.system === 'bazi') {
      const b = s.basis
      return `${NUM[i]} 本命：日主${b.dayMaster.char}${b.dayMaster.element}${b.strength.band}，${b.pattern.name}；喜 ${b.favor.like.map((x) => x.element).join('、')}，忌 ${b.favor.avoid.map((x) => x.element).join('、') || '无'}${b.favor.depends.length ? `，看情况 ${b.favor.depends.map((x) => x.element).join('、')}` : ''}${s.hourUnknown && s.hourUnknown.sameSide < 12 ? `；时辰不详，只按三柱算，十二个时辰里有 ${s.hourUnknown.sameSide} 个落在同一边` : ''}。`
    }
    const n = s.natal
    return `${NUM[i]} 本命：命宫${n.soul.branch}${n.soul.band}（${n.soul.because[0] ?? '无主星'}）${n.aspect ? `；${s.aspect}看${n.aspect.name}宫，${n.aspect.band}` : ''}。`
  }
  return `${NUM[i]} ${l.label}：${l.verdict}。${keyReasons(l.because).join('；')}。`
}

/** The 喜用 the program decided, for checking an answer (P12) */
export interface FavorSets {
  like: ElementName[]
  avoid: ElementName[]
  /** The other side's 喜, in the 中和 band */
  altLike: ElementName[]
}

export function favorSets(s: Steps): FavorSets | undefined {
  if (s.system !== 'bazi') return undefined
  const f = s.basis.favor
  return { like: f.like.map((x) => x.element), avoid: f.avoid.map((x) => x.element), altLike: s.basis.alt?.like.map((x) => x.element) ?? [] }
}

const LENGTH: Record<string, string> = {
  full: '这一层是问的重点，展开写，但要短：两三段，挑最要紧的两三条依据，每段先说生活里是什么事，再说它为什么帮或坏。',
  brief: '这一层写一两句就够了，给下面的层定底色。',
  line: '这一层只写一句白话，就写在「小结：」里，开头和小结中间不写别的。',
}

/** What the reading is about, in a line */
function askLine(s: Steps, ask: AskAbout): string {
  const q = ask.question?.trim()
  const aspect = s.aspect === '整体' ? '整体' : s.aspect
  const when = s.when.kind === 'natal' ? '本命和现在' : (s.system === 'bazi' ? baziConclusionLine(s) : ziweiConclusionLine(s)).replace(/^结论：\S+（|）$/g, '').split('，')[0]
  return q ? `用户的问题：${q}（看${aspect}，${when}）` : `这次要看的是：${aspect}，${when}。`
}

/** Asked about a year already under way: where today is, so a layer's 能做的 does not name a time
 *  that is over (年初, 上半年 in December) */
function nowLine(s: Steps): string[] {
  const now = s.system === 'bazi' ? s.months?.find((m) => m.when === 'current') : undefined
  return now ? [`- 现在已经到了${now.ganzhi}月（${now.start}起）：已经过去的时段（年初、上半年等）不要当成往后的建议，「能做的」从现在往后说。`] : []
}

/** The user message of one layer's request */
export function layerRequest(s: Steps, i: number, ask: AskAbout = {}): string {
  const l = s.layers[i]
  const lines = [askLine(s, ask), '', `这一次只写「${NUM[i]} ${l.kind === '本命' ? '本命' : l.label}」这一层。`]
  if (i > 0) lines.push('', '上面各层的结论（程序给的摘要）：', ...s.layers.slice(0, i).map((_, j) => layerSummary(s, j)))
  lines.push('', '这一层的依据（程序按规则算的，照此写）：', layerText(s, i))
  if (l.kind === '本命' && ask.chartText) lines.push('', '盘面（程序排的，引用时照抄）：', ask.chartText)
  if (ask.extra && i === s.layers.length - 1) lines.push('', ask.extra)
  lines.push(
    '',
    '怎么写：',
    `- 第一句照抄「${leadOf(s, i)}。」`,
    `- ${LENGTH[l.depth]}`,
    s.aspect === '整体' ? '- 没有限定方面：说这一层整体的事和节奏。' : `- 只谈${s.aspect}（依据里「${s.aspect}：」那一行），别的方面不展开。`,
    ...(l.depth === 'line' ? [] : ['- 小结前面另起两行：「要留意：」一句，「能做的：」一句（什么时候、先做什么）。', ...nowLine(s)]),
    ...(s.system === 'bazi' && s.hourUnknown ? ['- 出生时辰不详：不要提时柱、子女宫、命宫、身宫，也不要猜时辰；依据里写着「要看时辰」「可能会变」的，用一句话说明。'] : []),
    '- 最后一句以「小结：」开头，一句话。',
  )
  return lines.join('\n')
}

/** The user message of the 结论 request: the layers' summaries and what the AI wrote as each 小结 */
export function conclusionRequest(s: Steps, notes: (string | undefined)[], ask: AskAbout = {}): string {
  const lines = [askLine(s, ask), '', '各层的结论（程序给的摘要，和每层写出的小结）：']
  s.layers.forEach((_, i) => {
    lines.push(layerSummary(s, i))
    if (notes[i]) lines.push(`   ${notes[i]}`)
  })
  const months = s.system === 'bazi' ? baziMonthsText(s) : ''
  lines.push('', `程序合成的结论：${conclusionLead(s)}${s.near ? `（接近${s.near}）` : ''}`)
  if (months) lines.push(months)
  lines.push('', '怎么写：', `- 第一句照抄「${conclusionLead(s)}。」，再用一两句话直接回答${ask.question?.trim() ? '这个问题' : '这段时间怎么样'}。`)
  if (s.system === 'bazi' && s.hourUnknown) lines.push('- 出生时辰不详，只按三柱看：用一句话提醒，补上时辰结论可能会变。')
  if (months) lines.push('- 提一句比较顺和要留意的月份（照上面的流月；「已过的流月」不要当成往后的建议）。')
  lines.push('- 然后写「能做的事」两三条，具体到什么时候、先做什么。')
  return lines.join('\n')
}

/** The 「小结：」 sentence of an answer */
export function noteOf(answer: string): string | undefined {
  const m = answer.match(/小结[：:][^\n]*/)
  return m?.[0].trim()
}
