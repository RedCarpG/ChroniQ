// 八字 分步推演: 本命 → 大运 → 流年 → 流月 → 流日, each layer scored by rule against the 喜忌 of the
// 本命 (lib/baziBasis): its 天干 and 地支 for or against, and what its 刑冲合会 do to the chart's 喜用
// (帮 or 坏). The AI 解读 copies the 方向 and writes the why (docs/rfc/RFC-ai-steps.md §1.2).
import { SixtyCycleYear, SolarDay } from 'tyme4ts'
import type { Aspect } from './aspects'
import type { BaziChart, ElementName, Glyph } from './bazi'
import { basisOf, baziBasis, elementOf, groupOf, hiddenOf, hourPillarsOf, standing, type BaziBasis, type BaziFavor, type TenGroup } from './baziBasis'
import { computeRelations, type Relation } from './relations'
import { computeShenSha } from './shensha'
import { DEFAULT_SCHOOLS, type SchoolSettings } from './schools'
import { blend, clamp, DEPTH_WORDS, depthOf, nearVerdict, round2, verdictOf, type Because, type StepLayer, type Verdict } from './steps'

/** The time a step reading is for: as src/ai/focus.ts AiWhen */
export type StepWhen =
  | { kind: 'natal' }
  | { kind: 'year'; year: number }
  | { kind: 'month'; year: number; month: number }
  | { kind: 'day'; year: number; month: number; day: number }

export interface MonthRank {
  ganzhi: string
  /** 「8月8日」 */
  start: string
  period: string
  /** The 流月's own score and 方向 */
  score: number
  verdict: Verdict
  /** Blended with the 大运 and 流年 above it (what the months are ranked by) */
  combined: number
  because: string
  /** Against the caller's today: already over, the one today is in, or still to come */
  when: 'past' | 'current' | 'ahead'
}

export interface BaziSteps {
  system: 'bazi'
  basis: BaziBasis
  /** 本命 first, down to the layer asked about */
  layers: StepLayer[]
  /** The combined 方向 for the time asked about (blend of the layers below 本命) */
  score: number
  verdict: Verdict
  near?: Verdict
  /** With the 时辰 unknown: the chart is read from three pillars, and in how many of the twelve 时辰 its 旺衰 is on the same side */
  hourUnknown?: { sameSide: number }
  /** Asked about a year: its twelve 流月, best first */
  months?: MonthRank[]
  aspect: Aspect
  when: StepWhen
}

const STEM_EL: Record<string, ElementName> = { 甲: '木', 乙: '木', 丙: '火', 丁: '火', 戊: '土', 己: '土', 庚: '金', 辛: '金', 壬: '水', 癸: '水' }
const branchEl = (b: string) => STEM_EL[hiddenOf(b)[0]]
/** How much of a 大运 its 地支 carries (大运重地支); the other layers are half and half */
const DECADE_BRANCH = 0.6
const STAND = { 1: '为喜', 0: '看情况', [-1]: '为忌' } as const
const sign = (x: number) => (x > 0 ? '+' : x < 0 ? '−' : '±')

const ymd = (d: SolarDay) => `${d.getYear()}-${String(d.getMonth()).padStart(2, '0')}-${String(d.getDay()).padStart(2, '0')}`
const md = (d: SolarDay) => `${d.getMonth()}月${d.getDay()}日`

/** The 十神 groups a 方面 is read from (lib/aspects, by the same books) */
function aspectGroups(aspect: Aspect, gender: '男' | '女'): TenGroup[] {
  switch (aspect) {
    case '事业':
      return ['官杀', '印', '食伤']
    case '财运':
      return ['财', '食伤', '比劫']
    case '感情':
      return gender === '男' ? ['财'] : ['官杀']
    case '健康':
      return []
    case '学业':
      return ['印', '食伤', '官杀']
    default:
      return []
  }
}
const GROUP_THING: Record<TenGroup, string> = {
  比劫: '同辈、竞争和开销',
  印: '资质、贵人和庇护',
  食伤: '技术、表达和作品',
  财: '钱财和经营',
  官杀: '职位、规则和压力',
}

interface Column {
  label: string
  ganzhi: string
}

/** One layer, scored against the 喜忌 and the columns above it */
function scoreLayer(
  chart: BaziChart,
  favor: BaziFavor,
  col: Column,
  above: Column[],
  branchWeight: number,
): { score: number; because: Because[]; rels: Relation[] } {
  const me = chart.dayMaster.element
  const [stem, branch] = col.ganzhi
  const sEl = STEM_EL[stem]
  const bEl = branchEl(branch)
  const ss = standing(favor, sEl)
  const bs = standing(favor, bEl)
  const because: Because[] = [
    { text: `天干${stem}${sEl}${groupOf(me, sEl)}${STAND[ss]}（${sign(ss)}）` },
    { text: `地支${branch}${bEl}${groupOf(me, bEl)}${STAND[bs]}（${sign(bs)}${branchWeight > 0.5 ? '，大运重地支' : ''}）` },
  ]
  let score = (1 - branchWeight) * ss + branchWeight * bs

  const natal = chart.pillars.map((p) => ({ label: p.label[0], stem: p.stem.char, branch: p.branch.char }))
  const members = [...natal, ...above.map((c) => ({ label: c.label, stem: c.ganzhi[0], branch: c.ganzhi[1] })), { label: col.label, stem, branch }]
  const rels = computeRelations(members, [col.label], DEFAULT_SCHOOLS)
  const byLabel = new Map(members.map((m) => [m.label, m]))
  const monthBranchEl = branchEl(chart.pillars[1].branch.char)
  // A full 三合 or 三会 takes in the 半合 of the same element; the same pair met twice (two 癸 in the
  // chart, say) counts once
  const wholeOf = new Set(rels.filter((r) => /三合|三会/.test(r.text)).map((r) => r.text.slice(-2, -1)))
  const seen = new Set<string>()
  for (const r of rels) {
    const others = r.members.filter((m) => m !== col.label)
    const where = r.members.join('、')
    if (/半合/.test(r.text) && wholeOf.has(r.text.slice(-2, -1))) {
      because.push({ text: `${r.text}（${where}）：已算在三合里` })
      continue
    }
    const again = seen.has(r.text)
    seen.add(r.text)
    const half = again ? 0 : others.every((m) => !'年月日时'.includes(m)) ? 0.5 : 1
    const once = again ? '（同一组合，不重复计）' : ''
    if (r.kind === '冲') {
      const o = byLabel.get(others[0])!
      const el = r.on === 'stem' ? STEM_EL[o.stem] : branchEl(o.branch)
      const st = standing(favor, el)
      const what = r.on === 'stem' ? `${o.stem}` : `${o.branch}中${hiddenOf(o.branch)[0]}`
      const d = st > 0 ? -0.25 : st < 0 ? 0.15 : 0
      score += d * half
      const tag = r.on === 'branch' && others[0] === '月' ? '，提纲受冲，环境变动' : r.on === 'branch' && others[0] === '日' ? '，夫妻宫受冲' : ''
      because.push({ text: `${r.text}（${where}）：冲${what}${el}，${st > 0 ? '喜用受冲，坏' : st < 0 ? '冲去忌神，帮' : '不论'}${tag}${once}` })
    } else if (r.kind === '合' || r.kind === '会') {
      const trio = /三合|三会|半合/.test(r.text)
      const m = /(?:合|会)(.)(?:局|方)?$/.exec(r.text)
      const into = m ? (m[1] as ElementName) : undefined
      if (trio && into) {
        const st = standing(favor, into)
        const w = /半合/.test(r.text) ? 0.15 : 0.3
        score += w * st * half
        because.push({ text: `${r.text}（${where}）：${into}${STAND[st]}，${st > 0 ? '帮' : st < 0 ? '坏' : '不论'}${once}` })
      } else {
        const o = byLabel.get(others[0])!
        if (r.on === 'stem' && others[0] === '日') {
          // A 天干 combining the 日主 is read as the 日主's own tie (感情, 合作), not a 合绊 of a 喜用
          because.push({ text: `${r.text}（${where}）：合日主，不算合绊，主牵绊、合作` })
          continue
        }
        const el = r.on === 'stem' ? STEM_EL[o.stem] : branchEl(o.branch)
        const st = standing(favor, el)
        let d = st > 0 ? -0.15 : st < 0 ? 0.1 : 0
        let note = st > 0 ? `合住${r.on === 'stem' ? o.stem : o.branch}（${el}为喜），坏` : st < 0 ? `合住${r.on === 'stem' ? o.stem : o.branch}（${el}为忌），帮` : '不论'
        if (into && into === monthBranchEl) {
          const hs = standing(favor, into)
          d += 0.1 * hs
          note += `；化神${into}当令，可能化${into}（${STAND[hs]}，各家看法不一）`
        }
        score += d * half
        because.push({ text: `${r.text}（${where}）：${note}${once}`, grade: into === monthBranchEl ? 'C' : undefined })
      }
    } else {
      because.push({ text: `${r.text}（${where}）：主摩擦、是非，不改方向` })
    }
  }
  return { score: round2(clamp(score)), because, rels }
}

/** A chart without its 时辰 as it would be with each of the twelve: what scoreLayer and the 喜忌 go by */
function withEachHour(chart: BaziChart, schools: SchoolSettings): { chart: BaziChart; basis: BaziBasis }[] {
  const three = chart.pillars.map((p) => p.stem.char + p.branch.char)
  return hourPillarsOf(chart.dayMaster.char).map((gz) => ({
    chart: { ...chart, pillars: [...chart.pillars, { ...chart.pillars[2], label: '时柱', stem: { char: gz[0], element: STEM_EL[gz[0]] } as Glyph, branch: { char: gz[1], element: branchEl(gz[1]) } as Glyph }] },
    basis: basisOf([...three, gz], schools),
  }))
}
/** Which way a 方向 points */
const way = (v: Verdict) => (v === '助力' || v === '偏助力' ? 1 : v === '平' ? 0 : -1)

/** The 方面 line of a layer: which of its 十神 bear on the 方面 asked about, for or against */
function aspectLine(chart: BaziChart, favor: BaziFavor, col: Column, rels: Relation[], aspect: Aspect): string | undefined {
  if (aspect === '整体') return undefined
  const me = chart.dayMaster.element
  const parts: string[] = []
  const groups = aspectGroups(aspect, chart.gender)
  for (const [c, el] of [
    [col.ganzhi[0], STEM_EL[col.ganzhi[0]]],
    [col.ganzhi[1], branchEl(col.ganzhi[1])],
  ] as [string, ElementName][]) {
    const g = groupOf(me, el)
    if (groups.includes(g)) parts.push(`${c}${el}是${g}（${GROUP_THING[g]}），${STAND[standing(favor, el)]}`)
  }
  if (aspect === '感情' || aspect === '健康') {
    for (const r of rels) if (r.on === 'branch' && r.members.includes('日') && (r.kind === '冲' || r.kind === '合')) parts.push(`${r.text}，${aspect === '感情' ? '夫妻宫' : '日柱'}${r.kind === '冲' ? '受冲，主变动' : '逢合，主牵绊'}`)
  }
  if (aspect === '事业') for (const r of rels) if (r.on === 'branch' && r.members.includes('月') && r.kind === '冲') parts.push(`${r.text}，月柱受冲，环境变动`)
  return parts.length ? `${aspect}：${parts.join('；')}` : `${aspect}：这一层不直接牵动${aspect}的十神，主要看方向`
}

/** The 神煞 a 方面 may cite as a reference (docs/rfc/RFC-ai-steps.md §13.6); none for 整体 */
export const REFERENCE_STARS: Record<Aspect, string[]> = {
  整体: [],
  事业: ['天乙贵人', '驿马', '将星'],
  财运: ['禄神', '天乙贵人'],
  感情: ['桃花', '红鸾', '天喜'],
  学业: ['文昌贵人', '华盖'],
  健康: ['羊刃'],
}

/** The opening of a reference line: cited, never scored */
export const REFERENCE = '参考（各家说法不一，不改方向）'

/**
 * The 神煞 of the 方面 asked about that a layer's 干支 meets, and whether its 地支 falls in the day
 * pillar's 空亡: references only, not scored. 贵人 are looked up from the 日干 only (the 年干 way is
 * the one the schools dispute, docs/schools.md §5).
 */
function references(chart: BaziChart, kind: StepLayer['kind'], col: Column, aspect: Aspect, schools: SchoolSettings): Because[] {
  const out: Because[] = []
  const want = REFERENCE_STARS[aspect]
  const branch = col.ganzhi[1]
  if (want.length) {
    const natal = chart.pillars.map((p) => ({ stem: p.stem.char, branch: p.branch.char }))
    const stars = computeShenSha(natal, { ...schools, stemRef: 'dayOnly' }, [{ stem: col.ganzhi[0], branch }])[natal.length] ?? []
    const names = want.filter((n) => stars.some((s) => s.name === n))
    if (names.length) out.push({ text: `${REFERENCE}：${kind}${col.ganzhi}逢${names.join('、')}`, grade: 'C' })
  }
  const empty = chart.pillars[2].empty
  if (empty.includes(branch)) out.push({ text: `${REFERENCE}：${kind}地支${branch}落在日柱空亡（${empty}）`, grade: 'C' })
  return out
}

function layerOf(
  chart: BaziChart,
  basis: BaziBasis,
  kind: StepLayer['kind'],
  col: Column,
  above: Column[],
  label: string,
  period: string,
  range: StepLayer['range'],
  aspect: Aspect,
  schools: SchoolSettings,
  extra: Because[] = [],
): StepLayer {
  const weight = kind === '大运' ? DECADE_BRANCH : 0.5
  const { score, because, rels } = scoreLayer(chart, basis.favor, col, above, weight)
  const mine = way(verdictOf(score))
  const same = chart.hourUnknown && withEachHour(chart, schools).filter((h) => way(verdictOf(scoreLayer(h.chart, h.basis.favor, col, above, weight).score)) === mine).length
  const doubt: Because[] = same === undefined || same === false ? [] : [{ text: `时辰不详：十二个时辰里有 ${same} 个得出同一方向${same === 12 ? '' : same >= 9 ? '，大致可信' : '，这一层要看时辰'}` }]
  return {
    kind,
    label,
    ganzhi: col.ganzhi,
    period,
    range,
    score,
    verdict: verdictOf(score),
    near: nearVerdict(score),
    depth: 'full',
    because: [...because, ...doubt, ...extra, ...references(chart, kind, col, aspect, schools)],
    aspect: aspectLine(chart, basis.favor, col, rels, aspect),
  }
}

/** The 本命 layer: the basis as a layer */
function natalLayer(chart: BaziChart, basis: BaziBasis, aspect: Aspect): StepLayer {
  const b = basis
  const list = (xs: { element: string; group: string }[]) => xs.map((x) => `${x.element}（${x.group}）`).join('、') || '无'
  const because: Because[] = [
    { text: `日主${b.dayMaster.char}${b.dayMaster.element}，${b.strength.band}（生扶占 ${Math.round(b.strength.ratio * 100)}%：${b.strength.season ? '得令' : '不得令'}，通根 ${b.strength.roots.map((r) => `${r.pillar}${r.stem}${r.qi}`).join('、') || '无'}）`, grade: 'B' },
    { text: `格局：${b.pattern.name}（${b.pattern.from}）`, grade: 'B' },
    { text: `喜：${list(b.favor.like)}；忌：${list(b.favor.avoid)}；看情况：${list(b.favor.depends)}`, grade: 'B' },
  ]
  const groups = aspectGroups(aspect, chart.gender)
  const aspectNote =
    aspect === '整体'
      ? undefined
      : groups.length
        ? `${aspect}：看${groups.map((g) => `${g}（${elementOf(b.dayMaster.element, g)}，${STAND[standing(b.favor, elementOf(b.dayMaster.element, g))]}）`).join('、')}`
        : `${aspect}：看五行偏枯和日柱（各家只说倾向）`
  return { kind: '本命', label: '本命', period: 'natal', score: 0, verdict: '平', depth: 'full', because, aspect: aspectNote }
}

/** The 干支 year a day is in (from 立春) */
const ganzhiYear = (d: SolarDay) => d.getSixtyCycleDay().getSixtyCycleMonth().getSixtyCycleYear().getYear()

/** Which 大运 runs on a day (or, given only a year, from its 立春 on, as fortuneText reads it) */
function decadeAt(chart: BaziChart, year: number, day?: SolarDay): number {
  const at = day ? Date.UTC(day.getYear(), day.getMonth() - 1, day.getDay()) : null
  return chart.decades.findLastIndex((d) =>
    at === null ? d.startYear <= year : Date.UTC(d.startYear, chart.start.month - 1, chart.start.day) <= at,
  )
}

const yearRange = (year: number) => {
  const from = SixtyCycleYear.fromYear(year).getFirstMonth().getFirstDay().getSolarDay()
  const to = SixtyCycleYear.fromYear(year + 1).getFirstMonth().getFirstDay().getSolarDay().next(-1)
  return { from: ymd(from), to: ymd(to) }
}

/**
 * The step reading of a 八字 for a time: 本命, the 大运 then, and down to the layer asked about. With
 * no particular time, 本命 and the 大运 and 流年 of `now`. Asked about a year, its 流月 ranked; with
 * `now` given, each 流月 is marked past / current / ahead of it (left out, nothing is marked: the
 * library reads no clock for that).
 */
export function baziSteps(
  chart: BaziChart,
  when: StepWhen,
  aspect: Aspect = '整体',
  schools: SchoolSettings = DEFAULT_SCHOOLS,
  now?: Date,
): BaziSteps {
  const basis = baziBasis(chart, schools)
  const layers: StepLayer[] = [natalLayer(chart, basis, aspect)]
  const day =
    when.kind === 'day'
      ? SolarDay.fromYmd(when.year, when.month, when.day)
      : when.kind === 'month'
        ? SolarDay.fromYmd(when.year, when.month, 15)
        : null
  const clock = now ?? new Date()
  const nowDay = SolarDay.fromYmd(clock.getFullYear(), clock.getMonth() + 1, clock.getDate())
  const year = when.kind === 'year' ? when.year : ganzhiYear(day ?? nowDay)
  const di = decadeAt(chart, year, when.kind === 'year' ? undefined : (day ?? nowDay))
  const above: Column[] = []
  if (di >= 0) {
    const d = chart.decades[di]
    const col = { label: '大运', ganzhi: d.ganzhi }
    const from = `${d.startYear}-${String(chart.start.month).padStart(2, '0')}-${String(chart.start.day).padStart(2, '0')}`
    const next = chart.decades[di + 1]
    const to = next ? ymd(SolarDay.fromYmd(next.startYear, chart.start.month, chart.start.day).next(-1)) : `${d.endYear}-12-31`
    layers.push(layerOf(chart, basis, '大运', col, [], `大运 ${d.ganzhi}（${d.startYear}–${d.endYear}）`, `d${di + 1}`, { from, to }, aspect, schools))
    above.push(col)
  }
  const yearGz = SixtyCycleYear.fromYear(year).getSixtyCycle().getName()
  const natalYear = chart.pillars[0].branch.char
  const yearExtra: Because[] = []
  if (yearGz[1] === natalYear) yearExtra.push({ text: '本命年（流年地支与年支相同）' })
  else if (CLASH(yearGz[1], natalYear)) yearExtra.push({ text: '冲太岁（流年地支冲年支）' })
  if (di >= 0 && chart.decades[di].ganzhi === yearGz) yearExtra.push({ text: '岁运并临（流年与大运同干支）' })
  if (when.kind === 'year' && di >= 0 && chart.decades[di].startYear === year)
    yearExtra.push({ text: `这一年${chart.start.month}月${chart.start.day}日交运，之前走${chart.decades[di - 1]?.ganzhi ?? '童限'}` })
  const yearCol = { label: '流年', ganzhi: yearGz }
  layers.push(layerOf(chart, basis, '流年', yearCol, [...above], `流年 ${yearGz}（${year}）`, `${year}`, yearRange(year), aspect, schools, yearExtra))
  above.push(yearCol)

  if (day) {
    const sm = day.getSixtyCycleDay().getSixtyCycleMonth()
    const months = SixtyCycleYear.fromYear(year).getMonths()
    const mi = months.findIndex((m) => m.getName() === sm.getName())
    const first = sm.getFirstDay().getSolarDay()
    const last = (months[mi + 1] ?? SixtyCycleYear.fromYear(year + 1).getMonths()[0]).getFirstDay().getSolarDay().next(-1)
    const mgz = sm.getSixtyCycle().getName()
    const monthCol = { label: '流月', ganzhi: mgz }
    const mperiod = `${year}/m${String(mi + 1).padStart(2, '0')}`
    layers.push(layerOf(chart, basis, '流月', monthCol, [...above], `流月 ${mgz}（${md(first)}起）`, mperiod, { from: ymd(first), to: ymd(last) }, aspect, schools))
    above.push(monthCol)
    if (when.kind === 'day') {
      const dgz = day.getSixtyCycleDay().getSixtyCycle().getName()
      layers.push(layerOf(chart, basis, '流日', { label: '流日', ganzhi: dgz }, [...above], `流日 ${dgz}（${when.month}月${when.day}日）`, ymd(day), { from: ymd(day), to: ymd(day) }, aspect, schools))
    }
  }

  // How long each is written
  const whole = when.kind === 'natal'
  const asked = layers.length - 1
  layers.forEach((l, i) => (l.depth = depthOf(i, asked, whole)))

  const timed = layers.slice(1).map((l) => l.score)
  const score = whole ? (timed.length ? blend(timed) : 0) : blend(timed)
  const result: BaziSteps = { system: 'bazi', basis, layers, score, verdict: verdictOf(score), near: nearVerdict(score), aspect, when }
  if (chart.hourUnknown) result.hourUnknown = { sameSide: withEachHour(chart, schools).filter((h) => h.basis.favor.side === basis.favor.side).length }
  if (when.kind === 'year') result.months = rankMonths(chart, basis, year, above.slice(0, -1), yearCol, now && nowDay)
  return result
}

/** The 方向 of a 大运 by itself, as its layer in baziSteps has it (the 白话解读 words the decade by it) */
export function decadeVerdict(chart: BaziChart, ganzhi: string, schools: SchoolSettings = DEFAULT_SCHOOLS): Verdict {
  return verdictOf(scoreLayer(chart, baziBasis(chart, schools).favor, { label: '大运', ganzhi }, [], DECADE_BRANCH).score)
}

const CLASH = (a: string, b: string) => ['子午', '丑未', '寅申', '卯酉', '辰戌', '巳亥'].some((p) => (p[0] === a && p[1] === b) || (p[0] === b && p[1] === a))

/** A year's twelve 流月, each blended with the 大运 and 流年 above it, best first */
function rankMonths(chart: BaziChart, basis: BaziBasis, year: number, decade: Column[], yearCol: Column, today?: SolarDay): MonthRank[] {
  const months = SixtyCycleYear.fromYear(year).getMonths()
  // A month is over once the next one has started; the one today is in is 'current'
  const starts = [...months, SixtyCycleYear.fromYear(year + 1).getMonths()[0]].map((m) => ymd(m.getFirstDay().getSolarDay()))
  const t = today ? ymd(today) : ''
  const whenOf = (i: number): MonthRank['when'] => (!t ? 'ahead' : t >= starts[i + 1] ? 'past' : t >= starts[i] ? 'current' : 'ahead')
  const upper = [...decade, yearCol]
  const upperScores = upper.map((c, i) => scoreLayer(chart, basis.favor, c, upper.slice(0, i), c.label === '大运' ? DECADE_BRANCH : 0.5).score)
  return months
    .map((m, i) => {
      const gz = m.getSixtyCycle().getName()
      const { score, because } = scoreLayer(chart, basis.favor, { label: '流月', ganzhi: gz }, upper, 0.5)
      const combined = blend([...upperScores, score])
      const first = m.getFirstDay().getSolarDay()
      const why = because.filter((b) => !b.text.startsWith('天干') && !b.text.startsWith('地支')).map((b) => b.text)
      return {
        ganzhi: gz,
        start: md(first),
        period: `${year}/m${String(i + 1).padStart(2, '0')}`,
        score: round2(score),
        verdict: verdictOf(score),
        combined,
        because: [because[0].text, because[1].text, ...why].slice(0, 3).join('；'),
        when: whenOf(i),
      }
    })
    .sort((a, b) => b.combined - a.combined || a.period.localeCompare(b.period))
}


const NUM = ['①', '②', '③', '④', '⑤', '⑥']
const whenText = (w: StepWhen) =>
  w.kind === 'natal' ? '本命' : w.kind === 'year' ? `${w.year} 年` : w.kind === 'month' ? `${w.year} 年 ${w.month} 月` : `${w.year} 年 ${w.month} 月 ${w.day} 日`

/** The 喜忌 lines of a basis, as the steps text and the AI 解读 cite them */
export function favorLines(f: BaziFavor): string[] {
  const out = [
    `喜：${f.like.map((x) => `${x.element}（${x.group}${x === f.like[0] ? '，用神' : ''}：${x.why}）`).join('、') || '无'}。`,
    `忌：${f.avoid.map((x) => `${x.element}（${x.group}：${x.why}）`).join('、') || '无'}。`,
  ]
  if (f.depends.length) out.push(`看情况：${f.depends.map((x) => `${x.element}（${x.group}：${x.when}）`).join('、')}。`)
  const t = f.tiaohou
  const said = f.notes.filter((n) => n.text.startsWith('调候：')).map((n) => n.text.slice(3).replace(/^.{1,2}月/, ''))
  out.push(
    `调候：${t.month}首选${t.stems[0]}${t.stems[1] ? `、次选${t.stems[1]}` : ''}（${t.source}）；原局${t.present ? '已见' : '不见'}${t.first}${said.length ? `；${said.join('；')}` : t.urgent ? '；寒暖失调，调候急' : ''}。`,
  )
  if (f.bridge) out.push(`通关：${f.bridge.between.join('、')}两强相战，取${f.bridge.element}通关。`)
  for (const n of f.notes) if (!n.text.startsWith('调候：')) out.push(n.text)
  return out
}

const near = (v?: Verdict) => (v ? `，接近${v}` : '')

/** What the three pillars' 旺衰 is worth without the fourth */
const hourDoubt = (same: number) =>
  `时辰不详：旺衰和喜忌只按三柱算，十二个时辰里有 ${same} 个落在同一边${same === 12 ? '，可以照说' : '，解读时要说明补上时辰可能会变'}。`

/** One layer of the 分步依据: ① 本命 … with its 方面 line and how long to write it */
export function baziLayerText(s: BaziSteps, i: number): string {
  const b = s.basis
  const l = s.layers[i]
  const lines: string[] = []
  if (l.kind === '本命') {
    const st = b.strength
    lines.push(
      `${NUM[i]} 本命：日主${b.dayMaster.char}${b.dayMaster.element}，${st.band}（生扶 ${st.support} 对 克泄耗 ${st.drain}，生扶占 ${Math.round(st.ratio * 100)}%；${st.season ? '得令' : '不得令'}；根：${st.roots.map((r) => `${r.pillar}${r.stem}${r.qi}`).join('、') || '无'}）。`,
    )
    if (st.candidates.length) lines.push(`   可能：${st.candidates.join('、')}（程序只给候选，照扶抑写，可以一句话提）。`)
    if (s.hourUnknown) lines.push(`   ${hourDoubt(s.hourUnknown.sameSide)}`)
    lines.push(`   格局：${b.pattern.name}（${b.pattern.from}）。`)
    for (const c of b.pattern.candidates) lines.push(`   格局备选：${c.text}`)
    for (const x of favorLines(b.favor)) lines.push(`   ${x}`)
    if (b.alt) lines.push(`   中和档备选（另一边）：喜 ${b.alt.like.map((x) => x.element).join('、')}；忌 ${b.alt.avoid.map((x) => x.element).join('、')}。照上面写，可以一句话提。`)
  } else {
    lines.push(`${NUM[i]} ${l.label}：${l.verdict}${near(l.near)}。${l.because.map((x) => x.text).join('；')}。`)
  }
  if (l.aspect) lines.push(`   ${l.aspect}。`)
  lines.push(`   （${DEPTH_WORDS[l.depth]}）`)
  return lines.join('\n')
}

/**
 * The 流月 picked out of a year: the three best and the three to watch. When part of the year is over,
 * only the months from the current one on are picked, and those already over are named apart so they
 * are not given as advice; a year wholly over is picked as it is (a look back).
 */
export function baziMonthsText(s: BaziSteps): string {
  if (!s.months) return ''
  const pick = (ms: MonthRank[]) =>
    ms.map((m) => `${m.ganzhi}月（${m.start}起${m.when === 'current' ? '，当前' : ''}，${m.verdict}：${m.because}）`).join('；')
  const left = s.months.filter((m) => m.when !== 'past')
  const past = s.months.filter((m) => m.when === 'past')
  if (!left.length || !past.length) return [`流月较顺：${pick(s.months.slice(0, 3))}`, `流月要留意：${pick(s.months.slice(-3).reverse())}`].join('\n')
  const n = Math.min(3, Math.ceil(left.length / 2))
  const byStart = (ms: MonthRank[]) => [...ms].sort((a, b) => a.period.localeCompare(b.period))
  // with few months left the worst of them may still help: not one to watch
  const watch = left.slice(n).slice(-n).reverse().filter((m) => m.verdict !== '助力' && m.verdict !== '偏助力')
  return [
    `流月较顺（从当前这个月起）：${pick(left.slice(0, n))}`,
    `流月要留意（从当前这个月起）：${watch.length ? pick(watch) : '剩下的月份没有偏阻力的'}`,
    `已过的流月：${byStart(past).map((m) => `${m.ganzhi}月（${m.start}起）`).join('、')}。这些已经过去，不要当成往后的建议。`,
  ].join('\n')
}

/** The 结论 line: the combined 方向 of the time asked about */
export const baziConclusionLine = (s: BaziSteps) =>
  s.when.kind === 'natal' ? '' : `结论：${s.verdict}（${whenText(s.when)}${s.aspect === '整体' ? '' : `，${s.aspect}`}${near(s.near)}）`

/**
 * The 分步依据 for the AI 解读 and the skill: one block of plain Chinese that says, layer by layer, what
 * the program worked out. The AI copies the 方向 words and the 喜忌 and writes the why.
 */
export function baziStepsText(s: BaziSteps): string {
  return ['分步依据（程序按规则算的；方向和喜忌照此写，不要改）：', baziConclusionLine(s), ...s.layers.map((_, i) => baziLayerText(s, i)), baziMonthsText(s)]
    .filter(Boolean)
    .join('\n')
}
