// What AI 解读 asks: the chart as ChroniQ cast it (lib/chartText), written out in full so the model
// reads it rather than casting it again (which models get wrong), and what to write about it. One
// system prompt for every page; each page's chart and request go in the first message. Where a page
// asks about this year or this day, the 流年 (流月, 流日) are worked out here too and handed over, so
// the model never has to cast them itself.

import { SolarDay } from 'tyme4ts'
import { baziReading } from '../lib/baziReading'
import type { BaziChart, BaziInput } from '../lib/bazi'
import type { Overlay, StarChart } from '../lib/astrology'
import { almanacText, baziText, fortuneText, qizhengText, starChartText, ziweiHoroscopeText, ziweiText } from '../lib/chartText'
import { DEFAULT_SCHOOLS, type SchoolSettings } from '../lib/schools'
import type { QizhengChart } from '../lib/qizheng'
import type { QizhengSchoolSettings } from '../lib/qizhengSchools'
import type { StarSettings } from '../lib/starPrefs'
import { buildHoroscope, type ZiweiChart } from '../lib/ziwei'
import type { ZiweiSchoolSettings } from '../lib/ziweiSchools'
import type { ZiweiPattern } from '../lib/ziweiPatterns'

export type AiLang = 'zh' | 'en'

export function systemPrompt(lang: AiLang): string {
  return [
    '你是一位精通子平八字、紫微斗数、七政四余、传统黄历、西洋占星和《周易》的研究者，替使用 ChroniQ（星曆）的人解读他们排好的盘或起好的卦。',
    '盘已经由程序按所选流派排好，数据以给你的为准：不要自己重新排盘，不要改动干支、星曜、四化、大运的年份、行星的星座度数和宫位、七政四余所在的宿和度数，引用时照抄。卦也一样：不要重新起卦，不要改动本卦、之卦和变爻，经文照给出的原文引用。',
    '解读要具体，指出依据（哪一柱、哪个十神、哪颗星在哪一宫、哪个格局或相位），把术语用一句话讲明白；好的和需要留意的都说，语气温和、给出能做的建议。',
    '不渲染宿命和灾祸，不预言具体的生死、疾病、官司；健康和钱财的事只说倾向，提醒以现实为准。命理是传统文化的参考，不是定论。',
    '用 Markdown：小标题（##）分段，要点用短列表，不要表格。',
    lang === 'en'
      ? 'Write in English. Keep the Chinese terms (干支, 十神, 星曜, 宫位, 格局 names) in Chinese, each with a short English gloss the first time.'
      : '用简体中文回答。',
  ].join('\n')
}

const solarOf = (now: Date) => SolarDay.fromYmd(now.getFullYear(), now.getMonth() + 1, now.getDate())

/** The 干支 year a moment falls in, as 八字 counts it: from 立春, so early February before it is still last year */
export function baziYearOf(now: Date): number {
  return solarOf(now).getSixtyCycleDay().getSixtyCycleMonth().getSixtyCycleYear().getYear()
}

/** The lunar year a moment falls in, as 紫微 counts it: from 正月初一 */
export function lunarYearOf(now: Date): number {
  return solarOf(now).getLunarDay().getLunarMonth().getLunarYear().getYear()
}

/** What to say when asked about a year (or day) the data does not cover */
const onlyThis = (what: string) => `上面只给了${what}的数据；如果问到别的年份或日子，直接说明这里没有那段时间的数据，请在页面上换到那个时间再问，不要自己推算。`

/** The first message for a 八字 chart: the chart in full, its reading, the 岁运 of the year now
 *  (its 大运, 流年 and twelve 流月, with all they 刑冲合会), and what to write */
export function baziPrompt(chart: BaziChart, schools: SchoolSettings = DEFAULT_SCHOOLS, now = new Date()): string {
  const year = baziYearOf(now)
  return [
    '这是一张八字命盘：',
    '',
    baziText(chart, baziReading(chart, year)),
    '',
    `这是程序算好的 ${year} 年岁运（流年从立春算起）：`,
    '',
    fortuneText(chart, { year }, schools),
    '',
    `请解读这张盘：先总论日主强弱、格局和喜用神的取法（说明理由），再分性格、事业、财运、感情、健康几方面；` +
      `最后照上面「岁运」一段看当前大运和 ${year} 年流年：流年干支对日主的十神、和原局的刑冲合会都以给出的为准，照抄引用，不要自己再排；` +
      `再从十二流月里挑出值得把握和需要留意的月份，给出这几年的建议。`,
    onlyThis(` ${year} 年（立春到下一个立春）`),
  ].join('\n')
}

/** The first message for a 紫微 chart: the chart, its 格局, and the 运限 of the lunar year now (its 大限 and 流年) */
export function ziweiPrompt(
  chart: ZiweiChart,
  patterns: ZiweiPattern[],
  input: BaziInput,
  schools: ZiweiSchoolSettings,
  now = new Date(),
): string {
  const year = lunarYearOf(now)
  // A year's 运限 read from the middle of its lunar year, past 正月 and 立春 alike (as the skill does)
  const layers = buildHoroscope(input, schools, { year, month: 6, day: 1, hour: 0 })
  return [
    '这是一张紫微斗数命盘：',
    '',
    ziweiText(chart, patterns),
    '',
    `这是程序算好的农历 ${year} 年运限（流年从正月初一算起）：`,
    '',
    ziweiHoroscopeText(chart, { decadal: layers.decadal, yearly: layers.yearly }, year),
    '',
    `请解读这张盘：先看命宫、身宫和三方四正的主星组合，说性格和格局（盘里列出的格局要逐个说成不成、强不强）；` +
      `再看财帛、官禄、夫妻、迁移、疾厄几宫；生年四化和宫干飞化里值得注意的说一说；` +
      `最后照上面「运限」一段看现在所在的大限和 ${year} 年流年：大限、流年命宫落在本命哪一宫、各自的四化落在哪里、流耀，都以给出的为准，不要自己再推，给出建议。`,
    onlyThis(`农历 ${year} 年`),
  ].join('\n')
}

/** The first message for a day: its 黄历, and the reader's 八字 when one is chosen, with the day's
 *  岁运 against it (大运, 流年, 流月, 流日 and all they 刑冲合会) */
export function dayPrompt(
  year: number,
  month: number,
  day: number,
  chart?: { name: string; bazi: BaziChart; schools?: SchoolSettings; notes: string[] },
  /** The day by the Western reckoning (程序算的): signs, retrogrades, aspects */
  western: string[] = [],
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
    lines.push(
      '',
      '请结合当天的干支、宜忌、值神、星宿，和这张八字：大运、流年、流月、流日对日主是什么十神，和原局有什么刑冲合会，' +
        '都照上面「岁运」一段引用，不要自己再排；' +
        `说说这一天对「${chart.name}」来说整体怎么样、适合做什么、要留意什么，最后给两三条具体的建议。不用重复列出整份黄历。`,
    )
  } else {
    lines.push(
      '',
      '请用平实的话讲讲这一天：干支和节气的意思，宜忌里挑最值得说的几样解释为什么宜、为什么忌，值神和星宿的寓意，最后给两三条这一天的建议。不用重复列出整份黄历。',
    )
  }
  return lines.join('\n')
}

/** Everything in one piece, to paste into a chat with an AI that has no API here (a subscription) */
export function promptForPasting(system: string, first: string): string {
  return `${system}\n\n---\n\n${first}`
}

/** The first message for a 星盘, with the 行运, 推运 or 合盘 shown over it if any */
export function starPrompt(chart: StarChart, settings: StarSettings, overlay?: Overlay | null): string {
  const ask = !overlay
    ? '请解读这张本命盘：先说太阳、月亮、上升三要素和整体的元素、模式分布；再看行星落的星座和宫位、最紧的几个相位，' +
      '分性格、事业、感情、人际、成长课题几方面；有逆行、合相集中的宫位、四宫或空宫的特点也说一说。'
    : overlay.kind === 'synastry'
      ? '请解读这两个人的合盘：对方的行星落在这张盘的哪些宫、形成的主要相位，说两人在哪些方面合得来、哪些地方容易摩擦，给相处的建议。'
      : `请结合本命盘解读这段${overlay.kind === 'transit' ? '行运' : '推运'}：最紧的几个相位和落宫说明这段时间的主题是什么，哪些方面顺、哪些要留意，给几条建议。本命盘只简要带过。`
  return ['这是一张西洋占星的星盘（回归黄道）：', '', starChartText(chart, settings, overlay), '', ask].join('\n')
}

/** The first message for a 七政四余 chart */
export function qizhengPrompt(chart: QizhengChart, schools: QizhengSchoolSettings, now = new Date()): string {
  return [
    '这是一张七政四余命盘（按出生时刻的真实星空排，二十八宿用赤道宿度）：',
    '',
    qizhengText(chart, schools, now),
    '',
    '请解读这张盘：先看命宫所在的次、命度所在的宿和守命的星曜，说性格和整体格局；再看日躔、月离（太阳、太阴所在的宿），' +
      '五星各自所在的宿和次与它本身五行的生克（入庙、得地还是受克），有逆行的说一说；四余落在哪些宫、和七政同宫或对照的关系；' +
      '然后分财帛、官禄、夫妻、迁移、疾厄几宫看；最后看当前大限所在的宫和宫内的星，以及流年（现在天上的七政四余）落在命宫、大限宫的情况，给出这几年的建议。' +
      '盘里没有列出的（命主、度主、神煞等）如果要用，说明是按哪一家的古法推的；' +
      '依流派推算的（如紫炁）只作参考。',
  ].join('\n')
}
