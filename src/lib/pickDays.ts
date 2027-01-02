// 择日: which days of a stretch (this week, next month, 12月10日到20日 …) suit a matter (签约, 搬家 …),
// worked out by rule (docs/rfc/RFC-ai-steps.md §13): each day from today on is scored by its 流日 layer
// against a chart (baziSteps), the 黄历's 宜忌 for the matter, whether the day clashes the chart's day
// or year branch, and the day's 值神; the best two or three and the one or two to avoid are picked,
// each with its reasons. Shared by the web's 今日 page and the skill's `chart.mjs pick-days`; the AI
// only writes why, and the program checks it names no other day (checkPickedDays).
import { SolarDay } from 'tyme4ts'
import type { Aspect } from './aspects'
import type { BaziChart } from './bazi'
import { baziSteps } from './baziSteps'
import { buildDayDetail } from './calendar'
import { DEFAULT_SCHOOLS, type SchoolSettings } from './schools'
import { round2, type Verdict } from './steps'
import type { CheckResult } from './reading/verify'

export interface Ymd {
  year: number
  month: number
  day: number
}

/** What a 择日 is for, as the 黄历 names its 宜忌 */
export type Matter = '签约' | '开业' | '面试' | '求财' | '置产' | '出行' | '搬家' | '装修' | '表白' | '结婚' | '看病' | '考试'

/** A stretch of days asked about, and the matter if one is named (src/ai/focus.ts AiWhen) */
export interface RangeWhen {
  kind: 'range'
  from: Ymd
  to: Ymd
  matter?: Matter
}

/** Each matter: how a question names it, the 黄历 activities that answer it, the 方面 it is read in */
export const MATTERS: Record<Matter, { words: RegExp; acts: string[]; aspect: Aspect }> = {
  签约: { words: /签约|签合同|合同|立约|签字|contract|sign/i, acts: ['立券', '交易'], aspect: '事业' },
  开业: { words: /开业|开张|开店|开市|开工|open(?:ing)? (?:a )?(?:shop|store|business)/i, acts: ['开市', '挂匾', '纳财'], aspect: '事业' },
  面试: { words: /面试|求职|入职|上任|报到|interview|start(?:ing)? (?:a |the )?(?:new )?job/i, acts: ['赴任', '出行', '会亲友'], aspect: '事业' },
  求财: { words: /投资|理财|收账|讨债|求财|进货|invest/i, acts: ['纳财', '交易'], aspect: '财运' },
  置产: { words: /买房|买车|置业|置产|购房|buy(?:ing)? (?:a )?(?:house|home|flat|car)/i, acts: ['置产', '交易'], aspect: '财运' },
  出行: { words: /出行|出门|旅行|旅游|出差|远行|出发|travel|trip|journey/i, acts: ['出行'], aspect: '整体' },
  搬家: { words: /搬家|乔迁|入住新|入宅|搬进|搬新家|move house|moving|move in/i, acts: ['移徙', '入宅'], aspect: '整体' },
  装修: { words: /装修|动工|动土|开工装|翻修|renovat/i, acts: ['修造', '动土'], aspect: '整体' },
  表白: { words: /表白|约会|告白|见家长|相亲|求婚|confess|date|propos/i, acts: ['会亲友', '纳采', '订盟'], aspect: '感情' },
  结婚: { words: /结婚|领证|婚礼|订婚|办酒|嫁娶|marr|wedding/i, acts: ['嫁娶', '订盟', '纳采'], aspect: '感情' },
  看病: { words: /看病|手术|求医|体检|就医|治疗|doctor|surgery|check-?up/i, acts: ['求医', '治病', '针灸'], aspect: '健康' },
  考试: { words: /考试|入学|报名|上课|开学|面考|exam|enrol/i, acts: ['入学', '习艺'], aspect: '学业' },
}

export const MATTER_NAMES = Object.keys(MATTERS) as Matter[]

/** The matter a question names, the first named */
export function matterOf(text: string): Matter | undefined {
  let best: { m: Matter; at: number } | undefined
  for (const m of MATTER_NAMES) {
    const at = text.search(MATTERS[m].words)
    if (at >= 0 && (!best || at < best.at)) best = { m, at }
  }
  return best?.m
}

/** The most days a 择日 looks at */
export const MAX_RANGE_DAYS = 31

const utc = (d: Ymd) => Date.UTC(d.year, d.month - 1, d.day)
export const ymdOf = (d: Ymd) => `${d.year}-${String(d.month).padStart(2, '0')}-${String(d.day).padStart(2, '0')}`
/** Days from `a` to `b`, both counted */
export const rangeDays = (r: { from: Ymd; to: Ymd }) => Math.round((utc(r.to) - utc(r.from)) / 86400_000) + 1
const plus = (d: Ymd, n: number): Ymd => {
  const t = new Date(utc(d) + n * 86400_000)
  return { year: t.getUTCFullYear(), month: t.getUTCMonth() + 1, day: t.getUTCDate() }
}

const WEEK = '日一二三四五六'
/** 「12月8日（周二）」 */
export const dayLabel = (d: Ymd) => `${d.month}月${d.day}日（周${WEEK[new Date(utc(d)).getUTCDay()]}）`
const md = (d: Ymd) => `${d.month}月${d.day}日`

/** 黄道 值神; the other six are 黑道 */
const YELLOW = ['青龙', '明堂', '金匮', '天德', '玉堂', '司命']
const CLASH = (a: string, b: string) => ['子午', '丑未', '寅申', '卯酉', '辰戌', '巳亥'].some((p) => (p[0] === a && p[1] === b) || (p[0] === b && p[1] === a))
const STEM_CLASH = (a: string, b: string) => ['甲庚', '乙辛', '丙壬', '丁癸'].some((p) => (p[0] === a && p[1] === b) || (p[0] === b && p[1] === a))

/** Past the first, a best day must score above this (the 阻力 band starts here) */
const WEAK = -0.5

/** How much each part counts, by what is known (RFC §13.2) */
export const PICK_WEIGHTS = {
  chartMatter: { chart: 0.45, almanac: 0.35, clash: 0.15, star: 0.05 },
  chartOnly: { chart: 0.6, almanac: 0, clash: 0.2, star: 0.2 },
  matterOnly: { chart: 0, almanac: 0.7, clash: 0, star: 0.3 },
  neither: { chart: 0, almanac: 0, clash: 0, star: 1 },
} as const

export interface DayPick {
  date: Ymd
  ganzhi: string
  score: number
  /** Each part, −1…1 */
  parts: { chart?: number; almanac?: number; clash?: number; star: number }
  /** The 流日 layer's 方向, with a chart */
  verdict?: Verdict
  /** In words, the strongest first */
  reasons: string[]
  /** May be among the best: the matter is not in its 忌, it clashes no 日支, it is not 诸事不宜 */
  eligible: boolean
  /** Why it may not, in words */
  excluded?: string
}

export interface PickResult {
  /** As asked */
  asked: { from: Ymd; to: Ymd }
  /** From today on */
  from: Ymd
  to: Ymd
  /** Days of the range already over, left out */
  skipped: number
  matter?: Matter
  aspect: Aspect
  /** Scored with a chart */
  withChart: boolean
  /** The 本命 in a line (喜忌), with a chart */
  natal?: string
  /** Every day from today on, by date */
  days: DayPick[]
  best: DayPick[]
  avoid: DayPick[]
  /** 'long': more than MAX_RANGE_DAYS; 'past': all over */
  problem?: 'long' | 'past'
}

export interface PickOptions {
  chart?: BaziChart
  schools?: SchoolSettings
  /** The 方面 chosen, if not the matter's */
  aspect?: Aspect
  /** Where 「already over」 counts from */
  today: Ymd
}

/** One day scored */
function scoreDay(d: Ymd, matter: Matter | undefined, aspect: Aspect, opts: PickOptions): DayPick {
  const solar = SolarDay.fromYmd(d.year, d.month, d.day)
  const al = buildDayDetail(solar)
  const ganzhi = solar.getSixtyCycleDay().getSixtyCycle().getName()
  const reasons: string[] = []
  const parts: DayPick['parts'] = { star: YELLOW.includes(al.twelveStar) ? 1 : -1 }
  const out: string[] = []
  let verdict: Verdict | undefined

  if (opts.chart) {
    const s = baziSteps(opts.chart, { kind: 'day', ...d }, aspect, opts.schools ?? DEFAULT_SCHOOLS)
    const l = s.layers[s.layers.length - 1]
    parts.chart = l.score
    verdict = l.verdict
    const key = l.because.filter((b) => /[，：](帮|坏)|为喜|为忌/.test(b.text) && !b.text.startsWith('参考')).slice(0, 3)
    reasons.push(`流日${ganzhi}${l.verdict}（${key.map((b) => b.text).join('；') || '天干地支都看情况'}）`)
    const refs = l.because.filter((b) => b.text.startsWith('参考'))
    for (const r of refs) reasons.push(r.text)
    const [ds, db] = [opts.chart.pillars[2].stem.char, opts.chart.pillars[2].branch.char]
    const yb = opts.chart.pillars[0].branch.char
    if (CLASH(ganzhi[1], db)) {
      parts.clash = -1
      const c = `${STEM_CLASH(ganzhi[0], ds) ? '天克地冲日柱' : `冲日支${db}`}（日柱、夫妻宫受冲，择日要避开）`
      out.push(c)
      reasons.unshift(c)
    } else if (CLASH(ganzhi[1], yb)) {
      parts.clash = -0.5
      reasons.push(`冲年支${yb}（冲生肖）`)
    } else parts.clash = 0
  }

  const all = /诸事不宜/.test([...al.recommends, ...al.avoids].join())
  if (matter) {
    const acts = MATTERS[matter].acts
    const bad = acts.filter((a) => al.avoids.includes(a))
    const good = acts.filter((a) => al.recommends.includes(a))
    if (all) {
      parts.almanac = -1
      out.push('黄历诸事不宜')
      reasons.unshift('黄历诸事不宜')
    } else if (bad.length) {
      parts.almanac = -1
      out.push(`黄历忌${bad.join('、')}`)
      reasons.unshift(`黄历忌${bad.join('、')}`)
    } else if (good.length) {
      parts.almanac = 1
      reasons.unshift(`黄历宜${good.join('、')}`)
    } else if (al.recommends.includes('馀事勿取')) {
      parts.almanac = -0.5
      reasons.push(`黄历馀事勿取，没列${acts.join('、')}`)
    } else {
      parts.almanac = 0
      reasons.push(`黄历宜忌里没有${acts.join('、')}`)
    }
  } else if (all) {
    out.push('黄历诸事不宜')
    reasons.unshift('黄历诸事不宜')
  }
  reasons.push(`值神${al.twelveStar}（${parts.star > 0 ? '黄道' : '黑道'}）`)

  const w = opts.chart ? (matter ? PICK_WEIGHTS.chartMatter : PICK_WEIGHTS.chartOnly) : matter ? PICK_WEIGHTS.matterOnly : PICK_WEIGHTS.neither
  let score = w.chart * (parts.chart ?? 0) + w.almanac * (parts.almanac ?? 0) + w.clash * (parts.clash ?? 0) + w.star * parts.star
  if (!opts.chart && !matter && all) score -= 1
  return { date: d, ganzhi, score: round2(score), parts, verdict, reasons, eligible: !out.length, ...(out.length ? { excluded: out.join('、') } : {}) }
}

/**
 * The days of a range ranked for a matter: the best two or three and the one or two to avoid, each
 * with its reasons; days before `today` left out. A range over MAX_RANGE_DAYS, or wholly over, is
 * not scored (`problem`).
 */
export function pickDays(range: { from: Ymd; to: Ymd; matter?: Matter }, opts: PickOptions): PickResult {
  const matter = range.matter
  const aspect = opts.aspect && opts.aspect !== '整体' ? opts.aspect : matter ? MATTERS[matter].aspect : '整体'
  const [a, b] = utc(range.from) <= utc(range.to) ? [range.from, range.to] : [range.to, range.from]
  const from = utc(a) < utc(opts.today) ? opts.today : a
  const base: PickResult = { asked: { from: a, to: b }, from, to: b, skipped: 0, matter, aspect, withChart: !!opts.chart, days: [], best: [], avoid: [] }
  if (rangeDays({ from: a, to: b }) > MAX_RANGE_DAYS) return { ...base, problem: 'long' }
  if (utc(b) < utc(opts.today)) return { ...base, skipped: rangeDays({ from: a, to: b }), problem: 'past' }
  base.skipped = rangeDays({ from: a, to: from }) - 1
  if (opts.chart) {
    const s = baziSteps(opts.chart, { kind: 'natal' }, aspect, opts.schools ?? DEFAULT_SCHOOLS)
    const f = s.basis.favor
    base.natal = `日主${s.basis.dayMaster.char}${s.basis.dayMaster.element}${s.basis.strength.band}；喜 ${f.like.map((x) => x.element).join('、') || '无'}，忌 ${f.avoid.map((x) => x.element).join('、') || '无'}${s.hourUnknown ? '（时辰不详，只按三柱算）' : ''}`
  }
  const n = rangeDays({ from, to: b })
  const days = Array.from({ length: n }, (_, i) => scoreDay(plus(from, i), matter, aspect, opts))
  const ranked = [...days].sort((x, y) => y.score - x.score || utc(x.date) - utc(y.date))
  const nBest = n >= 5 ? 3 : n >= 2 ? 2 : 1
  const nAvoid = n >= 4 ? 2 : n >= 2 ? 1 : 0
  // A day down in the 阻力 band is picked as best only when it is the best there is
  const best = ranked.filter((d) => d.eligible).filter((d, i) => i === 0 || d.score > WEAK).slice(0, nBest)
  const avoid = [...ranked]
    .reverse()
    .filter((d) => !best.includes(d))
    .slice(0, nAvoid)
  const byDate = (xs: DayPick[]) => [...xs].sort((x, y) => utc(x.date) - utc(y.date))
  return { ...base, days, best: byDate(best), avoid: byDate(avoid) }
}

/** What checking an answer needs of a 择日: the picks and the range */
export type PickedDays = Pick<PickResult, 'asked' | 'from'> & { best: { date: Ymd }[]; avoid: { date: Ymd }[] }

/**
 * The picks of a 择日依据 as printed (pickDaysText, `chart.mjs pick-days`): for the skill's
 * `chart.mjs verify --layer 择日`, which gets the text, not the result. Undefined if it has none.
 */
export function pickedFromText(text: string): PickedDays | undefined {
  const range = text.match(/范围：(\d{4})年(\d{1,2})月(\d{1,2})日–(?:(\d{4})年)?(\d{1,2})月(\d{1,2})日/)
  const lead = text.match(/^结论：(?:较好的是 ([^；。\n]*)|这段日子里没有特别合适的)(?:；要避开 ([^。\n]*))?。/m)
  if (!range || !lead) return undefined
  const y = +range[1]
  const asked = { from: { year: y, month: +range[2], day: +range[3] }, to: { year: range[4] ? +range[4] : y, month: +range[5], day: +range[6] } }
  const start = text.match(/从 (\d{1,2})月(\d{1,2})日 起挑/)
  const days = (list?: string) =>
    (list ?? '')
      .split('、')
      .map((x) => x.match(/(\d{1,2})月(\d{1,2})日/))
      .filter((m): m is RegExpMatchArray => !!m)
      .map((m) => ({ date: { year: y, month: +m[1], day: +m[2] } }))
  return { asked, from: start ? { year: y, month: +start[1], day: +start[2] } : asked.from, best: days(lead[1]), avoid: days(lead[2]) }
}

/** The opening the AI copies: 「结论：较好的是 12月8日、12月10日；要避开 12月9日。」 */
export function pickLead(r: { best: { date: Ymd }[]; avoid: { date: Ymd }[] }): string {
  const good = r.best.length ? `较好的是 ${r.best.map((d) => md(d.date)).join('、')}` : '这段日子里没有特别合适的'
  return `结论：${good}${r.avoid.length ? `；要避开 ${r.avoid.map((d) => md(d.date)).join('、')}` : ''}。`
}

const pct = (x: number) => `${Math.round(x * 100)}%`
const fmt = (x: number) => (x < 0 ? `−${Math.abs(x).toFixed(2)}` : x.toFixed(2))

/** The range in words */
export const rangeText = (r: { from: Ymd; to: Ymd }) =>
  r.from.year === r.to.year ? `${r.from.year}年${md(r.from)}–${md(r.to)}` : `${r.from.year}年${md(r.from)}–${r.to.year}年${md(r.to)}`

/**
 * The 择日依据 in plain Chinese: the range, what each day was scored by, the picks with their reasons.
 * `others`: also every other day with its score (the skill prints them; the AI request leaves them out).
 */
export function pickDaysText(r: PickResult, others = false): string {
  const lines = ['择日依据（程序按规则算的；挑出的日子照此写，不要另挑，也不要写别的日子）：']
  lines.push(
    `范围：${rangeText(r.asked)}（${rangeDays(r.asked)} 天）${r.matter ? `；问的事：${r.matter}（黄历看 ${MATTERS[r.matter].acts.join('、')}）` : '；没说什么事'}${r.aspect !== '整体' ? `；方面：${r.aspect}` : ''}`,
  )
  if (r.problem === 'long') return [...lines, `范围超过 ${MAX_RANGE_DAYS} 天，没有挑：请缩小到一个月以内再问。`].join('\n')
  if (r.problem === 'past') return [...lines, '这段日子都已经过去了，不再挑。'].join('\n')
  if (r.skipped) lines.push(`已经过去的 ${r.skipped} 天不列，从 ${md(r.from)} 起挑。`)
  lines.push(r.natal ? `本命：${r.natal}。` : '没有选命盘：只按黄历挑，没有结合命盘。')
  const w = r.withChart ? (r.matter ? PICK_WEIGHTS.chartMatter : PICK_WEIGHTS.chartOnly) : r.matter ? PICK_WEIGHTS.matterOnly : PICK_WEIGHTS.neither
  lines.push(
    `打分：${[
      w.chart && `流日那层 ${pct(w.chart)}`,
      w.almanac && `黄历里这件事的宜忌 ${pct(w.almanac)}`,
      w.clash && `冲日主（冲日支、年支）${pct(w.clash)}`,
      `值神黄道黑道 ${pct(w.star)}`,
    ]
      .filter(Boolean)
      .join('、')}；这件事在当天「忌」里的、冲日支的、诸事不宜的不挑作较好。`,
  )
  lines.push(pickLead(r))
  if (r.best.length && r.best.every((d) => d.score < 0)) lines.push('这段日子整体偏弱，挑出的只是相对较好的几天，写的时候照实说。')
  const one = (d: DayPick) => `  ${dayLabel(d.date)} ${d.ganzhi}日，分 ${fmt(d.score)}：${d.reasons.join('；')}`
  lines.push('较好：', ...(r.best.length ? r.best.map(one) : ['  （没有：每一天不是这件事忌，就是冲日支）']))
  if (r.avoid.length) lines.push('要避开：', ...r.avoid.map(one))
  if (others) {
    const rest = r.days.filter((d) => !r.best.includes(d) && !r.avoid.includes(d))
    const why = (d: DayPick) => (d.excluded ? `（不挑：${d.excluded}）` : '')
    if (rest.length) lines.push(`其余日子：${rest.map((d) => `${md(d.date)} ${fmt(d.score)}${why(d)}`).join('、')}`)
  }
  return lines.join('\n')
}

/** The user message of a 择日 request: the picks and their reasons only, and how to write */
export function pickRequest(r: PickResult, question?: string): string {
  const q = question?.trim()
  return [
    q ? `用户的问题：${q}` : `用户想在 ${rangeText(r.asked)} 里挑${r.matter ? `适合${r.matter}的` : '好'}日子。`,
    '',
    pickDaysText(r),
    '',
    '怎么写：',
    `- 第一句照抄「${pickLead(r)}」`,
    '- 接着用两三句话说为什么挑这几天、为什么避开那几天（照上面的理由，用日常话讲，术语讲明白）。',
    '- 然后写「能做的事」两三条：哪天做什么、要留意什么。',
    '- 只写上面列出的日子，不要提别的日子，不要自己推算别的日子的干支和宜忌。',
    r.withChart ? '- 神煞、空亡只是参考，不能拿它改变哪天好哪天坏。' : '- 没有选命盘，只按黄历说，不要说成是看了命盘。',
    '- 不用小标题，不用表格。',
  ].join('\n')
}

// ---- Checking an answer ----

const EN_MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const DATE_RE = /(\d{1,2})\s*月\s*(\d{1,2})\s*[日号]|\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?\b|(?<![\d月/])(\d{1,2})\s*[日号](?![\d])/gi

/** The days an answer names, as 「M-D」 (a day alone as 「?-D」), each with where it stands */
export function datesIn(text: string): { key: string; at: number }[] {
  const out: { key: string; at: number }[] = []
  let month = 0
  for (const m of text.matchAll(DATE_RE)) {
    if (m[1]) {
      month = +m[1]
      out.push({ key: `${+m[1]}-${+m[2]}`, at: m.index! })
    } else if (m[3]) {
      month = EN_MONTHS.indexOf(m[3].toLowerCase()) + 1
      out.push({ key: `${month}-${+m[4]}`, at: m.index! })
    } else out.push({ key: month ? `${month}-${+m[5]}` : `?-${+m[5]}`, at: m.index! })
  }
  return out
}

const keyOf = (d: Ymd) => `${d.month}-${d.day}`
const AVOID_WORD = /避开|避免|不宜|别选|不要选|慎选|留意|avoid/i

/**
 * P14: a 择日 answer opens with 「结论：」, names the program's best days before the 避开 in that line
 * and its days to avoid after it, and names no day but those (and the range's ends).
 */
export function checkPickedDays(answer: string, r: PickedDays): CheckResult {
  const best = new Set(r.best.map((d) => keyOf(d.date)))
  const avoid = new Set(r.avoid.map((d) => keyOf(d.date)))
  const ends = new Set([r.asked.from, r.asked.to, r.from].map(keyOf))
  const fits = (k: string, set: Set<string>) => (k.startsWith('?-') ? [...set].some((x) => x.endsWith(k.slice(1))) : set.has(k))
  const label = (k: string) => (k.startsWith('?-') ? `${k.slice(2)}日` : `${k.replace('-', '月')}日`)
  const plainOf = (list: string) => ({ text: 'AI 推荐的日子不在程序挑出的那几天里（{list}）', vars: { list }, rerun: true })
  const head = answer.replace(/^[\s#>*_]+/, '').replace(/\*\*/g, '')
  if (!/^结论[：:]/.test(head))
    return { id: 'P14', score: 0, detail: '第一句没有以「结论：」开头', plain: { text: 'AI 没有照固定格式开头（第一句应是「{lead}」）', vars: { lead: pickLead(r) }, rerun: true } }
  const lead = head.split(/[。\n]/)[0]
  const cut = lead.search(AVOID_WORD)
  const wrong: string[] = []
  for (const { key, at } of datesIn(lead)) {
    const set = cut >= 0 && at > cut ? avoid : best
    if (!fits(key, set)) wrong.push(label(key))
  }
  for (const { key } of datesIn(head.slice(lead.length))) if (!fits(key, best) && !fits(key, avoid) && !fits(key, ends)) wrong.push(label(key))
  const list = [...new Set(wrong)].join('、')
  return wrong.length
    ? { id: 'P14', score: 0, detail: `写了程序没挑的日子，或把较好和要避开的说反了：${list}`, plain: plainOf(list) }
    : { id: 'P14', score: 1, detail: '日子都在程序挑出的里面' }
}
