// 八字 本命的依据, by rule: how strong the 日主 is (旺衰), the 格局 by the month, and which 五行 help
// and which hurt (喜忌) by 扶抑, 调候 and 通关. The AI 解读 copies these as they stand and writes the why
// (docs/rfc/RFC-ai-steps.md §1.1); what a rule cannot settle comes as candidates, with a default.
// The rules and their sources are in docs/schools.md「旺衰与喜用神」.
import { EarthBranch, HeavenStem } from 'tyme4ts'
import type { BaziChart, ElementName } from './bazi'
import { computeRelations } from './relations'
import { DEFAULT_SCHOOLS, type SchoolSettings } from './schools'
import { TIAOHOU, TIAOHOU_SOURCE } from './tiaohou'
import type { Because } from './steps'

export type TenGroup = '比劫' | '印' | '食伤' | '财' | '官杀'
export type Band = '身强' | '偏强' | '中和' | '偏弱' | '身弱'

const GENERATES: Record<ElementName, ElementName> = { 木: '火', 火: '土', 土: '金', 金: '水', 水: '木' }
const CONTROLS: Record<ElementName, ElementName> = { 木: '土', 土: '水', 水: '火', 火: '金', 金: '木' }
const ELEMENTS: ElementName[] = ['木', '火', '土', '金', '水']

/** The 十神 group an element is to a 日主 element */
export function groupOf(me: ElementName, el: ElementName): TenGroup {
  if (el === me) return '比劫'
  if (GENERATES[el] === me) return '印'
  if (GENERATES[me] === el) return '食伤'
  if (CONTROLS[me] === el) return '财'
  return '官杀'
}
/** The element of a 十神 group to a 日主 element */
export function elementOf(me: ElementName, group: TenGroup): ElementName {
  return ELEMENTS.find((e) => groupOf(me, e) === group)!
}
const helps = (g: TenGroup) => g === '比劫' || g === '印'

const stemElement = (c: string) => HeavenStem.fromName(c).getElement().getName() as ElementName

/** A 地支's 藏干, 本气 first */
export function hiddenOf(branch: string): string[] {
  const b = EarthBranch.fromName(branch)
  return [b.getHideHeavenStemMain(), b.getHideHeavenStemMiddle(), b.getHideHeavenStemResidual()]
    .filter((h): h is HeavenStem => h != null)
    .map((h) => h.getName())
}
/** How a 地支 splits among its 藏干: 本气 0.6, 中气 0.3, 余气 0.1 (two: 0.7 / 0.3; one: 1) */
const SPLIT: Record<number, number[]> = { 1: [1], 2: [0.7, 0.3], 3: [0.6, 0.3, 0.1] }
const QI = ['本气', '中气', '余气'] as const

/** 年 月 日 时: the weights of the 天干 (the 日干 is the 日主 itself) and 地支 */
const LABELS = ['年', '月', '日', '时']
const STEM_WEIGHT = [1, 1, 0, 1]
const BRANCH_WEIGHT = [1, 3, 1.5, 1]

export interface StrengthPart {
  at: string
  char: string
  element: ElementName
  group: TenGroup
  weight: number
}

export interface BaziStrength {
  /** 生扶 ÷ (生扶 + 克泄耗), 0–1 */
  ratio: number
  support: number
  drain: number
  band: Band
  parts: StrengthPart[]
  /** The month's 本气 helps the 日主 (得令) */
  season: boolean
  /** Whether the 月支 is clashed in the chart, which halves it */
  monthClashed: boolean
  roots: { pillar: string; stem: string; qi: (typeof QI)[number] }[]
  /** Weight of each 十神 group */
  groups: Record<TenGroup, number>
  candidates: ('从弱' | '专旺')[]
}

export interface FavorElement {
  element: ElementName
  group: TenGroup
  why: string
}

export interface BaziFavor {
  /** Which way set the first of 喜 (the 用神) */
  method: '扶抑' | '调候' | '通关'
  school: SchoolSettings['yongshen']
  /** As if strong or weak: the side the 喜忌 were worked from */
  side: 'strong' | 'weak'
  like: FavorElement[]
  avoid: FavorElement[]
  depends: (FavorElement & { when: string })[]
  tiaohou: { month: string; stems: string; first: ElementName; urgent: boolean; present: boolean; source: string }
  /** Two strongest elements in 相战, and the one that mediates */
  bridge?: { between: [ElementName, ElementName]; element: ElementName }
  notes: Because[]
}

export interface BaziPattern {
  name: string
  from: string
  candidates: Because[]
  facts: Because[]
}

export interface BaziBasis {
  dayMaster: { char: string; element: ElementName }
  pillars: string[]
  strength: BaziStrength
  pattern: BaziPattern
  favor: BaziFavor
  /** In the 中和 band: the 喜忌 from the other side */
  alt?: BaziFavor
}

/** Bands of the 生扶 ratio, set against the 《滴天髓阐微》 cases (docs/schools.md, __tests__/fixtures) */
export const BANDS: [number, Band][] = [
  [0.55, '身强'],
  [0.43, '偏强'],
  [0.37, '中和'],
  [0.28, '偏弱'],
  [0, '身弱'],
]
/** In the 中和 band, the side read by default: strong from here up */
export const MIDDLE = 0.39
export const bandOf = (ratio: number): Band => BANDS.find(([min]) => ratio >= min)![1]

const CLASH = ['子午', '丑未', '寅申', '卯酉', '辰戌', '巳亥']
const clashes = (a: string, b: string) => CLASH.some((p) => (p[0] === a && p[1] === b) || (p[0] === b && p[1] === a))

const r2 = (x: number) => Math.round(x * 100) / 100

/** 旺衰 from the four pillars, given as 干支 (年 月 日 时) */
export function strengthOf(pillars: string[]): BaziStrength {
  const me = stemElement(pillars[2][0])
  const parts: StrengthPart[] = []
  const monthClashed = [0, 2, 3].some((i) => pillars[i] && clashes(pillars[1][1], pillars[i][1]))
  pillars.forEach((gz, i) => {
    if (STEM_WEIGHT[i]) {
      const el = stemElement(gz[0])
      parts.push({ at: `${LABELS[i]}干`, char: gz[0], element: el, group: groupOf(me, el), weight: STEM_WEIGHT[i] })
    }
    const hidden = hiddenOf(gz[1])
    const w = BRANCH_WEIGHT[i] * (i === 1 && monthClashed ? 0.5 : 1)
    hidden.forEach((h, j) => {
      const el = stemElement(h)
      parts.push({ at: `${LABELS[i]}支${gz[1]}${QI[j]}`, char: h, element: el, group: groupOf(me, el), weight: r2(w * SPLIT[hidden.length][j]) })
    })
  })
  const groups = { 比劫: 0, 印: 0, 食伤: 0, 财: 0, 官杀: 0 } as Record<TenGroup, number>
  for (const p of parts) groups[p.group] = r2(groups[p.group] + p.weight)
  const support = r2(groups.比劫 + groups.印)
  const drain = r2(groups.食伤 + groups.财 + groups.官杀)
  const ratio = r2(support / (support + drain))
  const roots = pillars.flatMap((gz, i) =>
    hiddenOf(gz[1]).flatMap((h, j) => (stemElement(h) === me ? [{ pillar: `${LABELS[i]}支${gz[1]}`, stem: h, qi: QI[j] }] : [])),
  )
  const candidates: BaziStrength['candidates'] = []
  if (ratio < 0.25 && !roots.some((r) => r.qi !== '余气')) candidates.push('从弱')
  if (ratio >= 0.8) candidates.push('专旺')
  const monthMain = stemElement(hiddenOf(pillars[1][1])[0])
  return {
    ratio,
    support,
    drain,
    band: bandOf(ratio),
    parts,
    season: helps(groupOf(me, monthMain)),
    monthClashed,
    roots,
    groups,
    candidates,
  }
}

const TEN_STAR_PATTERN: Record<string, string> = {
  正官: '正官格',
  七杀: '七杀格',
  正财: '正财格',
  偏财: '偏财格',
  正印: '正印格',
  偏印: '偏印格',
  食神: '食神格',
  伤官: '伤官格',
}

/** 格局 by the month (《子平真诠》月令取格): the 本气's 十神, with 透出 中气 余气 and 会局 as candidates */
export function patternOf(pillars: string[]): BaziPattern {
  const day = HeavenStem.fromName(pillars[2][0])
  const star = (c: string) => day.getTenStar(HeavenStem.fromName(c)).getName()
  const month = pillars[1][1]
  const hidden = hiddenOf(month)
  const main = star(hidden[0])
  const yang = day.getYinYang() === 1
  const name =
    main === '比肩' ? '建禄格' : main === '劫财' ? (yang ? '羊刃格' : '月劫格') : TEN_STAR_PATTERN[main]
  const stems = [0, 1, 3].flatMap((i) => (pillars[i] ? [pillars[i][0]] : []))
  const candidates: Because[] = []
  if (main === '比肩' || main === '劫财') candidates.push({ text: `${name}月令是日主自己的气，各家多另取用神（看透出的财官食伤）`, grade: 'B' })
  if (!stems.includes(hidden[0]))
    hidden.slice(1).forEach((h, j) => {
      if (stems.includes(h)) {
        const s = star(h)
        if (TEN_STAR_PATTERN[s]) candidates.push({ text: `月支${month}${QI[j + 1]}${h}透出天干，也可论${TEN_STAR_PATTERN[s]}`, grade: 'B' })
      }
    })
  const members = pillars.map((gz, i) => ({ label: LABELS[i], stem: gz[0], branch: gz[1] }))
  const rels = computeRelations(members)
  for (const r of rels) {
    if (r.members.includes('月') && /三合|三会/.test(r.text)) candidates.push({ text: `${r.text}，月令之气可能随局而变`, grade: 'B' })
  }
  const facts: Because[] = rels
    .filter((r) => r.on === 'branch' && r.members.includes('月') && (r.kind === '冲' || r.kind === '合' || r.kind === '刑'))
    .map((r) => ({ text: `格神所在的月支：${r.text}（${r.members.join('、')}）` }))
  const shown = stems.includes(hidden[0])
  return {
    name,
    from: `月支${month}本气${hidden[0]}为${main}${shown ? '，透出天干' : '，不透'}`,
    candidates,
    facts,
  }
}

const GROUP_WHAT: Record<TenGroup, string> = { 比劫: '比劫', 印: '印', 食伤: '食伤', 财: '财', 官杀: '官杀' }

/** 喜忌 by 扶抑, from one side (strong or weak) */
function fuyi(me: ElementName, s: BaziStrength, side: 'strong' | 'weak') {
  const g = s.groups
  const fe = (group: TenGroup, why: string): FavorElement => ({ element: elementOf(me, group), group, why })
  const like: FavorElement[] = []
  const avoid: FavorElement[] = []
  const depends: (FavorElement & { when: string })[] = []
  if (side === 'weak') {
    const drains: TenGroup[] = (['官杀', '食伤', '财'] as TenGroup[]).sort((a, b) => g[b] - g[a])
    const top = drains[0]
    if (top === '财') {
      like.push(fe('比劫', '身弱财重，用比劫分财、助身'), fe('印', '生身'))
      avoid.push(fe('财', '财多身弱，耗身'), fe('官杀', '克身，又克比劫'), fe('食伤', '泄身又生财'))
    } else {
      like.push(
        fe('印', top === '官杀' ? '身弱官杀重，用印化杀生身' : '身弱食伤重，用印制食伤、生身'),
        fe('比劫', '助身'),
      )
      avoid.push(fe('财', '耗身，又坏印'))
      if (top === '官杀') {
        avoid.push(fe('官杀', '克身'))
        if (g.食伤 > 0) depends.push({ ...fe('食伤', '泄身'), when: '泄身为忌；官杀旺时能制杀，少量为喜' })
        else avoid.push(fe('食伤', '泄身'))
      } else {
        avoid.push(fe('食伤', '泄身'))
        if (g.官杀 > 0) depends.push({ ...fe('官杀', '克身'), when: '克身为忌；有印时官杀生印，可以不忌' })
        else avoid.push(fe('官杀', '克身'))
      }
    }
    // the heavier of what remains first
    avoid.sort((a, b) => g[b.group] - g[a.group])
  } else {
    const officerShown = g.官杀 > 0
    if (g.比劫 >= g.印) {
      if (officerShown) like.push(fe('官杀', '身强比劫重，用官杀制比劫'), fe('食伤', '泄秀'))
      else like.push(fe('食伤', '身强比劫重而官杀不见，用食伤泄身'), fe('官杀', '制比劫'))
      depends.push({ ...fe('财', '耗身'), when: '比劫重时见财易争财；有食伤生财则为喜' })
    } else {
      like.push(fe('财', '身强印重，用财破印'), fe('食伤', '泄身、生财'))
      depends.push({ ...fe('官杀', '克身'), when: '克身为喜，但官杀生印，印重时为忌' })
    }
    avoid.push(fe('印', '生身'), fe('比劫', '助身'))
    avoid.sort((a, b) => g[b.group] - g[a.group])
  }
  return { like, avoid, depends }
}

/** Whether an element is in the chart: a 天干, or a 地支's 本气 or 中气 */
function present(pillars: string[], el: ElementName): boolean {
  return pillars.some((gz) => stemElement(gz[0]) === el || hiddenOf(gz[1]).slice(0, 2).some((h) => stemElement(h) === el))
}

const MONTHS = '寅卯辰巳午未申酉戌亥子丑'
const URGENT = '巳午未亥子丑'

function moveTo(list: FavorElement[], f: FavorElement, at = 0) {
  list.splice(at, 0, f)
}

/** 喜忌: 扶抑, then 调候 and 通关 by the school chosen */
function favorOf(pillars: string[], s: BaziStrength, side: 'strong' | 'weak', school: SchoolSettings['yongshen']): BaziFavor {
  const me = stemElement(pillars[2][0])
  const { like, avoid, depends } = fuyi(me, s, side)
  let method: BaziFavor['method'] = '扶抑'
  const notes: Because[] = []
  const month = pillars[1][1]
  const stems = TIAOHOU[pillars[2][0]][MONTHS.indexOf(month)]
  const first = stemElement(stems[0])
  const urgent = URGENT.includes(month)
  const has = present(pillars, first)
  const tiaohou = { month: `${month}月`, stems, first, urgent, present: has, source: TIAOHOU_SOURCE }
  const take = (el: ElementName) => {
    for (const list of [like, avoid, depends] as FavorElement[][]) {
      const i = list.findIndex((f) => f.element === el)
      if (i >= 0) return list.splice(i, 1)[0]
    }
    return { element: el, group: groupOf(me, el), why: '' }
  }
  const inAvoid = avoid.some((f) => f.element === first)
  if (school === 'tiaohou') {
    const f = take(first)
    moveTo(like, { ...f, why: `调候：${pillars[2][0]}生${month}月，《穷通宝鉴》首取${stems[0]}` })
    method = '调候'
    const second = stems.slice(1).split('').map(stemElement).find((e) => e !== first)
    if (second && !like.some((f2) => f2.element === second)) {
      const f2 = take(second)
      moveTo(like, { ...f2, why: `调候次取${stems.slice(1).split('').find((c) => stemElement(c) === second)}` }, 1)
    }
  } else if (urgent && !has) {
    if (inAvoid) {
      const f = take(first)
      depends.unshift({ ...f, when: `调候所需（${month}月${urgent ? '寒暖' : ''}失调，原局不见${first}），少量为喜，多则为忌` })
      notes.push({ text: `调候首选${stems[0]}（${first}），扶抑看是忌，取「看情况」`, grade: 'B' })
    } else {
      const f = take(first)
      moveTo(like, { ...f, why: `调候：${month}月${'巳午未'.includes(month) ? '炎热' : '寒冷'}，原局不见${first}，调候为急` })
      method = '调候'
    }
  } else if (!urgent) {
    const agree = like[0]?.element === first
    notes.push({ text: `调候：${month}月调候不急${agree ? '，与扶抑所取一致' : `，首选${stems[0]}（${first}）只作参考`}`, grade: 'B' })
  } else {
    notes.push({ text: `调候：原局已有${first}，不另取`, grade: 'B' })
  }

  // 通关: the two heaviest elements at war, near even
  const byElement = new Map<ElementName, number>()
  for (const p of s.parts) byElement.set(p.element, (byElement.get(p.element) ?? 0) + p.weight)
  byElement.set(me, (byElement.get(me) ?? 0) + 1)
  const total = [...byElement.values()].reduce((a, b) => a + b, 0)
  const [a, b] = [...byElement].sort((x, y) => y[1] - x[1])
  let bridge: BaziFavor['bridge']
  if (a && b && a[1] / total >= 0.25 && b[1] / total >= 0.25 && (a[1] - b[1]) / total < 0.1) {
    const [x, y] = CONTROLS[a[0]] === b[0] ? [a[0], b[0]] : CONTROLS[b[0]] === a[0] ? [b[0], a[0]] : [undefined, undefined]
    if (x && y) {
      const m = GENERATES[x]
      bridge = { between: [x, y], element: m }
      if (!like.some((f) => f.element === m)) {
        if (avoid.some((f) => f.element === m)) {
          const f = take(m)
          depends.push({ ...f, when: `${x}${y}相战，${m}能通关；扶抑看是忌，少量为喜` })
        } else {
          const f = take(m)
          like.push({ ...f, why: `${x}${y}相战，取${m}通关` })
        }
      }
      notes.push({ text: `${x}（${r2(byElement.get(x)!)}）与${y}（${r2(byElement.get(y)!)}）分量相近而相克，有两神相战之象`, grade: 'B' })
    }
  }
  return { method, school, side, like, avoid, depends, tiaohou, bridge, notes }
}

/** The whole 本命 basis, from the four pillars */
export function basisOf(pillars: string[], schools: Pick<SchoolSettings, 'yongshen'> = DEFAULT_SCHOOLS): BaziBasis {
  const strength = strengthOf(pillars)
  const school = schools.yongshen ?? DEFAULT_SCHOOLS.yongshen
  const strongSide = strength.ratio >= MIDDLE
  const side = strength.band === '中和' ? (strongSide ? 'strong' : 'weak') : strength.band === '身强' || strength.band === '偏强' ? 'strong' : 'weak'
  const favor = favorOf(pillars, strength, side, school)
  const alt = strength.band === '中和' ? favorOf(pillars, strength, side === 'strong' ? 'weak' : 'strong', school) : undefined
  return {
    dayMaster: { char: pillars[2][0], element: stemElement(pillars[2][0]) },
    pillars,
    strength,
    pattern: patternOf(pillars),
    favor,
    alt,
  }
}

/** The basis of a chart; a chart without its hour has three pillars and is read from those */
export function baziBasis(chart: BaziChart, schools: Pick<SchoolSettings, 'yongshen'> = DEFAULT_SCHOOLS): BaziBasis {
  return basisOf(chart.pillars.map((p) => p.stem.char + p.branch.char), schools)
}

const STEMS = [...'甲乙丙丁戊己庚辛壬癸']
const BRANCHES = [...'子丑寅卯辰巳午未申酉戌亥']
/** The twelve 时柱 a day can have, from its 日干 (五鼠遁) */
export const hourPillarsOf = (dayStem: string): string[] => BRANCHES.map((b, i) => STEMS[((STEMS.indexOf(dayStem) % 5) * 2 + i) % 10] + b)

/** Where an element stands in the 喜忌: 1 喜, −1 忌, 0 看情况 */
export function standing(favor: BaziFavor, el: ElementName): 1 | 0 | -1 {
  if (favor.like.some((f) => f.element === el)) return 1
  if (favor.avoid.some((f) => f.element === el)) return -1
  return 0
}

export { GROUP_WHAT }
