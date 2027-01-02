// The 分步推演 on the web (docs/rfc/RFC-ai-steps.md §3.2, §3.5, §5.2): the steps worked out for the
// chart and the focus, then one clean request per layer (a single user message, no history, no tools,
// no other layer's AI text) and one for the 结论; each answer checked by the program, re-run once with
// what was wrong, and marked if it still fails.
import type { BaziChart, BaziInput } from '../lib/bazi'
import { baziSteps } from '../lib/baziSteps'
import { conclusionLead, conclusionRequest, favorSets, layerRequest, layerSummary, leadOf, noteOf, type AskAbout } from '../lib/reading/requests'
import { baziReading } from '../lib/baziReading'
import { almanacText, baziText, ziweiText } from '../lib/chartText'
import { chartFingerprint, stableJson } from '../lib/library/keys'
import { loadCharts } from '../lib/savedCharts'
import { readingRules, type ReadingLang } from '../lib/reading/rules'
import { retryNote, verifyLayer, type VerifyResult } from '../lib/reading/verify'
import type { SchoolSettings } from '../lib/schools'
import type { Steps } from '../lib/stepsText'
import { solarToLunar } from '../lib/birth'
import { buildHoroscope, type LayerKind, type ZiweiChart } from '../lib/ziwei'
import type { ZiweiPattern } from '../lib/ziweiPatterns'
import type { ZiweiSchoolSettings } from '../lib/ziweiSchools'
import { ziweiSteps, type ZiweiStepWhen } from '../lib/ziweiSteps'
import { stepWhen, type AiFocus } from './focus'
import { baziYearOf, lunarYearOf, type AskFocus } from './prompts'
import type { AiSettings } from './settings'
import { streamAnswer, type AiTurn } from './stream'

export function baziStepsFor(chart: BaziChart, focus: AiFocus, schools: SchoolSettings, now = new Date()): Steps {
  return baziSteps(chart, stepWhen(focus.when), focus.aspect, schools, now)
}

/** The 紫微 steps of a focus: the 运限 read at the lunar date of the time asked about (as ziweiPrompt reads them) */
export function ziweiStepsFor(chart: ZiweiChart, patterns: ZiweiPattern[], input: BaziInput, schools: ZiweiSchoolSettings, focus: AiFocus, now = new Date()): Steps {
  const w = stepWhen(focus.when)
  const at =
    w.kind === 'natal' || w.kind === 'year'
      ? { year: w.kind === 'year' ? w.year : lunarYearOf(now), month: 6, day: 1 }
      : solarToLunar(w.year, w.month, w.kind === 'day' ? w.day : 15)
  const all = buildHoroscope(input, schools, { year: at.year, month: at.month, day: at.day, hour: 0 })
  const kinds: LayerKind[] = ['decadal', 'yearly', 'monthly', 'daily']
  const when: ZiweiStepWhen =
    w.kind === 'natal' ? { kind: 'natal' } : w.kind === 'year' ? { kind: 'year', year: at.year } : w.kind === 'month' ? { kind: 'month', year: at.year, month: at.month } : { kind: 'day', year: at.year, month: at.month, day: at.day }
  if (w.kind === 'natal') return ziweiSteps(chart, patterns, { decadal: all.decadal, yearly: all.yearly }, when, focus.aspect)
  return ziweiSteps(chart, patterns, Object.fromEntries(kinds.map((k) => [k, all[k]])), when, focus.aspect)
}

/** One layer, or the 结论, as written and checked */
export interface StepAnswer {
  /** Layer index, or -1 for the 结论 */
  index: number
  request: string
  text: string
  /** The 「小结：」 sentence */
  note?: string
  /** The fixed opening the program gave */
  lead: string
  check: VerifyResult
  /** Re-run once after the first check failed */
  retried: boolean
  cut: boolean
}

type Send = (system: string, turns: AiTurn[], onText: (delta: string) => void, signal?: AbortSignal) => Promise<{ text: string; cut: boolean }>

/** The default sender: the reader's own model */
export const sendWith =
  (settings: AiSettings): Send =>
  (system, turns, onText, signal) =>
    streamAnswer(settings, system, turns, onText, signal)

/** Ask once, check, and ask again once with what was wrong (a 断语 alone is only marked) */
async function askChecked(
  send: Send,
  lang: ReadingLang,
  index: number,
  request: string,
  lead: string,
  favor: ReturnType<typeof favorSets>,
  onText: (delta: string, restart: boolean) => void,
  signal?: AbortSignal,
): Promise<StepAnswer> {
  const system = readingRules(lang)
  let res = await send(system, [{ role: 'user', content: request }], (d) => onText(d, false), signal)
  let check = verifyLayer(request, res.text, { lead, favor })
  let retried = false
  if (!check.passed && !check.onlyAbsolutes && !signal?.aborted) {
    retried = true
    onText('', true)
    res = await send(system, [{ role: 'user', content: `${request}\n\n${retryNote(check)}` }], (d) => onText(d, false), signal)
    check = verifyLayer(request, res.text, { lead, favor })
  }
  return { index, request, text: res.text, note: noteOf(res.text), lead, check, retried, cut: res.cut }
}

/** Write one layer */
export function runLayer(send: Send, s: Steps, i: number, ask: AskAbout, lang: ReadingLang, onText: (delta: string, restart: boolean) => void, signal?: AbortSignal) {
  return askChecked(send, lang, i, layerRequest(s, i, ask), leadOf(s, i), favorSets(s), onText, signal)
}

/** Write the 结论, from the layers' summaries and the 小结 each layer wrote */
export function runConclusion(
  send: Send,
  s: Steps,
  notes: (string | undefined)[],
  ask: AskAbout,
  lang: ReadingLang,
  onText: (delta: string, restart: boolean) => void,
  signal?: AbortSignal,
) {
  return askChecked(send, lang, -1, conclusionRequest(s, notes, ask), conclusionLead(s), favorSets(s), onText, signal)
}

/** Whether a reading needs a 结论 request: a whole reading (no time, no question) does not */
export const needsConclusion = (s: Steps, ask: AskAbout) => s.when.kind !== 'natal' || !!ask.question?.trim()

/** What a page hands the panel for a 分步推演: the steps, what each request carries, and the library's keys */
export interface SteppedAsk {
  steps: Steps
  about: AskAbout
  /** The chart's fingerprint (lib/library/keys chartFingerprint) */
  chart: string
  /** The chart's name, for the 命理库 list */
  name: string
  schools: unknown
  /** The birth information, offered in the 命理库 export only when the user ticks it */
  input?: BaziInput
}

/** The model a reading is written by, as the library records it */
export const modelOf = (s: AiSettings) => (s.provider === 'openai' ? s.openai.model || s.openai.baseUrl : s.anthropic.model)

/** The 八字 page's steps for a focus */
export function baziStepped(chart: BaziChart, input: BaziInput, schools: SchoolSettings, focus: AskFocus, name: string, now = new Date()): SteppedAsk {
  const steps = baziStepsFor(chart, focus, schools, now)
  return { steps, about: { question: focus.question, chartText: baziText(chart, baziReading(chart, baziYearOf(now), now)) }, chart: chartFingerprint(input), name, schools, input }
}

/** The 紫微 page's steps for a focus */
export function ziweiStepped(
  chart: ZiweiChart,
  patterns: ZiweiPattern[],
  input: BaziInput,
  schools: ZiweiSchoolSettings,
  focus: AskFocus,
  name: string,
  now = new Date(),
): SteppedAsk {
  const steps = ziweiStepsFor(chart, patterns, input, schools, focus, now)
  // A chart cast on a supposed 时辰 says so to the AI and by its name in the 命理库
  const guess = input.hourGuess
  const chartText = (guess ? `注意：出生时辰不详，这张盘是假设生在${guess}时排的；要说明这是假设，不要据此断定时辰。\n` : '') + ziweiText(chart, patterns)
  return { steps, about: { question: focus.question, chartText }, chart: chartFingerprint(input), name: guess ? `${name}（假设${guess}时）` : name, schools, input }
}

/** 今日 with a chart chosen: the day's steps, the day's 黄历 and sky given to the 流日 layer */
export function daySteppedFor(
  bazi: BaziChart,
  input: BaziInput,
  schools: SchoolSettings,
  day: { year: number; month: number; day: number },
  focus: Pick<AskFocus, 'aspect' | 'question'>,
  name: string,
  notes: string[] = [],
  western: string[] = [],
): SteppedAsk {
  const steps = baziSteps(bazi, { kind: 'day', ...day }, focus.aspect, schools)
  const extra = [
    '这一天的黄历（程序算的，宜忌放在这一层讲）：',
    almanacText(day.year, day.month, day.day),
    ...(notes.length ? ['', '这一天和这张盘的其他关系（程序算的）：', ...notes.map((n) => `- ${n}`)] : []),
    ...(western.length ? ['', '这一天的西方星象（程序算的）：', ...western.map((w) => `- ${w}`)] : []),
  ].join('\n')
  return { steps, about: { question: focus.question, chartText: baziText(bazi), extra }, chart: chartFingerprint(input), name, schools, input }
}

/** 今日 with a chart chosen and 紫微 picked: the 运限 steps down to the 流日, the day's 黄历 and sky given to it */
export function dayZiweiSteppedFor(
  chart: ZiweiChart,
  patterns: ZiweiPattern[],
  input: BaziInput,
  schools: ZiweiSchoolSettings,
  day: { year: number; month: number; day: number },
  focus: Pick<AskFocus, 'aspect' | 'question'>,
  name: string,
  western: string[] = [],
): SteppedAsk {
  const sa = ziweiStepped(chart, patterns, input, schools, { ...focus, when: { kind: 'day', ...day } }, name)
  const extra = [
    '这一天的黄历（程序算的，宜忌放在这一层讲）：',
    almanacText(day.year, day.month, day.day),
    ...(western.length ? ['', '这一天的西方星象（程序算的）：', ...western.map((w) => `- ${w}`)] : []),
  ].join('\n')
  return { ...sa, about: { ...sa.about, extra } }
}

const CIRCLED = ['①', '②', '③', '④', '⑤', '⑥']

/** The start of the follow-up conversation (§3.6): the 结论 and the layers' summaries, not the layers' requests */
export function followStart(s: Steps, about: AskAbout): string {
  const q = about.question?.trim()
  return [
    q ? `我问的是：${q}` : `这是一次${s.aspect === '整体' ? '整份' : s.aspect}的分步推演。`,
    '',
    '各层的结论（程序给的摘要）：',
    ...s.layers.map((_, i) => layerSummary(s, i)),
    ...(needsConclusion(s, about) ? ['', `程序合成的结论：${conclusionLead(s)}`] : []),
    '',
    '下面是写好的推演，我会接着问。',
  ].join('\n')
}

/** The written reading as one Markdown text: the 结论 first, then each layer under its heading */
export function assembled(s: Steps, layers: (string | undefined)[], conclusion?: string): string {
  const parts = conclusion ? [conclusion.trim()] : []
  s.layers.forEach((l, i) => {
    if (layers[i]) parts.push(`## ${CIRCLED[i]} ${l.kind === '本命' ? '本命' : l.label}\n\n${layers[i]!.trim()}`)
  })
  return parts.join('\n\n')
}

/** The name a chart goes by in the 命理库: its saved name, else its four pillars */
export function chartName(input: BaziInput, bazi: BaziChart): string {
  const same = stableJson(stripName(input))
  const saved = loadCharts().find((c) => stableJson(stripName(c.input)) === same)
  return saved?.name ?? bazi.pillars.map((p) => p.stem.char + p.branch.char).join(' ')
}
const stripName = (x: object) => {
  const { name: _n, ...rest } = x as Record<string, unknown>
  void _n
  return rest
}
