// The days and 干支 years and months an AI answer names, made tappable only where they are on this
// round's list: the layers of its 分步推演 (八字, 紫微), the 流月 of its strip, the days a 择日 picked,
// and the time asked about (docs/rfc/RFC-ai-date-sync.md §1.2, step 3). Anything else stays text: a
// time the program did not give, a relative one (明年, 下半年), a bare 干支, a month that could be 公历
// or 农历 (「三月」). Nothing is guessed; where a word could mean two times on the list, it is not linked.
import { goToOfLayer, goToOfMonth, goToOfWhen, type ChartGoTo, type GoToLevel, type Ymd } from '../lib/chartTime'
import type { StepWhen } from '../lib/baziSteps'
import type { PickResult } from '../lib/pickDays'
import type { Verdict } from '../lib/steps'
import type { Steps } from '../lib/stepsText'
import { TRAD_CHARS } from '../lib/tradChars'

/** Where a time on the list comes from, as the popover names it */
export type DateLayer = '大运' | '大限' | '流年' | '流月' | '流日' | '择日'

export interface DateEntry {
  level: GoToLevel
  layer: DateLayer
  /** Where it goes on the chart page; null for a 择日 day (it opens in the calendar) */
  goTo: ChartGoTo | null
  /** Its 干支, if it has one */
  ganzhi?: string
  /** A year: its number (八字 the 干支 year, 紫微 the 农历 year); a 紫微 流月: its 农历 year */
  year?: number
  /** A month asked about by its 公历 number (「2027 年 1 月」) */
  asked?: { year: number; month: number }
  /** A 紫微 流月: its 农历 month */
  lunarMonth?: number
  /** A month: its first day; a day: the day */
  first?: Ymd
  /** The program's 方向 */
  verdict?: Verdict
  /** A 择日 day: among the better days or those to avoid */
  pick?: 'best' | 'avoid'
  /** The same time reached from two places has the same key */
  key: string
}

export interface DateList {
  system: 'bazi' | 'ziwei'
  entries: DateEntry[]
}

export interface DateHit {
  start: number
  end: number
  entry: DateEntry
}

const ymdOf = (s: string): Ymd => {
  const [year, month, day] = s.split('-').map(Number)
  return { year, month, day }
}
const isoOf = (d: Ymd) => `${d.year}-${String(d.month).padStart(2, '0')}-${String(d.day).padStart(2, '0')}`

/**
 * This round's list: the layers of its 分步推演 (and the 流月 strip of a year), the days a 择日 picked,
 * and the time asked about (八字; a 紫微 time asked is its last layer). The same time from two places is
 * one entry.
 */
export function datesOfRound(r: { steps?: Steps | null; pick?: PickResult | null; when?: StepWhen | null }): DateList {
  const system = r.steps?.system ?? 'bazi'
  const out = new Map<string, DateEntry>()
  const add = (e: DateEntry) => {
    const had = out.get(e.key)
    out.set(e.key, had ? { ...e, ...had, asked: had.asked ?? e.asked, verdict: had.verdict ?? e.verdict } : e)
  }
  const s = r.steps
  if (s) {
    for (const l of s.layers) {
      const g = goToOfLayer(l, s.system)
      if (!g) continue
      const layer = l.kind as DateLayer
      const e: DateEntry = { level: g.level, layer, goTo: g, ganzhi: l.ganzhi, verdict: l.verdict, key: g.key, first: g.at }
      if (g.level === 'year') e.year = s.system === 'ziwei' ? Number(l.period) : Number(g.key.slice(2))
      if (s.system === 'ziwei' && g.level === 'month') {
        e.lunarMonth = Number(/m(\d+)$/.exec(l.period)?.[1])
        e.year = Number(l.period.slice(0, 4))
      }
      if (g.level === 'day' && l.range) e.first = ymdOf(l.range.from)
      add(e)
    }
    if (s.system === 'bazi' && s.months && s.when.kind === 'year') {
      for (const m of s.months) {
        const g = goToOfMonth(s.when.year, m)
        add({ level: 'month', layer: '流月', goTo: g, ganzhi: m.ganzhi, verdict: m.verdict, key: g.key, first: g.at })
      }
    }
  }
  // the time asked about (八字): a month by its 公历 number, as the steps read it
  const when = r.when ?? (s?.system === 'bazi' ? s.when : null)
  if (when && system === 'bazi') {
    const g = goToOfWhen(when)
    if (g) {
      const layer: DateLayer = g.level === 'year' ? '流年' : g.level === 'month' ? '流月' : '流日'
      add({
        level: g.level,
        layer,
        goTo: g,
        ganzhi: g.ganzhi,
        key: g.key,
        first: g.at,
        year: g.level === 'year' ? Number(g.key.slice(2)) : undefined,
        asked: when.kind === 'month' ? { year: when.year, month: when.month } : undefined,
      })
    }
  }
  if (r.pick) {
    const mark = (d: PickResult['best'][number], pick: 'best' | 'avoid') =>
      add({ level: 'day', layer: '择日', goTo: null, ganzhi: d.ganzhi, first: d.date, pick, verdict: d.verdict, key: `pick:${isoOf(d.date)}` })
    r.pick.best.forEach((d) => mark(d, 'best'))
    r.pick.avoid.forEach((d) => mark(d, 'avoid'))
  }
  return { system, entries: [...out.values()] }
}

// ---- reading the text ----

const GZ = '[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]'
const CN_NUM = '[正一二三四五六七八九十冬腊]{1,3}'
const EN_MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

/** 繁體 written back to 简体 (運 → 运, 閏 → 闰, 臘 → 腊): one character for one, so places stay the same */
let SIMP: Map<string, string> | null = null
function simplified(text: string): string {
  if (!SIMP) {
    SIMP = new Map()
    for (const [s, t] of Object.entries(TRAD_CHARS)) if (s.length === 1 && t.length === 1 && !SIMP.has(t)) SIMP.set(t, s)
  }
  let out = ''
  for (const c of text) out += c.length === 1 ? (SIMP.get(c) ?? c) : c
  return out
}

/** 「十一」「冬」「腊」「正」 as a month number */
function cnMonth(s: string): number | null {
  if (/^\d+$/.test(s)) return Number(s)
  const named: Record<string, number> = { 正: 1, 冬: 11, 腊: 12 }
  if (named[s]) return named[s]
  const d = '一二三四五六七八九'
  if (s === '十') return 10
  if (s.startsWith('十')) return 10 + d.indexOf(s[1]) + 1
  if (s.length === 1) return d.indexOf(s) + 1 || null
  return null
}

/**
 * The forms a time is named in, longest first at each place: a whole date, a year and month, a year;
 * a layer word and a 干支 either way round (「流年丁未」「丁未年」「己亥运」); a 农历 month; a 流月 by
 * its first day (「1月5日起」); a day; a 流月 by its 地支 alone (「子月」, 八字); and the English ones.
 */
const RE = new RegExp(
  [
    `(?<ymd>(?<ymdY>\\d{4})\\s*年\\s*(?<ymdM>\\d{1,2})\\s*月\\s*(?<ymdD>\\d{1,2})\\s*[日号])`,
    `(?<ym>(?<ymY>\\d{4})\\s*年\\s*(?<ymM>\\d{1,2})\\s*月)(?![\\d份])`,
    `(?<lun>农历\\s*(?:(?<lunY>\\d{4})\\s*年\\s*)?(?<lunM>\\d{1,2}|${CN_NUM})\\s*月|(?<lunN>冬|腊)月)`,
    `(?<y>(?<yLunar>农历\\s*)?(?<yY>\\d{4})\\s*年)(?!\\s*(?:\\d{1,2}|${CN_NUM})\\s*月)`,
    `(?<pre>(?<preW>大运|大限|流年|流月|流日)\\s*(?<preG>${GZ}))`,
    `(?<suf>(?<sufG>${GZ})\\s*(?<sufW>大运|运|大限|流年|年|流月|月|流日|日))`,
    `(?<md>(?<mdM>\\d{1,2})\\s*月\\s*(?<mdD>\\d{1,2})\\s*[日号](?<mdFrom>\\s*(?:起|之后|以后|开始))?)`,
    `(?<br>(?<![甲乙丙丁戊己庚辛壬癸])(?<brB>[子丑寅卯辰巳午未申酉戌亥])月)`,
    `(?<en>(?<enG>${GZ})\\s+(?<enW>year|month|day|decade|luck pillar))`,
    `(?<enD>\\b(?<enDM>${EN_MONTHS.join('|')})[a-z]*\\.?\\s+(?<enDD>\\d{1,2})(?:st|nd|rd|th)?\\b)`,
  ].join('|'),
  'gi',
)

const LEVEL_WORD: Record<string, GoToLevel> = {
  大运: 'decade',
  运: 'decade',
  大限: 'decade',
  流年: 'year',
  年: 'year',
  流月: 'month',
  月: 'month',
  流日: 'day',
  日: 'day',
  year: 'year',
  month: 'month',
  day: 'day',
  decade: 'decade',
  'luck pillar': 'decade',
}

/** Just before or after: a range (「2026–2027 年」) or a number (an age, a score) */
const RANGE_BEFORE = /[–—\-~～至到]\s*$/
const RANGE_AFTER = /^\s*[–—\-~～至到]/

/** What a matched form stands for on the list: the one entry it can only mean, or null */
function resolve(g: Record<string, string | undefined>, list: DateList): DateEntry | null {
  const es = list.entries
  const sameDay = (e: DateEntry, m: number, d: number, y?: number) => !!e.first && e.first.month === m && e.first.day === d && (y === undefined || e.first.year === y)
  let found: DateEntry[] = []
  if (g.ymd) found = es.filter((e) => e.level === 'day' && sameDay(e, +g.ymdM!, +g.ymdD!, +g.ymdY!))
  else if (g.ym) found = es.filter((e) => e.asked && e.asked.year === +g.ymY! && e.asked.month === +g.ymM!)
  else if (g.y) found = es.filter((e) => e.level === 'year' && e.year === +g.yY! && (!g.yLunar || list.system === 'ziwei'))
  else if (g.pre || g.suf || g.en) {
    const gz = g.preG ?? g.sufG ?? g.enG
    const word = (g.preW ?? g.sufW ?? g.enW)!.toLowerCase()
    const level = LEVEL_WORD[word]
    // 「运」 is a 八字 大运, 「大限」 a 紫微 one
    if ((word === '运' || word === '大运') && list.system !== 'bazi') return null
    if (word === '大限' && list.system !== 'ziwei') return null
    found = es.filter((e) => e.level === level && e.ganzhi === gz)
  } else if (g.lun) {
    if (list.system !== 'ziwei') return null
    const m = g.lunN ? cnMonth(g.lunN) : cnMonth(g.lunM!)
    found = es.filter((e) => e.level === 'month' && e.lunarMonth === m && (!g.lunY || e.year === +g.lunY))
  } else if (g.md) {
    const m = +g.mdM!
    const d = +g.mdD!
    // 「1月5日起」「1月5日之后」: a 流月 from its first day; otherwise a day on the list
    found = g.mdFrom ? es.filter((e) => e.level === 'month' && sameDay(e, m, d)) : []
    if (!found.length) found = es.filter((e) => e.level === 'day' && sameDay(e, m, d))
  } else if (g.br) {
    if (list.system !== 'bazi') return null
    found = es.filter((e) => e.level === 'month' && e.ganzhi?.[1] === g.brB)
  } else if (g.enD) {
    const m = EN_MONTHS.indexOf(g.enDM!.toLowerCase().slice(0, 3)) + 1
    found = es.filter((e) => e.level === 'day' && sameDay(e, m, +g.enDD!))
  }
  const keys = new Set(found.map((e) => e.key))
  // two different times on the list could be meant: not linked (no guessing)
  return keys.size === 1 ? found[0] : null
}

/** The times on the list a text names, in order; the text may be 繁體 */
export function findDates(text: string, list: DateList | null | undefined): DateHit[] {
  if (!list || !list.entries.length || !text) return []
  const plain = simplified(text)
  const out: DateHit[] = []
  for (const m of plain.matchAll(RE)) {
    const g = m.groups ?? {}
    // a year inside a range, or a number run into it, is not one year
    if ((g.y || g.ym || g.ymd) && (RANGE_BEFORE.test(plain.slice(0, m.index)) || RANGE_AFTER.test(plain.slice(m.index + m[0].length)) || /\d$/.test(plain.slice(0, m.index))))
      continue
    const entry = resolve(g, list)
    if (!entry) continue
    // the tag holds the date only, not the 「起」「之后」 after it
    const word = g.mdFrom ? m[0].slice(0, m[0].length - g.mdFrom.length) : m[0]
    out.push({ start: m.index, end: m.index + word.length, entry })
  }
  return out
}

/** A day of the list as a day of the calendar (a 择日 day, a 流日) */
export const dayOf = (e: DateEntry): Ymd | null => (e.level === 'day' && e.first ? e.first : null)

/** A month's first day as the strip writes it (「3月6日」), for the popover */
export const firstOf = (e: DateEntry): string | null => (e.first ? `${e.first.month}月${e.first.day}日` : null)

