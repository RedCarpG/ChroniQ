// What AI 解读 asks: the chart as ChroniQ cast it (lib/chartText), written out in full so the model
// reads it rather than casting it again (which models get wrong), and what to write about it. One
// system prompt for every page; each page's chart and request go in the first message. The 八字,
// 紫微 and 今日 pages can be asked about one 方面 and one time (focus.ts): the 流年 (流月, 流日) of
// that time are worked out here and handed over, so the model never has to cast them itself, and
// the request is then that question alone, answered first, instead of the whole reading.

import { SolarDay } from 'tyme4ts'
import { baziReading } from '../lib/baziReading'
import type { BaziChart, BaziInput } from '../lib/bazi'
import type { Overlay, StarChart } from '../lib/astrology'
import { almanacText, baziText, fortuneText, qizhengText, starChartText, ziweiHoroscopeText, ziweiText } from '../lib/chartText'
import { DEFAULT_SCHOOLS, type SchoolSettings } from '../lib/schools'
import { aspectGuideText, type AspectSystem } from '../lib/aspects'
import { solarToLunar } from '../lib/birth'
import { NATAL, stepWhen as toStepWhen, whenText, type AiFocus, type AiWhen } from './focus'
import type { QizhengChart } from '../lib/qizheng'
import type { QizhengSchoolSettings } from '../lib/qizhengSchools'
import type { StarSettings } from '../lib/starPrefs'
import { buildHoroscope, type LayerKind, type ZiweiChart } from '../lib/ziwei'
import type { ZiweiSchoolSettings } from '../lib/ziweiSchools'
import type { ZiweiPattern } from '../lib/ziweiPatterns'
import { baziSteps } from '../lib/baziSteps'
import { stepsText, type Steps } from '../lib/stepsText'
import { ziweiSteps, type ZiweiStepWhen } from '../lib/ziweiSteps'
import { leadOf, conclusionLead } from '../lib/reading/requests'
import { PLAIN_WORDS } from '../lib/reading/rules'

export type AiLang = 'zh' | 'en'

export function systemPrompt(lang: AiLang): string {
  return [
    '你是一位精通子平八字、紫微斗数、七政四余、传统黄历、西洋占星和《周易》的研究者，替使用 ChroniQ（星曆）的人解读他们排好的盘或起好的卦。',
    '盘已经由程序按所选流派排好，数据以给你的为准：不要自己重新排盘，不要改动干支、星曜、四化、大运的年份、行星的星座度数和宫位、七政四余所在的宿和度数，引用时照抄。卦也一样：不要重新起卦，不要改动本卦、之卦和变爻，经文照给出的原文引用。',
    '回答的开头先用一两句话直接回答问的事（没有具体问题时，先给一两句总的判断），不要先讲排盘依据或复述盘面；然后再讲依据，最后给能做的事。只答问的那一方面、那段时间。',
    '解读要具体，指出依据（哪一柱、哪个十神、哪颗星在哪一宫、哪个格局或相位），好的和需要留意的都说，语气温和、给出能做的建议。',
    ...PLAIN_WORDS,
    '不渲染宿命和灾祸，不预言具体的生死、疾病、官司；健康和钱财的事只说倾向，提醒以现实为准。命理是传统文化的参考，不是定论。',
    '用 Markdown：开头的结论直接写成一段，不加小标题；后面用小标题（##）分段，要点用短列表，不要表格。',
    '有「分步依据」一段时：结论那一句必须以「结论：」开头，后面照抄依据里给出的方向词（助力、偏助力、平、偏阻力、阻力），再说一句是什么事、什么时候；喜忌、每一层的方向都照依据写，不要改，也不要另立喜用神。依据里给了「备选」或「看情况」的，可以用一句话提到。',
    lang === 'en'
      ? 'Write in English. In 八字, 紫微, 七政四余 and 黄历, keep the terms (干支, 十神, 星曜, 宫位, 格局 names) in Chinese, each with a short English gloss the first time. ' +
        'In a Western chart (西洋占星) use the ordinary English names for planets, signs, houses, aspects and angles (Sun in Taurus, 11th house, square, Midheaven), with no Chinese. ' +
        'When you quote a classical text or a rule given in Chinese, give the original once and its English meaning right after it. Apart from those, and an opening you are told to copy word for word, leave no sentence or heading in Chinese.'
      : '用简体中文回答。',
  ].join('\n')
}

/** What an AI 解读 is asked: a 方面 and a time (focus.ts), and the reader's own question if any */
export interface AskFocus extends AiFocus {
  question?: string
}

/** The whole reading: no 方面, no particular time, no question */
export const WHOLE: AskFocus = { aspect: '整体', when: NATAL }

/** How a question is put on the pages without 方面 and time (星盘, 七政四余, 周易) */
export const QUESTION_LEAD = '请结合上面的内容，重点回答这个问题，不必面面俱到：'

/** Whether a focus asks for less than the whole reading */
export const focused = (f: AskFocus) => !!f.question?.trim() || f.aspect !== '整体' || f.when.kind !== 'natal'

const solarOf = (now: Date) => SolarDay.fromYmd(now.getFullYear(), now.getMonth() + 1, now.getDate())

/** The 干支 year a moment falls in, as 八字 counts it: from 立春, so early February before it is still last year */
export function baziYearOf(now: Date): number {
  return solarOf(now).getSixtyCycleDay().getSixtyCycleMonth().getSixtyCycleYear().getYear()
}

/** The lunar year a moment falls in, as 紫微 counts it: from 正月初一 */
export function lunarYearOf(now: Date): number {
  return solarOf(now).getLunarDay().getLunarMonth().getLunarYear().getYear()
}

/** What every reading of a 八字 without its hour must keep to */
const NO_HOUR =
  '出生时辰不详，这张盘只有三柱：不要提时柱、子女宫、命宫、身宫，不要猜时辰；旺衰、喜忌和各层方向凡是「分步依据」里写着「要看时辰」「可能会变」的，要用一句话说明没有把握；起运日期是按中午估的，前后可能差两个月。'

/** What to say when asked about a year (or day) the data does not cover */
const onlyThis = (what: string) => `上面只给了${what}的数据；如果问到别的年份或日子，直接说明这里没有那段时间的数据，请在页面上换到那个时间再问，不要自己推算，也不要写出那段时间的干支。`

/**
 * The request for a focused reading: the question (or the 方面 and time chosen) first, then how to
 * write the answer — a sentence or two that answers it, the grounds layer by layer, what to do — and
 * the lines of the 方面 table (lib/aspects) to read it by.
 */
function focusedRequest(f: AskFocus, system: AspectSystem, time: string, layers: string, steps?: Steps): string[] {
  const q = f.question?.trim()
  const aspect = f.aspect !== '整体' ? `「${f.aspect}」这一方面` : q ? '问题问到的那一方面' : '整体运势'
  const guide = aspectGuideText(f.aspect, system)
  return [
    q ? `用户的问题：${q}` : `这次要看的是：${f.aspect === '整体' ? '整体运势' : f.aspect}，${time}。`,
    '',
    `请只回答${q ? '这个问题' : '这一件事'}：只谈${aspect}、${time}，不要把性格、事业、财运、感情、健康几方面都铺开，也不要大段讲本命或别的时间。按这个顺序写：`,
    steps
      ? `1. 结论：第一句照抄「${conclusionLead(steps)}。」，再用一两句话直接回答（什么事、什么时候），不要先讲排盘依据、数据范围或复述盘面。`
      : `1. 结论：开头一两句话直接回答（适合 / 不适合 / 偏好 / 偏难，什么时候），不要先讲排盘依据、数据范围或复述盘面。`,
    '   问到的时间不在上面的数据里时，结论就是说明这里没有那段时间的数据、请在页面上换到那个时间再问，不要拿别的时间的数据代答。',
    steps
      ? `2. 依据：照「分步依据」一层一个小标题（${steps.layers.map((l, i) => `「## ${'①②③④⑤'[i]} ${l.kind}」`).join('')}），每层第一句照抄依据给的开头（${steps.layers.map((_, i) => leadOf(steps, i)).join('、')}），篇幅照依据里每层括号写的；${layers}照上面给出的引用，不要自己再排。`
      : `2. 依据：${layers}每一步指明用的是哪一条数据，照上面给出的引用，不要自己再排。`,
    `3. 能做的事${steps ? '（小标题「## 能做的事」）' : ''}：两三条具体可做的建议（什么时候、先做什么、怎么做），不要「保持积极」「多沟通」这类空话。`,
    ...(guide ? ['', `看「${f.aspect}」时主要依据这几条（传统通行的看法，各派细节不一）：`, guide] : []),
  ]
}

/** The time a focus is about, in words, for the request */
const timeWords = (when: AiWhen, natal: string) =>
  when.kind === 'natal' ? `问题问到的时间（这里有数据的是${natal}）` : `${whenText(when)}这段时间`

/** A 公历 month in 八字 terms: which 流月 (from which 节) it runs through */
function monthNote(year: number, month: number): string {
  const days = new Date(year, month, 0).getDate()
  const parts: string[] = []
  let last = ''
  for (let d = 1; d <= days; d++) {
    const m = SolarDay.fromYmd(year, month, d).getSixtyCycleDay().getMonth().getName()
    if (m === last) continue
    parts.push(d === 1 ? `${month}月1日在流月${m}里` : `${month}月${d}日起是流月${m}`)
    last = m
  }
  return `问的是公历 ${year} 年 ${month} 月：${parts.join('，')}；以上面「流月」一段里的这${parts.length > 1 ? '两个' : '个'}流月为主。`
}

/** The first message for a 八字 chart: the chart in full, its reading, the 岁运 of the time asked
 *  about (this year's when none: its 大运, 流年 and twelve 流月, with all they 刑冲合会; for a day,
 *  that day's 大运, 流年, 流月 and 流日, and its 黄历), and what to write */
export function baziPrompt(chart: BaziChart, schools: SchoolSettings = DEFAULT_SCHOOLS, now = new Date(), focus: AskFocus = WHOLE): string {
  const when = toStepWhen(focus.when)
  // The 干支 year the data is for: the one asked about, or this one
  // (the 大运 by the day itself; a year alone has none)
  const on = when.kind === 'natal' ? now : when.kind === 'year' ? undefined : new Date(when.year, when.month - 1, when.kind === 'day' ? when.day : 15)
  const year = on ? baziYearOf(on) : (when as { year: number }).year
  const data =
    when.kind === 'day'
      ? [
          `这是程序算好的 ${when.year}年${when.month}月${when.day}日 的岁运：`,
          '',
          fortuneText(chart, { year: when.year, month: when.month, day: when.day }, schools),
          '',
          '这一天的黄历：',
          '',
          almanacText(when.year, when.month, when.day),
        ]
      : [`这是程序算好的 ${year} 年岁运（流年从立春算起）：`, '', fortuneText(chart, { year }, schools)]
  const covered = when.kind === 'day' ? ` ${when.year}年${when.month}月${when.day}日这一天` : ` ${year} 年（立春到下一个立春）`
  const steps = baziSteps(chart, when, focus.aspect, schools, now)
  const head = ['这是一张八字命盘：', '', baziText(chart, baziReading(chart, year, on)), '', ...data, '', stepsText(steps), '', ...(chart.hourUnknown ? [NO_HOUR, ''] : [])]
  if (!focused(focus))
    return [
      ...head,
      `请解读这张盘：开头先用一两句话给出总的判断（这张盘的底子和 ${year} 年的大方向），然后总论日主强弱、格局和喜用神的取法（说明理由），再分性格、事业、财运、感情、健康几方面；` +
        `日主强弱、格局和喜忌照「分步依据」写，不要另取；` +
        `最后照上面「岁运」一段看当前大运和 ${year} 年流年（方向照分步依据）：流年干支对日主的十神、和原局的刑冲合会都以给出的为准，照抄引用，不要自己再排；` +
        `再从十二流月里挑出值得把握和需要留意的月份，给出这几年的建议。`,
      onlyThis(covered),
    ].join('\n')
  const layers =
    when.kind === 'day'
      ? '本命（日主强弱、喜用神，一句）→ 大运 → 流年 → 流月 → 流日，一层层推到结论：这一天的流日、流月对日主是什么十神、和原局有什么刑冲合会，再看黄历的宜忌；'
      : when.kind === 'month'
        ? '本命（日主强弱、喜用神，一句）→ 大运 → 流年 → 这个月的流月，一层层推到结论：各层的十神对日主是助力还是阻力、和原局有什么刑冲合会；'
        : '本命（日主强弱、喜用神，一句）→ 大运 → 流年 → 流月，一层层推到结论：十神对日主是助力还是阻力、和原局有什么刑冲合会，再从十二流月里挑出比较顺和要留意的月份；'
  return [
    ...head,
    ...(when.kind === 'month' ? [monthNote(when.year, when.month), ''] : []),
    ...focusedRequest(focus, 'bazi', timeWords(when, `${year} 年（流年从立春起）`), layers, steps),
    '',
    onlyThis(covered),
  ].join('\n')
}

/** The first message for a 紫微 chart: the chart, its 格局, and the 运限 of the time asked about
 *  (this lunar year's when none: its 大限 and 流年; for a month or a day, its 流月 and 流日 too) */
export function ziweiPrompt(
  chart: ZiweiChart,
  patterns: ZiweiPattern[],
  input: BaziInput,
  schools: ZiweiSchoolSettings,
  now = new Date(),
  focus: AskFocus = WHOLE,
): string {
  const when = toStepWhen(focus.when)
  // The lunar date the 运限 are read at: a year's from the middle of its lunar year, past 正月 and
  // 立春 alike (as the skill does); a month's from its 15th; a day's from the day
  const at =
    when.kind === 'natal' || when.kind === 'year'
      ? { year: when.kind === 'year' ? when.year : lunarYearOf(now), month: 6, day: 1 }
      : solarToLunar(when.year, when.month, when.kind === 'day' ? when.day : 15)
  const kinds: LayerKind[] = when.kind === 'day' ? ['decadal', 'yearly', 'monthly', 'daily'] : when.kind === 'month' ? ['decadal', 'yearly', 'monthly'] : ['decadal', 'yearly']
  const all = buildHoroscope(input, schools, { year: at.year, month: at.month, day: at.day, hour: 0 })
  const layers = Object.fromEntries(kinds.map((k) => [k, all[k]]))
  const year = at.year
  const title =
    when.kind === 'day'
      ? `公历 ${when.year}年${when.month}月${when.day}日（农历 ${at.year} 年 ${at.month} 月 ${at.day} 日）的运限（大限、流年、流月、流日）`
      : when.kind === 'month'
        ? `公历 ${when.year}年${when.month}月（月中是农历 ${at.year} 年 ${at.month} 月）的运限（大限、流年、流月）`
        : `农历 ${year} 年运限（流年从正月初一算起）`
  const covered = when.kind === 'day' ? `公历 ${when.year}年${when.month}月${when.day}日这一天` : when.kind === 'month' ? `公历 ${when.year}年${when.month}月` : `农历 ${year} 年`
  const stepWhen: ZiweiStepWhen =
    when.kind === 'natal' ? { kind: 'natal' } : when.kind === 'year' ? { kind: 'year', year } : when.kind === 'month' ? { kind: 'month', year: at.year, month: at.month } : { kind: 'day', year: at.year, month: at.month, day: at.day }
  const steps = ziweiSteps(chart, patterns, layers, stepWhen, focus.aspect)
  // A chart cast on a supposed 时辰 (ZiweiHours)
  const supposed = input.hourGuess ? [`注意：出生时辰不详，这张盘是假设生在${input.hourGuess}时排的。开头先说明这是假设，结论都以「如果是${input.hourGuess}时」为前提，不要据此断定时辰。`, ''] : []
  const head = ['这是一张紫微斗数命盘：', '', ...supposed, ziweiText(chart, patterns), '', `这是程序算好的${title}：`, '', ziweiHoroscopeText(chart, layers, year), '', stepsText(steps), '']
  if (!focused(focus))
    return [
      ...head,
      `请解读这张盘：开头先用一两句话给出总的判断（这张盘的底子和 ${year} 年的大方向），然后看命宫、身宫和三方四正的主星组合，说性格和格局（盘里列出的格局要逐个说成不成、强不强）；` +
        `再看财帛、官禄、夫妻、迁移、疾厄几宫；生年四化和宫干飞化里值得注意的说一说；` +
        `最后照上面「运限」一段看现在所在的大限和 ${year} 年流年：大限、流年命宫落在本命哪一宫、各自的四化落在哪里、流耀，都以给出的为准，不要自己再推，给出建议。`,
      onlyThis(covered),
    ].join('\n')
  const how =
    '本命（相关宫位的主星和生年四化，一句）→ 大限 → 流年' + (when.kind === 'day' ? ' → 流月 → 流日' : when.kind === 'month' ? ' → 流月' : '') +
    '，一层层推到结论：各层命宫落在本命哪一宫、各层四化落在哪一宫，都照上面「运限」一段引用；'
  return [...head, ...focusedRequest(focus, 'ziwei', timeWords(when, `农历 ${year} 年`), how, steps), '', onlyThis(covered)].join('\n')
}

/** The first message for a day: its 黄历, and the reader's 八字 when one is chosen, with the day's
 *  岁运 against it (大运, 流年, 流月, 流日 and all they 刑冲合会); focused on a 方面 or a question if asked */
export function dayPrompt(
  year: number,
  month: number,
  day: number,
  chart?: { name: string; bazi: BaziChart; schools?: SchoolSettings; notes: string[] },
  /** The day by the Western reckoning (程序算的): signs, retrogrades, aspects */
  western: string[] = [],
  focus: Pick<AskFocus, 'aspect' | 'question'> = WHOLE,
): string {
  const lines = [`这是 ${year}年${month}月${day}日 的黄历：`, '', almanacText(year, month, day)]
  if (western.length) lines.push('', '这一天的西方星象（程序算的）：', ...western.map((w) => `- ${w}`))
  if (chart) {
    lines.push(
      '',
      `这是「${chart.name}」的八字：`,
      '',
      baziText(chart.bazi),
      '',
      '这一天对这张八字的岁运（程序算的）：',
      '',
      fortuneText(chart.bazi, { year, month, day }, chart.schools ?? DEFAULT_SCHOOLS),
    )
    if (chart.notes.length) lines.push('', '这一天和这张盘的其他关系（程序算的）：', ...chart.notes.map((n) => `- ${n}`))
  }
  const steps = chart ? baziSteps(chart.bazi, { kind: 'day', year, month, day }, focus.aspect, chart.schools ?? DEFAULT_SCHOOLS) : undefined
  if (steps) lines.push('', stepsText(steps))
  if (chart?.bazi.hourUnknown) lines.push('', NO_HOUR)
  const covered = `${year}年${month}月${day}日这一天`
  const f: AskFocus = { ...focus, when: { kind: 'day', year, month, day } }
  lines.push('')
  if (focus.question?.trim() || focus.aspect !== '整体') {
    const how = chart
      ? '先看这一天的干支、宜忌、值神、星宿，再看对这张八字：大运 → 流年 → 流月 → 流日对日主是什么十神、和原局有什么刑冲合会，一层层推到结论；'
      : '这一天的干支、宜忌、值神、星宿里，和问的事有关的几样；'
    lines.push(...focusedRequest(f, 'day', `${year}年${month}月${day}日这一天（这里只有这一天的数据）`, how, steps), '不用重复列出整份黄历。')
  } else if (chart) {
    lines.push(
      '请结合当天的干支、宜忌、值神、星宿，和这张八字：大运、流年、流月、流日对日主是什么十神，和原局有什么刑冲合会，' +
        '都照上面「岁运」一段引用，不要自己再排；' +
        `开头先用一两句话说这一天对「${chart.name}」来说整体怎么样，再说适合做什么、要留意什么，最后给两三条具体的建议。不用重复列出整份黄历。`,
    )
  } else {
    lines.push(
      '请用平实的话讲讲这一天：开头先用一两句话说这一天整体怎么样，再讲干支和节气的意思，宜忌里挑最值得说的几样解释为什么宜、为什么忌，值神和星宿的寓意，最后给两三条这一天的建议。不用重复列出整份黄历。',
    )
  }
  lines.push(onlyThis(covered))
  return lines.join('\n')
}

/** Everything in one piece, to paste into a chat with an AI that has no API here (a subscription) */
export function promptForPasting(system: string, first: string, lang: AiLang = 'zh'): string {
  return [system, ...(lang === 'en' ? [PASTED_IN_ENGLISH] : []), '', '---', '', first].join('\n')
}

/** On the page the fixed Chinese openings are checked and shown in the reader's language; pasted elsewhere, nothing does that */
const PASTED_IN_ENGLISH =
  'Where the request below asks for a fixed Chinese opening or heading (结论：, 方向：, 旺衰：, 命宫：, 「## ① 本命」, 「## 能做的事」), write it in English instead, keeping its meaning exactly: ' +
  '助力 = supportive, 偏助力 = somewhat supportive, 平 = neutral, 偏阻力 = somewhat hindering, 阻力 = hindering.'

/** The first message for a 星盘, with the 行运, 推运 or 合盘 shown over it if any */
export function starPrompt(chart: StarChart, settings: StarSettings, overlay?: Overlay | null): string {
  const ask = !overlay
    ? chart.moonRange
      ? '请解读这张本命盘：出生时辰不详，所以没有上升、天顶和宫位，不要提它们，也不要猜时辰。先说太阳，再说月亮（这一天可能换座的，两种都说）和整体的元素、模式分布；再看行星落的星座、最紧的几个相位，' +
        '分性格、事业、感情、人际、成长课题几方面；有逆行的也说一说。最后用一句话说明，补上时辰还能看出什么。'
      : '请解读这张本命盘：先说太阳、月亮、上升三要素和整体的元素、模式分布；再看行星落的星座和宫位、最紧的几个相位，' +
      '分性格、事业、感情、人际、成长课题几方面；有逆行、合相集中的宫位、四宫或空宫的特点也说一说。'
    : overlay.kind === 'synastry'
      ? '请解读这两个人的合盘：对方的行星落在这张盘的哪些宫、形成的主要相位，说两人在哪些方面合得来、哪些地方容易摩擦，给相处的建议。' + (chart.moonRange || overlay.partner?.moonRange ? '至少有一方时辰不详：没有给出的上升、宫位和月亮相位不要提。' : '')
      : `请结合本命盘解读这段${overlay.kind === 'transit' ? '行运' : '推运'}：最紧的几个相位和落宫说明这段时间的主题是什么，哪些方面顺、哪些要留意，给几条建议。本命盘只简要带过。${chart.moonRange ? '出生时辰不详，没有宫位和上升，不要提。' : ''}`
  return ['这是一张西洋占星的星盘（回归黄道）：', '', starChartText(chart, settings, overlay), '', ask].join('\n')
}

/** The first message for a 七政四余 chart */
export function qizhengPrompt(chart: QizhengChart, schools: QizhengSchoolSettings, now = new Date()): string {
  return [
    '这是一张七政四余命盘（按出生时刻的真实星空排，二十八宿用赤道宿度）：',
    '',
    qizhengText(chart, schools, now),
    '',
    chart.moonDay
      ? '请解读这张盘：出生时辰不详，命宫、十二宫和大限排不出，不要提，也不要猜时辰。先看日躔（太阳所在的宿）和月离（可能跨两宿的，两种都说），再看五星各自所在的宿和次与它本身五行的生克，有逆行的说一说；' +
        '再看四余所在的宿，最后看现在天上的七政四余走到哪里，给出这几年的建议，并用一句话说明补上时辰还能看出什么。依流派推算的（如紫炁）只作参考。'
      : '请解读这张盘：先看命宫所在的次、命度所在的宿和守命的星曜，说性格和整体格局；再看日躔、月离（太阳、太阴所在的宿），' +
      '五星各自所在的宿和次与它本身五行的生克（入庙、得地还是受克），有逆行的说一说；四余落在哪些宫、和七政同宫或对照的关系；' +
      '然后分财帛、官禄、夫妻、迁移、疾厄几宫看；最后看当前大限所在的宫和宫内的星，以及流年（现在天上的七政四余）落在命宫、大限宫的情况，给出这几年的建议。' +
      '盘里没有列出的（命主、度主、神煞等）如果要用，说明是按哪一家的古法推的；' +
      '依流派推算的（如紫炁）只作参考。',
  ].join('\n')
}
