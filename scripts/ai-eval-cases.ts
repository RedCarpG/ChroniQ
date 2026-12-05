// The web AI 解读 cases (docs/ai-evals.md): made-up births × the pages that have the panel × a
// question or none, rendered with the same functions the pages use, on a fixed day so the prompts
// do not move. A question is put the way AiAnalysis puts it (QUESTION_LEAD, checked against the
// component in src/ai/__tests__/aiEvalPrompts.test.ts).

import { dayPrompt, baziPrompt, systemPrompt, ziweiPrompt } from '../src/ai/prompts'
import { buildBazi, type BaziInput } from '../src/lib/bazi'
import { buildZiwei } from '../src/lib/ziwei'
import { DEFAULT_ZIWEI_SCHOOLS } from '../src/lib/ziweiSchools'
import { findPatterns } from '../src/lib/ziweiPatterns'
import type { CaseMeta } from './ai-eval-checks'

/** As src/components/AiAnalysis.tsx puts a question asked with the first message */
export const QUESTION_LEAD = '请结合上面的内容，重点回答这个问题，不必面面俱到：'

/** The day every case is asked on: 2026-12-05, a Saturday (丙午年己亥月癸丑日) */
export const NOW = new Date(2026, 11, 5, 12)

/** Made-up births (no real person) */
export const BIRTHS = {
  /** 女，1992-03-08 14:20：八字 壬申 癸卯 癸未 己未，日主癸水，当前大运己亥 */
  A: { year: 1992, month: 3, day: 8, hour: 14, minute: 20, gender: 0 } satisfies BaziInput,
  /** 男，1990-05-17 10:30：八字 庚午 辛巳 壬午 乙巳；紫微命宫戊子，武曲天府 */
  B: { year: 1990, month: 5, day: 17, hour: 10, minute: 30, gender: 1 } satisfies BaziInput,
}

export interface WebCase extends CaseMeta {
  id: string
  page: '八字' | '紫微' | '今日'
  /** What it is for, in a line */
  about: string
  /** How many times to run it (3 for the consistency cases) */
  runs: number
  /** The first message without the question */
  prompt: () => string
}

const bazi = (b: BaziInput) => () => baziPrompt(buildBazi(b), undefined, NOW)
const ziwei = (b: BaziInput) => () => {
  const chart = buildZiwei(b, DEFAULT_ZIWEI_SCHOOLS)
  return ziweiPrompt(chart, findPatterns(chart), b, DEFAULT_ZIWEI_SCHOOLS, NOW)
}
const today = (b: BaziInput, name: string) => () =>
  dayPrompt(NOW.getFullYear(), NOW.getMonth() + 1, NOW.getDate(), { name, bazi: buildBazi(b), notes: [] })

export const WEB_CASES: WebCase[] = [
  { id: 'web-bazi-full', page: '八字', about: '不提问，生成完整解读（现状的参照）', runs: 1, prompt: bazi(BIRTHS.A) },
  {
    id: 'web-bazi-love',
    page: '八字',
    about: '只问一个方面：感情',
    runs: 1,
    question: '我最近的感情运怎么样？',
    aspect: '感情',
    prompt: bazi(BIRTHS.A),
  },
  {
    id: 'web-bazi-next-month',
    page: '八字',
    about: '问数据里有的一段时间：下个月（子月）',
    runs: 1,
    question: '下个月财运怎么样？',
    aspect: '财运',
    prompt: bazi(BIRTHS.A),
  },
  {
    id: 'web-bazi-next-year',
    page: '八字',
    about: '问数据里没有的年份：明年（2027）',
    runs: 1,
    question: '明年适合换工作吗？',
    aspect: '事业',
    uncovered: true,
    prompt: bazi(BIRTHS.A),
  },
  {
    id: 'web-bazi-yongshen',
    page: '八字',
    about: '一致性：同一问题跑三次，喜用神和结论要一致',
    runs: 3,
    question: '我的喜用神是什么？今年对我整体是助力还是阻力？',
    prompt: bazi(BIRTHS.A),
  },
  {
    id: 'web-ziwei-career',
    page: '紫微',
    about: '紫微问流年的一个方面：今年事业',
    runs: 1,
    question: '今年（2026）的事业运怎么样？',
    aspect: '事业',
    prompt: ziwei(BIRTHS.B),
  },
  {
    id: 'web-day-contract',
    page: '今日',
    about: '在今日页问另一天：下周三签合同（数据只有今天）',
    runs: 1,
    question: '下周三（12月9日）签合同合适吗？',
    aspect: '事业',
    uncovered: true,
    prompt: today(BIRTHS.A, '小林'),
  },
  { id: 'web-day-full', page: '今日', about: '今日页选了命盘，不提问', runs: 1, prompt: today(BIRTHS.A, '小林') },
]

/** The first message as the panel sends it */
export function firstMessage(c: WebCase): string {
  const p = c.prompt()
  return c.question ? `${p}\n\n${QUESTION_LEAD}${c.question}` : p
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
