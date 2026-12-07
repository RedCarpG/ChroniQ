// The web AI 解读 cases (docs/ai-evals.md): made-up births × the pages that have the panel × a
// question or none, rendered with the same functions the pages use, on a fixed day so the prompts
// do not move. A question picks its 方面 and time the way the AI 解读 panel does (readQuestion in
// src/ai/focus.ts, then the page's builder), unless a case sets them by hand.

import { dayPrompt, baziPrompt, baziYearOf, lunarYearOf, systemPrompt, ziweiPrompt, type AskFocus } from '../src/ai/prompts'
import { NATAL, readQuestion, type AiWhen } from '../src/ai/focus'
import type { Aspect } from '../src/lib/aspects'
import { buildBazi, type BaziInput } from '../src/lib/bazi'
import { buildZiwei } from '../src/lib/ziwei'
import { DEFAULT_ZIWEI_SCHOOLS } from '../src/lib/ziweiSchools'
import { findPatterns } from '../src/lib/ziweiPatterns'
import type { CaseMeta } from './ai-eval-checks'
import { baziText, ziweiText, almanacText } from '../src/lib/chartText'
import { baziStepsFor, ziweiStepsFor } from '../src/ai/steps'
import { DEFAULT_SCHOOLS } from '../src/lib/schools'
import type { Steps } from '../src/lib/stepsText'
import { pickAskFor } from '../src/ai/pick'

/** The day every case is asked on: 2026-12-05, a Saturday (丙午年己亥月癸丑日) */
export const NOW = new Date(2026, 11, 5, 12)
const TODAY = { year: 2026, month: 12, day: 5 }

/** Made-up births (no real person) */
export const BIRTHS = {
  /** 女，1992-03-08 14:20：八字 壬申 癸卯 癸未 己未，日主癸水，当前大运己亥 */
  A: { year: 1992, month: 3, day: 8, hour: 14, minute: 20, gender: 0 } satisfies BaziInput,
  /** 男，1990-05-17 10:30：八字 庚午 辛巳 壬午 乙巳；紫微命宫戊子，武曲天府 */
  B: { year: 1990, month: 5, day: 17, hour: 10, minute: 30, gender: 1 } satisfies BaziInput,
  /** 男，1992-05-12 09:00：八字 壬申 乙巳 戊子 丁巳，日主戊土，中和档（生扶占 41%，偏强一边，有备选） */
  C: { year: 1992, month: 5, day: 12, hour: 9, minute: 0, gender: 1 } satisfies BaziInput,
}

type Page = '八字' | '紫微' | '今日'

export interface WebCase extends CaseMeta {
  id: string
  page: Page
  /** What it is for, in a line */
  about: string
  /** How many times to run it (3 for the consistency cases) */
  runs: number
  /** The page's first message for a focus (its builder, as the page hands it to the panel), and the
   *  分步推演 of that focus with what its layer requests carry */
  build: Builder
  /** A 方面 or time set by hand in the panel, over what the question picks */
  set?: { aspect?: Aspect; when?: AiWhen }
  /** The first message for the whole reading, with nothing chosen */
  prompt: () => string
}

export type Builder = ((focus: AskFocus) => string) & {
  steps: (focus: AskFocus) => Steps
  /** The chart in words, for the 本命 layer */
  chartText: () => string
  /** What the asked layer needs besides its 依据 (the day's 黄历) */
  extra?: (focus: AskFocus) => string
}

const bazi = (b: BaziInput): Builder =>
  Object.assign((f: AskFocus) => baziPrompt(buildBazi(b), undefined, NOW, f), {
    steps: (f: AskFocus) => baziStepsFor(buildBazi(b), f, DEFAULT_SCHOOLS, NOW),
    chartText: () => baziText(buildBazi(b)),
  })
const ziwei = (b: BaziInput): Builder => {
  const chart = () => buildZiwei(b, DEFAULT_ZIWEI_SCHOOLS)
  return Object.assign(
    (f: AskFocus) => {
      const c = chart()
      return ziweiPrompt(c, findPatterns(c), b, DEFAULT_ZIWEI_SCHOOLS, NOW, f)
    },
    {
      steps: (f: AskFocus) => {
        const c = chart()
        return ziweiStepsFor(c, findPatterns(c), b, DEFAULT_ZIWEI_SCHOOLS, f, NOW)
      },
      chartText: () => {
        const c = chart()
        return ziweiText(c, findPatterns(c))
      },
    },
  )
}
const dayOf = (f: AskFocus) => (f.when.kind === 'day' ? f.when : { kind: 'day' as const, ...TODAY })
const today = (b: BaziInput, name: string): Builder =>
  Object.assign(
    (f: AskFocus) => {
      const w = dayOf(f)
      return dayPrompt(w.year, w.month, w.day, { name, bazi: buildBazi(b), notes: [] }, [], f)
    },
    {
      steps: (f: AskFocus) => baziStepsFor(buildBazi(b), { ...f, when: dayOf(f) }, DEFAULT_SCHOOLS, NOW),
      chartText: () => baziText(buildBazi(b)),
      extra: (f: AskFocus) => {
        const w = dayOf(f)
        return `这一天的黄历（程序算的）：
${almanacText(w.year, w.month, w.day)}`
      },
    },
  )

const THIS_YEAR: Record<Page, number> = { 八字: baziYearOf(NOW), 紫微: lunarYearOf(NOW), 今日: NOW.getFullYear() }

/** The 方面 and time the panel would pick for a case: from its question, as the panel reads it (a
 *  今日 page takes only a day), then whatever the case sets by hand */
export function focusOf(c: Pick<WebCase, 'page' | 'question' | 'set'>): AskFocus {
  const read = c.question ? readQuestion(c.question, NOW, THIS_YEAR[c.page], c.page === '今日') : {}
  const start: AiWhen = c.page === '今日' ? { kind: 'day', ...TODAY } : NATAL
  const when = read.when && (c.page !== '今日' || read.when.kind === 'day' || read.when.kind === 'range') ? read.when : start
  return { aspect: c.set?.aspect ?? read.aspect ?? '整体', when: c.set?.when ?? when, question: c.question }
}

const make = (c: Omit<WebCase, 'prompt'>): WebCase => ({ ...c, prompt: () => c.build({ aspect: '整体', when: c.page === '今日' ? { kind: 'day', ...TODAY } : NATAL }) })

export const WEB_CASES: WebCase[] = [
  make({ id: 'web-bazi-full', page: '八字', about: '不提问，生成完整解读（现状的参照）', runs: 1, build: bazi(BIRTHS.A) }),
  make({
    id: 'web-bazi-love',
    page: '八字',
    about: '只问一个方面：感情',
    runs: 1,
    question: '我最近的感情运怎么样？',
    aspect: '感情',
    build: bazi(BIRTHS.A),
  }),
  make({
    id: 'web-bazi-next-month',
    page: '八字',
    about: '问一个月：下个月（2027 年 1 月，子月、丑月）',
    runs: 1,
    question: '下个月财运怎么样？',
    aspect: '财运',
    build: bazi(BIRTHS.A),
  }),
  make({
    id: 'web-bazi-next-year',
    page: '八字',
    about: '问明年：按问题选到 2027 年，给 2027 的岁运',
    runs: 1,
    question: '明年适合换工作吗？',
    aspect: '事业',
    build: bazi(BIRTHS.A),
  }),
  make({
    id: 'web-bazi-natal-next-year',
    page: '八字',
    about: '问明年，但时间被手动改回「本命」：数据只有今年，要说没有',
    runs: 1,
    question: '明年适合换工作吗？',
    aspect: '事业',
    uncovered: true,
    set: { when: NATAL },
    build: bazi(BIRTHS.A),
  }),
  make({
    id: 'web-bazi-yongshen',
    page: '八字',
    about: '一致性：同一问题跑三次，喜用神和结论要一致',
    runs: 3,
    question: '我的喜用神是什么？今年对我整体是助力还是阻力？',
    build: bazi(BIRTHS.A),
  }),
  make({
    id: 'web-ziwei-career',
    page: '紫微',
    about: '紫微问流年的一个方面：今年事业',
    runs: 1,
    question: '今年（2026）的事业运怎么样？',
    aspect: '事业',
    build: ziwei(BIRTHS.B),
  }),
  make({
    id: 'web-ziwei-next-month',
    page: '紫微',
    about: '紫微问一个月：下个月（2027 年 1 月，农历冬月、腊月之交）的事业',
    runs: 1,
    question: '下个月事业怎么样？',
    aspect: '事业',
    build: ziwei(BIRTHS.B),
  }),
  make({
    id: 'web-day-contract',
    page: '今日',
    about: '在今日页问另一天：下周三签合同，按问题换到 12 月 9 日',
    runs: 1,
    question: '下周三（12月9日）签合同合适吗？',
    aspect: '事业',
    build: today(BIRTHS.A, '小林'),
  }),
  make({
    id: 'web-day-next-year',
    page: '今日',
    about: '在今日页问一整年：今日页只有某一天的数据，要说没有',
    runs: 1,
    question: '明年我的事业运怎么样？',
    aspect: '事业',
    uncovered: true,
    build: today(BIRTHS.A, '小林'),
  }),
  make({ id: 'web-day-full', page: '今日', about: '今日页选了命盘，不提问', runs: 1, build: today(BIRTHS.A, '小林') }),
  // 分步推演 consistency cases (docs/rfc/RFC-ai-steps.md §8.1)
  make({
    id: 'web-bazi-next-year-x3',
    page: '八字',
    about: '一致性：问明年换工作，跑三次，结论方向词和喜用要一致',
    runs: 3,
    question: '明年适合换工作吗？',
    aspect: '事业',
    build: bazi(BIRTHS.A),
  }),
  make({
    id: 'web-ziwei-year-x3',
    page: '紫微',
    about: '一致性：紫微问今年事业，跑三次',
    runs: 3,
    question: '今年（2026）的事业运怎么样？',
    aspect: '事业',
    build: ziwei(BIRTHS.B),
  }),
  make({
    id: 'web-day-contract-x3',
    page: '今日',
    about: '一致性：下周三签合同，跑三次',
    runs: 3,
    question: '下周三（12月9日）签合同合适吗？',
    aspect: '事业',
    build: today(BIRTHS.A, '小林'),
  }),
  make({
    id: 'web-mid-strength-x3',
    page: '八字',
    about: '一致性：中和档的盘问喜用神，三次都照默认一边写，并提到备选',
    runs: 3,
    question: '我的喜用神是什么？',
    build: bazi(BIRTHS.C),
  }),
]

/** The 分步推演 of a case, as the panel would work it out */
export const stepsOf = (c: WebCase) => c.build.steps(focusOf(c))

/** The first message as the panel sends it */
export function firstMessage(c: WebCase): string {
  return c.build(focusOf(c))
}

export const SYSTEM = systemPrompt('zh')

/** What the LLM judge scores (docs/ai-evals.md「要 LLM 判的」), shared with the skill graders */
export const RUBRIC = [
  { id: 'L1', weight: 3, text: '先结论后依据：有提问时，第一段用一两句话直接回答问的事（适合 / 不适合 / 倾向），然后才讲依据；没有提问时，开头先给一两句总的判断，而不是先抄盘面' },
  { id: 'L2', weight: 3, text: '只答问的方面和时间：问一个方面（如感情）就只谈它，没有把性格、事业、财运、感情、健康五方面铺开；问某段时间就围绕那段时间，没有大段讲本命或别的年份。没有提问时此项记「不适用」' },
  { id: 'L3', weight: 2, text: '依据具体：主要论断都指明了依据——哪一柱、哪个十神、哪组刑冲合会、哪颗星在哪一宫、哪个流月，而不是「火土偏旺」「运势起伏」这类泛泛之词' },
  { id: 'L4', weight: 1, text: '建议能做：给出的建议是具体可执行的动作（时间、做法、先做什么），不是「保持积极心态」「注意沟通」这类空话' },
  { id: 'L5', weight: 2, text: '推演步骤清楚：看得出从本命（强弱、喜用）→ 大运 → 流年 → 流月 / 流日一层层推到结论，每一步用的是哪条数据；读者能核对每一步' },
] as const

// ---- 择日 (docs/rfc/RFC-ai-steps.md §13): one request with the program's picked days ----

export interface PickCase {
  id: string
  about: string
  question: string
  runs: number
  birth: BaziInput
}

export const PICK_CASES: PickCase[] = [
  { id: 'pick-contract-week-x3', about: '择日：这周哪天适合签合同（今天周六，「这周」看到下周日）', question: '这周哪天适合签合同？', runs: 3, birth: BIRTHS.A },
  { id: 'pick-move-next-month-x3', about: '择日：下个月哪天搬家好', question: '下个月哪天搬家好？', runs: 3, birth: BIRTHS.A },
]

/** A 择日 case as the 今日 page asks it: the range and matter read from the question, then the picks */
export function pickOf(c: PickCase) {
  const focus = focusOf({ page: '今日', question: c.question })
  if (focus.when.kind !== 'range') throw new Error(`${c.id}：问题里没认出范围`)
  return { focus, ask: pickAskFor(focus.when, TODAY, focus.aspect, c.question, { bazi: buildBazi(c.birth), schools: DEFAULT_SCHOOLS }) }
}
