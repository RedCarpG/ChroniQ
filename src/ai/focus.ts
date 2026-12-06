// What an AI 解读 is asked about: a 方面 (整体, 事业 …) and a time (本命, a year, a month, a day),
// chosen in the panel or read off the question the reader types ("明年换工作", "下周三签合同",
// "2028 年财运"). Rules only, no model: relative times count from today.
import { ASPECTS, type Aspect } from '../lib/aspects'
import type { StepWhen } from '../lib/baziSteps'
import { matterOf, type RangeWhen, type Ymd } from '../lib/pickDays'

/** No particular time (natal: the chart itself, with the year now, as the whole reading has it), a
 *  year, a month or a day, the same shape the 分步推演 in src/lib takes; or, on 今日, a stretch of days
 *  to pick from (择日, lib/pickDays) */
export type AiWhen = StepWhen | RangeWhen

export interface AiFocus {
  aspect: Aspect
  when: AiWhen
}

export const NATAL: AiWhen = { kind: 'natal' }

/** The time a 分步推演 reads: a stretch of days (择日, read by lib/pickDays instead) as its first day */
export const stepWhen = (w: AiWhen): StepWhen => (w.kind === 'range' ? { kind: 'day', ...w.from } : w)

export const sameWhen = (a: AiWhen, b: AiWhen) => JSON.stringify(a) === JSON.stringify(b)

/** A time as words, for the prompt (公历) */
export function whenText(when: AiWhen): string {
  switch (when.kind) {
    case 'natal':
      return '本命（不限时间）'
    case 'year':
      return `${when.year} 年`
    case 'month':
      return `${when.year} 年 ${when.month} 月`
    case 'day':
      return `${when.year} 年 ${when.month} 月 ${when.day} 日`
    case 'range':
      return `${when.from.year} 年 ${when.from.month} 月 ${when.from.day} 日到 ${when.to.year} 年 ${when.to.month} 月 ${when.to.day} 日${when.matter ? `（${when.matter}）` : ''}`
  }
}

// ---- Reading a question ----

const ASPECT_WORDS: [Exclude<Aspect, '整体'>, RegExp][] = [
  ['事业', /事业|工作|换工|跳槽|辞职|离职|职业|职场|升职|升迁|晋升|上司|老板|领导|同事|面试|求职|找工|入职|创业|合同|签约|合作|生意|项目|career|job|work|promotion|business|contract/i],
  ['财运', /财|钱|收入|投资|理财|股票|基金|赚|存款|涨薪|加薪|买房|money|wealth|financ|income|invest/i],
  ['感情', /感情|恋爱|婚|对象|桃花|姻缘|伴侣|男朋友|女朋友|男友|女友|老公|老婆|丈夫|妻子|分手|复合|脱单|相亲|配偶|love|relationship|marri|romance|partner|dating/i],
  ['健康', /健康|身体|生病|疾病|病|手术|养生|睡眠|体检|health|illness|sick|surgery/i],
  ['学业', /学业|考试|考研|考公|读书|学习|升学|留学|高考|中考|论文|证书|考证|毕业|study|exam|school|universit|degree/i],
]

/** The 方面 a question is about: the one named first, if any */
export function aspectOf(text: string): Exclude<Aspect, '整体'> | undefined {
  let best: { aspect: Exclude<Aspect, '整体'>; at: number } | undefined
  for (const [aspect, re] of ASPECT_WORDS) {
    const m = re.exec(text)
    if (m && (!best || m.index < best.at)) best = { aspect, at: m.index }
  }
  return best?.aspect
}

const CN_DIGIT: Record<string, number> = { 〇: 0, 零: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 }
/** 一 … 三十一 (and plain digits) as a number */
function num(text: string): number {
  if (/^\d+$/.test(text)) return Number(text)
  if (text === '十') return 10
  const [tens, ones] = text.includes('十') ? text.split('十') : ['', text]
  return (text.includes('十') ? (tens ? CN_DIGIT[tens] : 1) * 10 : 0) + (ones ? (CN_DIGIT[ones] ?? NaN) : 0)
}
const N = '(\\d{1,2}|[一二三四五六七八九十]{1,3})'
const WEEKDAY: Record<string, number> = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 日: 7, 天: 7 }
const EN_MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const EN_WEEKDAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']

const valid = (y: number, m: number, d: number) => {
  const t = new Date(y, m - 1, d)
  return m >= 1 && m <= 12 && t.getFullYear() === y && t.getMonth() === m - 1 && t.getDate() === d
}
const dayOf = (t: Date): AiWhen => ({ kind: 'day', year: t.getFullYear(), month: t.getMonth() + 1, day: t.getDate() })
const plusDays = (now: Date, n: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + n)
const plusMonths = (now: Date, n: number): AiWhen => {
  const t = new Date(now.getFullYear(), now.getMonth() + n, 1)
  return { kind: 'month', year: t.getFullYear(), month: t.getMonth() + 1 }
}
/** A month and day with no year: this year's, or next year's if this year's is more than two months gone */
const nearestYear = (now: Date, month: number, day = 1) => {
  const y = now.getFullYear()
  return new Date(y, month - 1, day).getTime() < plusDays(now, -61).getTime() ? y + 1 : y
}
/** Monday-first weeks, as Chinese 周 count: 下周三 from a Saturday is four days on */
const weekday = (now: Date, wd: number, weeks: number | null) => {
  const today = ((now.getDay() + 6) % 7) + 1
  if (weeks === null) return plusDays(now, (wd - today + 7) % 7)
  return plusDays(now, weeks * 7 + wd - today)
}

/**
 * The time a question asks about, counted from `now`; undefined if it names none. `thisYear` is the
 * year 今年 means on the page (the 干支 year from 立春 for 八字, the lunar year for 紫微), the
 * calendar year if not given.
 */
export function whenOf(text: string, now: Date, thisYear = now.getFullYear()): AiWhen | undefined {
  const s = text.replace(/\s+/g, ' ')
  let m: RegExpExecArray | null
  // A full date: 2026-12-09, 2026/12/9, 2026年12月9日
  if ((m = /(\d{4})\s*[-/.年]\s*(\d{1,2})\s*[-/.月]\s*(\d{1,2})\s*[日号]?/.exec(s)) && valid(+m[1], +m[2], +m[3]))
    return { kind: 'day', year: +m[1], month: +m[2], day: +m[3] }
  // A month of a year: 2027年3月, 2027-03
  if ((m = /(\d{4})\s*[-/年]\s*(\d{1,2})\s*月?(?![\d日号])/.exec(s)) && +m[2] >= 1 && +m[2] <= 12)
    return { kind: 'month', year: +m[1], month: +m[2] }
  // Relative days
  const rel: [RegExp, number][] = [[/大后天/, 3], [/后天/, 2], [/明天|明日|tomorrow/i, 1], [/今天|今日|today/i, 0], [/昨天|yesterday/i, -1]]
  for (const [re, n] of rel) if (re.test(s)) return dayOf(plusDays(now, n))
  // 下周三, 这周五, 下下周一, 周六, 星期天, next Wednesday
  if ((m = /(下下|下|这|本|上)?(?:个)?(?:周|星期|礼拜)([一二三四五六日天])/.exec(s))) {
    const weeks = m[1] === '下下' ? 2 : m[1] === '下' ? 1 : m[1] === '上' ? -1 : m[1] ? 0 : null
    return dayOf(weekday(now, WEEKDAY[m[2]], weeks))
  }
  if ((m = /\b(next|this)?\s*(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i.exec(s))) {
    const wd = EN_WEEKDAYS.indexOf(m[2].toLowerCase()) + 1
    return dayOf(weekday(now, wd, m[1]?.toLowerCase() === 'next' ? 1 : m[1] ? 0 : null))
  }
  // A month and day: 12月9日, 十二月九号, 12/9, Dec 9, 9 December
  if ((m = new RegExp(`${N}\\s*月\\s*${N}\\s*[日号]`).exec(s))) {
    const [mo, d] = [num(m[1]), num(m[2])]
    const y = nearestYear(now, mo, d)
    if (valid(y, mo, d)) return { kind: 'day', year: y, month: mo, day: d }
  }
  if ((m = /\b(\d{1,2})\/(\d{1,2})\b/.exec(s))) {
    const [mo, d] = [+m[1], +m[2]]
    const y = nearestYear(now, mo, d)
    if (valid(y, mo, d)) return { kind: 'day', year: y, month: mo, day: d }
  }
  const en = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?\b|\b(\d{1,2})(?:st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/i.exec(s)
  if (en) {
    const mo = EN_MONTHS.indexOf((en[1] ?? en[4]).toLowerCase()) + 1
    const d = +(en[2] ?? en[3])
    const y = nearestYear(now, mo, d)
    if (valid(y, mo, d)) return { kind: 'day', year: y, month: mo, day: d }
  }
  // Relative months
  if (/下下(个)?月/.test(s)) return plusMonths(now, 2)
  if (/下(个)?月|next month/i.test(s)) return plusMonths(now, 1)
  if (/这(个)?月|本月|this month/i.test(s)) return plusMonths(now, 0)
  if (/上(个)?月|last month/i.test(s)) return plusMonths(now, -1)
  // A month alone: 3月, 三月份 (not 3个月)
  if ((m = new RegExp(`(?<![\\d个])${N}\\s*月份?(?![\\d一二三四五六七八九十日号])`).exec(s))) {
    const mo = num(m[1])
    if (mo >= 1 && mo <= 12) return { kind: 'month', year: nearestYear(now, mo, 28), month: mo }
  }
  // Years
  const years: [RegExp, number][] = [
    [/大后年/, 3], [/后年/, 2], [/明年|来年|next year/i, 1], [/今年|本年|this year/i, 0], [/去年|last year/i, -1], [/前年/, -2],
  ]
  for (const [re, n] of years) if (re.test(s)) return { kind: 'year', year: thisYear + n }
  if ((m = /(?<!\d)(19\d{2}|20\d{2}|21\d{2})(?!\d)\s*年?/.exec(s))) return { kind: 'year', year: +m[1] }
  return undefined
}

// ---- Stretches of days (择日) ----

const ymd = (t: Date): Ymd => ({ year: t.getFullYear(), month: t.getMonth() + 1, day: t.getDate() })
/** Asks which day: 哪天, 哪几天, 什么时候, 几号, 挑日子 … */
const PICK = /哪[一几]?天|哪几号|哪个日子|什么时候|几号|日子|择日|挑[个一]?[天日]|选[个一]?[天日]|which days?|what day|best days?|good days?|when should/i

/** The Monday of the week `now` is in, `weeks` on */
const monday = (now: Date, weeks: number) => plusDays(now, weeks * 7 - ((now.getDay() + 6) % 7))

/**
 * The stretch of days a question names, counted from `now` (lib/pickDays RangeWhen, its matter read
 * too): 这周, 下周, (下)周末, 这个月, 下个月, 接下来 N 天, 这几天, 12月10日到20日, 10号到20号 …;
 * undefined if it names none. A range may run past today; pickDays leaves the days already over out.
 */
export function rangeOf(text: string, now: Date): RangeWhen | undefined {
  const s = text.replace(/\s+/g, ' ')
  const matter = matterOf(s)
  const out = (from: Date, to: Date): RangeWhen => ({ kind: 'range', from: ymd(from), to: ymd(to), ...(matter ? { matter } : {}) })
  let m: RegExpExecArray | null
  // 12月10日到20日, 12月10日至12月20日, 十二月十号到二十号
  const to = '(?:到|至|~|～|-|—|–)'
  if ((m = new RegExp(`${N}\\s*月\\s*${N}\\s*[日号]?\\s*${to}\\s*(?:${N}\\s*月\\s*)?${N}\\s*[日号]`).exec(s))) {
    const [m1, d1] = [num(m[1]), num(m[2])]
    const m2 = m[3] ? num(m[3]) : m1
    const d2 = num(m[4])
    const y1 = nearestYear(now, m1, d1)
    const y2 = m2 < m1 ? y1 + 1 : y1
    if (valid(y1, m1, d1) && valid(y2, m2, d2)) return out(new Date(y1, m1 - 1, d1), new Date(y2, m2 - 1, d2))
  }
  // 12/10-12/20
  if ((m = /\b(\d{1,2})\/(\d{1,2})\s*(?:到|至|-|~|–)\s*(\d{1,2})\/(\d{1,2})\b/.exec(s))) {
    const y1 = nearestYear(now, +m[1], +m[2])
    const y2 = +m[3] < +m[1] ? y1 + 1 : y1
    if (valid(y1, +m[1], +m[2]) && valid(y2, +m[3], +m[4])) return out(new Date(y1, +m[1] - 1, +m[2]), new Date(y2, +m[3] - 1, +m[4]))
  }
  // 10号到20号 (this month, or next if those days are past)
  if ((m = new RegExp(`(?<![月\\d])${N}\\s*[日号]\\s*${to}\\s*${N}\\s*[日号]`).exec(s))) {
    const [d1, d2] = [num(m[1]), num(m[2])]
    let first = new Date(now.getFullYear(), now.getMonth(), d1)
    if (new Date(now.getFullYear(), now.getMonth(), d2).getTime() < plusDays(now, 0).getTime()) first = new Date(now.getFullYear(), now.getMonth() + 1, d1)
    const last = new Date(first.getFullYear(), first.getMonth() + (d2 < d1 ? 1 : 0), d2)
    if (first.getDate() === d1 && last.getDate() === d2) return out(first, last)
  }
  // 接下来 7 天, 未来十天, 最近 5 天, 这 3 天, next 10 days
  if ((m = new RegExp(`(?:接下来|未来|最近|往后|之后|这)\\s*的?\\s*${N}\\s*(?:天|日)`).exec(s)) || (m = /\bnext\s+(\d{1,2})\s+days\b/i.exec(s))) {
    const n = num(m[1])
    if (n >= 1) return out(plusDays(now, 0), plusDays(now, n - 1))
  }
  // 下周末, (这)周末, this / next weekend
  if (/下(个)?(周末|礼拜六日)|next weekend/i.test(s)) return out(plusDays(monday(now, 1), 5), plusDays(monday(now, 1), 6))
  if (/周末|礼拜六日|weekend/i.test(s)) return out(plusDays(monday(now, 0), 5), plusDays(monday(now, 0), 6))
  // 下下周, 下周, 这周 (when no weekday follows: 下周三 is a day)
  if (/下下(个)?(周|星期|礼拜)(?![一二三四五六日天])/.test(s)) return out(monday(now, 2), plusDays(monday(now, 2), 6))
  if (/下(个)?(周|星期|礼拜)(?![一二三四五六日天])|next week/i.test(s)) return out(monday(now, 1), plusDays(monday(now, 1), 6))
  // 这周 from a Friday on, with two days or fewer left in it: to the end of next week
  if (/(这|本)(个)?(周|星期|礼拜)(?![一二三四五六日天])|this week/i.test(s))
    return out(plusDays(now, 0), plusDays(monday(now, (now.getDay() + 6) % 7 >= 4 ? 1 : 0), 6))
  // 下个月, 这个月
  if (/下(个)?月|next month/i.test(s) && !/下下(个)?月/.test(s)) return out(new Date(now.getFullYear(), now.getMonth() + 1, 1), new Date(now.getFullYear(), now.getMonth() + 2, 0))
  if (/这(个)?月|本月|this month/i.test(s)) return out(plusDays(now, 0), new Date(now.getFullYear(), now.getMonth() + 1, 0))
  // 这几天, 最近, 近期, these days, soon
  if (/这几天|这两天|最近|近期|近几天|these days|this coming/i.test(s)) return out(plusDays(now, 0), plusDays(now, 6))
  return undefined
}

/** Whether a question asks to pick a day (哪天 …) */
export const asksWhichDay = (text: string) => PICK.test(text)

/** The stretch a 今日 question means: one it names, or, asked 哪天 with none named, the next 7 days */
export function pickRangeOf(text: string, now: Date): RangeWhen | undefined {
  const r = rangeOf(text, now)
  if (r) return r
  if (!asksWhichDay(text)) return undefined
  const matter = matterOf(text)
  const named = whenOf(text, now)
  // 「3月哪天」: that month
  if (named?.kind === 'month')
    return { kind: 'range', from: { year: named.year, month: named.month, day: 1 }, to: ymd(new Date(named.year, named.month, 0)), ...(matter ? { matter } : {}) }
  if (named) return undefined
  return { kind: 'range', from: ymd(plusDays(now, 0)), to: ymd(plusDays(now, 6)), ...(matter ? { matter } : {}) }
}

/** What a question asks about, as far as the rules can tell; `ranges` (今日): a stretch of days too */
export function readQuestion(text: string, now: Date, thisYear?: number, ranges = false): { aspect?: Exclude<Aspect, '整体'>; when?: AiWhen } {
  const range = ranges ? pickRangeOf(text, now) : undefined
  return { aspect: aspectOf(text), when: range ?? whenOf(text, now, thisYear) }
}

export { ASPECTS }
