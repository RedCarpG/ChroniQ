// The 分步推演 on the web (docs/rfc/RFC-ai-steps.md §3.2, §3.5, §5.2): the steps worked out for the
// chart and the focus, then one clean request per layer (a single user message, no history, no tools,
// no other layer's AI text) and one for the 结论; each answer checked by the program, re-run once with
// what was wrong, and marked if it still fails.
import type { BaziChart, BaziInput } from '../lib/bazi'
import { baziSteps } from '../lib/baziSteps'
import { conclusionLead, conclusionRequest, favorSets, layerRequest, leadOf, noteOf, type AskAbout } from '../lib/reading/requests'
import { readingRules, type ReadingLang } from '../lib/reading/rules'
import { retryNote, verifyLayer, type VerifyResult } from '../lib/reading/verify'
import type { SchoolSettings } from '../lib/schools'
import type { Steps } from '../lib/stepsText'
import { solarToLunar } from '../lib/birth'
import { buildHoroscope, type LayerKind, type ZiweiChart } from '../lib/ziwei'
import type { ZiweiPattern } from '../lib/ziweiPatterns'
import type { ZiweiSchoolSettings } from '../lib/ziweiSchools'
import { ziweiSteps, type ZiweiStepWhen } from '../lib/ziweiSteps'
import type { AiFocus } from './focus'
import { lunarYearOf } from './prompts'
import type { AiSettings } from './settings'
import { streamAnswer, type AiTurn } from './stream'

export function baziStepsFor(chart: BaziChart, focus: AiFocus, schools: SchoolSettings, now = new Date()): Steps {
  return baziSteps(chart, focus.when, focus.aspect, schools, now)
}

/** The 紫微 steps of a focus: the 运限 read at the lunar date of the time asked about (as ziweiPrompt reads them) */
export function ziweiStepsFor(chart: ZiweiChart, patterns: ZiweiPattern[], input: BaziInput, schools: ZiweiSchoolSettings, focus: AiFocus, now = new Date()): Steps {
  const w = focus.when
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
