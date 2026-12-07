// 紫微 分步推演: 本命 → 大限 → 流年 → 流月 → 流日. 紫微 has no 喜用神, so a layer is read by where its
// 命宫 falls, how good the palace of the 方面 asked about is, and where the layer's 四化 land (三合派
// 宫位 plus 生年 and 运限 四化 叠宫, what the schools share). 宫干飞化 are listed elsewhere and not scored.
// See docs/rfc/RFC-ai-steps.md §1.3.
import { LunarMonth, LunarYear, type SolarDay } from 'tyme4ts'
import type { Aspect } from './aspects'
import { sanFangSiZheng, yearGanzhi, type LayerKind as ZiweiLayerKind, type ZiweiChart, type ZiweiLayer, type ZiweiPalace } from './ziwei'
import type { ZiweiPattern } from './ziweiPatterns'
import { blend, clamp, DEPTH_WORDS, depthOf, nearVerdict, round2, verdictOf, type Because, type StepLayer, type Verdict } from './steps'

/** A 紫微 step reading is for a 农历 time (the 运限 run by the lunar calendar) */
export type ZiweiStepWhen =
  | { kind: 'natal' }
  | { kind: 'year'; year: number }
  | { kind: 'month'; year: number; month: number }
  | { kind: 'day'; year: number; month: number; day: number }

export type PalaceBand = '强' | '偏强' | '中' | '偏弱' | '弱'

export interface PalaceScore {
  branch: string
  /** 本命 name: 命宫, 官禄 … */
  name: string
  score: number
  band: PalaceBand
  /** No 主星: the 主星 of the opposite palace are borrowed */
  borrowed: boolean
  because: string[]
}

export interface ZiweiNatal {
  /** 命宫, with its 主星 (borrowed if empty) */
  soul: PalaceScore
  /** Where the 身宫 is */
  body: string
  /** The palace of the 方面 asked about */
  aspect?: PalaceScore
  patterns: { name: string; kind: ZiweiPattern['kind'] }[]
  /** 生年四化: star → 禄权科忌, where */
  mutagens: { star: string; mutagen: string; palace: string }[]
}

export interface ZiweiSteps {
  system: 'ziwei'
  natal: ZiweiNatal
  layers: StepLayer[]
  score: number
  verdict: Verdict
  near?: Verdict
  aspect: Aspect
  when: ZiweiStepWhen
}

const BRIGHT: Record<string, number> = { 庙: 2, 旺: 1.5, 得: 1, 利: 0.5, 平: 0, 不: -0.5, 陷: -1 }
const MUT: Record<string, number> = { 禄: 1, 权: 0.75, 科: 0.5, 忌: -1.25 }
const LAYER_WORD: Record<ZiweiLayerKind, StepLayer['kind']> = { decadal: '大限', yearly: '流年', monthly: '流月', daily: '流日', hourly: '流日' }

/** The palace a 方面 is read from (lib/aspects): one, or none for 整体 */
export const ASPECT_PALACE: Record<Aspect, string | undefined> = {
  整体: undefined,
  事业: '官禄',
  财运: '财帛',
  感情: '夫妻',
  健康: '疾厄',
  学业: '父母',
}

/**
 * Bands of a palace score, by fifths of the palaces of 816 charts (1960–2007): the 三方四正 count half,
 * so most palaces score above zero (median 3.4)
 */
export const PALACE_BANDS: [number, PalaceBand][] = [
  [4.9, '强'],
  [3.9, '偏强'],
  [2.6, '中'],
  [1.2, '偏弱'],
]
/** The median palace score, the middle of the 方向 scale */
export const PALACE_MIDDLE = 3.4
export const palaceBand = (s: number): PalaceBand => PALACE_BANDS.find(([min]) => s >= min)?.[1] ?? '弱'

const palaceWord = (name: string) => (name === '命宫' ? '命宫' : `${name}宫`)
const fmt = (x: number) => (x > 0 ? `+${x}` : `${x}`)

/** What a palace holds, scored: its 主星 by brightness, 六吉 and 六煞, 生年四化 */
function own(p: ZiweiPalace): { score: number; because: string[] } {
  let score = 0
  const because: string[] = []
  for (const s of p.major) {
    const v = BRIGHT[s.brightness ?? '平'] ?? 0
    score += v
    because.push(`${s.name}${s.brightness ?? ''}${fmt(v)}`)
  }
  for (const s of p.minor) {
    if (s.luck === 'good') (score += 0.5), because.push(`${s.name}+0.5`)
    else if (s.luck === 'bad') (score -= 0.75), because.push(`${s.name}−0.75`)
  }
  for (const s of [...p.major, ...p.minor]) {
    if (s.mutagen && MUT[s.mutagen] !== undefined) (score += MUT[s.mutagen]), because.push(`${s.name}化${s.mutagen}${fmt(MUT[s.mutagen])}`)
  }
  return { score, because }
}

/** The score of a palace: what it holds, and half of what its 三方四正 hold; an empty palace borrows the opposite 主星 */
export function palaceScore(chart: ZiweiChart, branch: string): PalaceScore {
  const p = chart.palaces[branch]
  const { opposite, trines } = sanFangSiZheng(branch)
  const mine = own(p)
  let score = mine.score
  const because = [...mine.because]
  const borrowed = p.major.length === 0
  if (borrowed) {
    const o = chart.palaces[opposite]
    for (const s of o.major) {
      const v = (BRIGHT[s.brightness ?? '平'] ?? 0) * 0.5
      score += v
      because.push(`借对宫${s.name}${s.brightness ?? ''}${fmt(v)}`)
    }
  }
  for (const b of [opposite, ...trines]) {
    const o = own(chart.palaces[b])
    if (!o.score) continue
    score += o.score / 2
    because.push(`${b === opposite ? '对宫' : '三合'}${palaceWord(chart.palaces[b].name)}半分${fmt(round2(o.score / 2))}`)
  }
  score = round2(score)
  return { branch, name: p.name, score, band: palaceBand(score), borrowed, because }
}

/** Where a star sits on the 本命 board */
function starBranch(chart: ZiweiChart, star: string): string | undefined {
  return Object.values(chart.palaces).find((p) => [...p.major, ...p.minor, ...p.adjective].some((s) => s.name === star))?.branch
}

const natalName = (chart: ZiweiChart, b: string) => palaceWord(chart.palaces[b].name)

/** The 本命 basis: 命宫, 身宫, the 方面's palace, 格局, 生年四化 */
export function ziweiNatal(chart: ZiweiChart, patterns: ZiweiPattern[], aspect: Aspect = '整体'): ZiweiNatal {
  const soulBranch = Object.values(chart.palaces).find((p) => p.isSoul)!.branch
  const body = Object.values(chart.palaces).find((p) => p.isBody)!
  const target = ASPECT_PALACE[aspect]
  const tb = target && Object.values(chart.palaces).find((p) => p.name === target)?.branch
  const mutagens = Object.values(chart.palaces).flatMap((p) =>
    [...p.major, ...p.minor].flatMap((s) => (s.mutagen ? [{ star: s.name, mutagen: s.mutagen, palace: palaceWord(p.name) }] : [])),
  )
  return {
    soul: palaceScore(chart, soulBranch),
    body: palaceWord(body.name),
    aspect: tb ? palaceScore(chart, tb) : undefined,
    patterns: patterns.map((p) => ({ name: p.name, kind: p.kind })),
    mutagens,
  }
}

/** Turn a palace score into −1…1 around the median palace (4 points either way is the end of the scale) */
const norm = (s: number) => clamp((s - PALACE_MIDDLE) / 4)

interface LayerHits {
  /** 化X → 本命 branch it lands in */
  at: Partial<Record<string, string>>
}

function hitsOf(chart: ZiweiChart, layer: ZiweiLayer): LayerHits {
  const at: LayerHits['at'] = {}
  for (const [star, m] of Object.entries(layer.mutagens)) at[m] = starBranch(chart, star)
  return { at }
}

function scoreZiweiLayer(
  chart: ZiweiChart,
  layer: ZiweiLayer,
  above: ZiweiLayer[],
  aspect: Aspect,
): { score: number; because: Because[]; aspectNote?: string; ming: string } {
  const byName = Object.fromEntries(Object.entries(layer.palaceNames).map(([b, n]) => [n, b]))
  const ming = byName['命宫'] ?? layer.branch
  const mingScore = palaceScore(chart, ming)
  const word = LAYER_WORD[layer.kind]
  const because: Because[] = [
    { text: `${word}命宫在本命${natalName(chart, ming)}（${ming}），宫位分 ${mingScore.score}（${mingScore.band}）` },
  ]
  const target = ASPECT_PALACE[aspect]
  // The palace the 方面 is read from in this layer (流年官禄 = 本命哪一宫), or else this 命宫's 三方四正
  let targets: string[]
  let targetScore: number
  if (target && byName[target]) {
    targets = [byName[target]]
    const ps = palaceScore(chart, byName[target])
    targetScore = ps.score
    because.push({ text: `${word}${palaceWord(target)}在本命${natalName(chart, byName[target])}（${byName[target]}），宫位分 ${ps.score}（${ps.band}）` })
  } else {
    const { opposite, trines } = sanFangSiZheng(ming)
    targets = [ming]
    targetScore = round2([opposite, ...trines].reduce((s, b) => s + palaceScore(chart, b).score, 0) / 3)
    because.push({ text: `${word}命宫三方四正平均宫位分 ${targetScore}` })
  }
  let score = 0.4 * norm(mingScore.score) + 0.6 * norm(targetScore)

  const hits = hitsOf(chart, layer)
  let adj = 0
  const lands: string[] = []
  for (const m of ['禄', '权', '科', '忌']) {
    const b = hits.at[m]
    if (!b) continue
    const star = Object.keys(layer.mutagens).find((s) => layer.mutagens[s] === m)
    const into = targets.includes(b)
    const facing = targets.includes(sanFangSiZheng(b).opposite)
    const where = `${star}化${m}入本命${natalName(chart, b)}`
    if (into) {
      adj += MUT[m]
      lands.push(`${where}，入${target ? palaceWord(target) : '命宫'}（${fmt(MUT[m])}）`)
    } else if (facing) {
      adj += MUT[m] / 2
      // From the opposite palace a 忌 冲s; a 禄, 权 or 科 照s
      lands.push(`${where}，${m === '忌' ? '冲' : '照'}${target ? palaceWord(target) : '命宫'}（${fmt(MUT[m] / 2)}）`)
    } else lands.push(where)
  }
  because.push({ text: lands.join('；') || `${word}四化不全` })
  score += 0.3 * adj

  // 忌叠: this layer's 忌 in the same palace as, or facing, the 忌 of a layer above or of the 生年
  const ji = hits.at['忌']
  if (ji) {
    const others: { who: string; at?: string }[] = [
      ...above.map((l) => ({ who: `${LAYER_WORD[l.kind]}忌`, at: hitsOf(chart, l).at['忌'] })),
      { who: '生年忌', at: Object.values(chart.palaces).find((p) => [...p.major, ...p.minor].some((s) => s.mutagen === '忌'))?.branch },
    ]
    const stacked = others.filter((o) => o.at && (o.at === ji || o.at === sanFangSiZheng(ji).opposite))
    if (stacked.length) {
      score -= 0.4
      because.push({ text: `忌叠：${word}化忌与${stacked.map((o) => `${o.who}${o.at === ji ? '同宫' : '对冲'}`).join('、')}（${stacked.length + 1}忌）`, grade: 'B' })
    }
    const lu = [hits.at['禄'], ...above.map((l) => hitsOf(chart, l).at['禄'])]
    if (lu.includes(ji)) because.push({ text: `禄忌同宫：${natalName(chart, ji)}`, grade: 'B' })
  }

  let aspectNote: string | undefined
  if (target && byName[target]) {
    const b = byName[target]
    const ms = ['禄', '权', '科', '忌'].filter((m) => hits.at[m] === b)
    const faced = ['禄', '权', '科', '忌'].filter((m) => hits.at[m] === sanFangSiZheng(b).opposite)
    aspectNote = `${aspect}：${word}${palaceWord(target)}在本命${natalName(chart, b)}，${palaceScore(chart, b).band}${ms.length ? `；${ms.map((m) => `化${m}入`).join('、')}` : ''}${faced.length ? `；${faced.map((m) => `化${m}${m === '忌' ? '冲' : '照'}`).join('、')}` : ''}`
  }
  return { score: round2(clamp(score)), because, aspectNote, ming }
}

const isoOf = (d: SolarDay) => `${d.getYear()}-${String(d.getMonth()).padStart(2, '0')}-${String(d.getDay()).padStart(2, '0')}`
const lunarNewYear = (year: number) => LunarYear.fromYear(year).getFirstMonth().getFirstDay().getSolarDay()

/**
 * The 公历 days a 运限 layer covers, by the same 农历 the steps read it in (solarToLunar, buildHoroscope):
 * a 大限 or 流年 from 正月初一; a 流月 its 农历 month, with the 闰月 after it (a day in a 闰月 is read as
 * the month of its number, lib/ziwei buildHoroscope); a 流日 the day of that month.
 */
export function ziweiRange(kind: ZiweiLayerKind, years: number[], month = 1, day = 1): { from: string; to: string } {
  const y = years[0]
  if (kind === 'decadal' || kind === 'yearly') {
    const last = years[years.length - 1]
    return { from: isoOf(lunarNewYear(y)), to: isoOf(lunarNewYear(last + 1).next(-1)) }
  }
  const lm = LunarMonth.fromYm(y, month)
  if (kind === 'monthly') {
    const end = LunarYear.fromYear(y).getLeapMonth() === month ? LunarMonth.fromYm(y, -month) : lm
    return { from: isoOf(lm.getFirstDay().getSolarDay()), to: isoOf(end.getFirstDay().getSolarDay().next(end.getDayCount() - 1)) }
  }
  const d = lm.getFirstDay().getSolarDay().next(Math.min(day, lm.getDayCount()) - 1)
  return { from: isoOf(d), to: isoOf(d) }
}

/**
 * The step reading of a 紫微 chart: 本命, then the 运限 layers given (lib/ziwei buildHoroscope), down to
 * the one asked about. With no particular time, 本命 and the 大限 and 流年 given.
 */
export function ziweiSteps(
  chart: ZiweiChart,
  patterns: ZiweiPattern[],
  layers: Partial<Record<ZiweiLayerKind, ZiweiLayer>>,
  when: ZiweiStepWhen,
  aspect: Aspect = '整体',
): ZiweiSteps {
  const natal = ziweiNatal(chart, patterns, aspect)
  const out: StepLayer[] = []
  const soul = natal.soul
  out.push({
    kind: '本命',
    label: '本命',
    period: 'natal',
    score: round2(norm(soul.score)),
    verdict: verdictOf(norm(soul.score)),
    depth: 'full',
    because: [
      { text: `命宫${soul.branch}：${chart.palaces[soul.branch].major.map((s) => `${s.name}${s.brightness ?? ''}`).join('、') || `无主星，借对宫`}；宫位分 ${soul.score}（${soul.band}）：${soul.because.join('、')}` },
      { text: `身宫在${natal.body}` },
      { text: `生年四化：${natal.mutagens.map((m) => `${m.star}化${m.mutagen}在${m.palace}`).join('、')}` },
      ...(natal.patterns.length ? [{ text: `格局：${natal.patterns.map((p) => `${p.name}（${p.kind === 'good' ? '吉' : p.kind === 'bad' ? '凶' : '中'}）`).join('、')}` }] : []),
    ],
    aspect: natal.aspect ? `${aspect}：本命${palaceWord(natal.aspect.name)}（${natal.aspect.branch}）宫位分 ${natal.aspect.score}（${natal.aspect.band}）：${natal.aspect.because.join('、')}` : undefined,
  })

  const kinds: ZiweiLayerKind[] =
    when.kind === 'day' ? ['decadal', 'yearly', 'monthly', 'daily'] : when.kind === 'month' ? ['decadal', 'yearly', 'monthly'] : ['decadal', 'yearly']
  const above: ZiweiLayer[] = []
  const year = when.kind === 'natal' ? undefined : when.year
  // The 大限's years: with no year asked about, the 流年 given is looked for among them first
  let decadeYears: number[] = []
  for (const k of kinds) {
    const layer = layers[k]
    if (!layer) continue
    const { score, because, aspectNote, ming } = scoreZiweiLayer(chart, layer, above, aspect)
    const gz = `${layer.stem}${layer.branch}`
    const di = chart.decades.findIndex((d) => d.branch === layer.branch && d.stem === layer.stem)
    const decade = chart.decades[di]
    // With no year asked about, the 流年 given is the one whose 干支 it is, within the 大限 years
    const y =
      year ??
      (k === 'decadal'
        ? decade?.years[0]
        : (decadeYears.find((x) => yearGanzhi(x) === gz) ?? chart.decades.flatMap((d) => d.years).find((x) => yearGanzhi(x) === gz)))
    if (k === 'decadal' && decade) decadeYears = decade.years
    const mm = when.kind === 'month' || when.kind === 'day' ? String(when.month).padStart(2, '0') : ''
    const label =
      k === 'decadal'
        ? `大限 ${gz}（${decade ? `${decade.range[0]}–${decade.range[1]}岁` : ''}，命宫在本命${natalName(chart, ming)}）`
        : k === 'yearly'
          ? `流年 ${gz}（农历${y ?? ''}年）`
          : k === 'monthly'
            ? `流月 ${gz}（农历${Number(mm)}月）`
            : `流日 ${gz}（农历${Number(mm)}月${when.kind === 'day' ? when.day : ''}日）`
    const period =
      k === 'decadal' ? `d${di + 1}` : k === 'yearly' ? `${y}` : k === 'monthly' ? `${y}/m${mm}` : `${y}/m${mm}/d${when.kind === 'day' ? String(when.day).padStart(2, '0') : ''}`
    const range =
      k === 'decadal'
        ? decade && ziweiRange(k, decade.years)
        : y === undefined
          ? undefined
          : ziweiRange(k, [y], Number(mm) || 1, when.kind === 'day' ? when.day : 1)
    out.push({ kind: LAYER_WORD[k], label, ganzhi: gz, period, ...(range ? { range } : {}), score, verdict: verdictOf(score), near: nearVerdict(score), depth: 'full', because, aspect: aspectNote })
    above.push(layer)
  }

  const whole = when.kind === 'natal'
  const asked = out.length - 1
  out.forEach((l, i) => (l.depth = depthOf(i, asked, whole)))
  const timed = out.slice(1).map((l) => l.score)
  const score = timed.length ? blend(timed) : 0
  return { system: 'ziwei', natal, layers: out, score, verdict: verdictOf(score), near: nearVerdict(score), aspect, when }
}

const NUM = ['①', '②', '③', '④', '⑤', '⑥']
const whenText = (w: ZiweiStepWhen) =>
  w.kind === 'natal' ? '本命' : w.kind === 'year' ? `农历 ${w.year} 年` : w.kind === 'month' ? `农历 ${w.year} 年 ${w.month} 月` : `农历 ${w.year} 年 ${w.month} 月 ${w.day} 日`

const near = (v?: Verdict) => (v ? `，接近${v}` : '')

/** One layer of a 紫微 分步依据 */
export function ziweiLayerText(s: ZiweiSteps, i: number): string {
  const l = s.layers[i]
  const lines = [
    l.kind === '本命'
      ? `${NUM[i]} 本命：${l.because.map((b) => b.text).join('；')}。`
      : `${NUM[i]} ${l.label}：${l.verdict}${near(l.near)}。${l.because.map((b) => b.text).join('；')}。`,
  ]
  if (l.aspect) lines.push(`   ${l.aspect}。`)
  lines.push(`   （${DEPTH_WORDS[l.depth]}）`)
  return lines.join('\n')
}

export const ziweiConclusionLine = (s: ZiweiSteps) =>
  s.when.kind === 'natal' ? '' : `结论：${s.verdict}（${whenText(s.when)}${s.aspect === '整体' ? '' : `，${s.aspect}`}${near(s.near)}）`

/** The 分步依据 of a 紫微 reading, as baziStepsText */
export function ziweiStepsText(s: ZiweiSteps): string {
  return ['分步依据（程序按规则算的；方向照此写，不要改）：', ziweiConclusionLine(s), ...s.layers.map((_, i) => ziweiLayerText(s, i))].filter(Boolean).join('\n')
}
