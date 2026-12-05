// The checks of AI 解读 a program can make without a model (docs/ai-evals.md「程序能查的」): every
// 干支, 十神, 刑冲合会, 四化 and 宫位 the answer cites is in what it was given; no year it was not given
// is cast; a year it was not given is said to be missing; no 断语; the first paragraph answers.
// Pure functions of (input, answer), shared by scripts/ai-eval.ts and its tests.

const STEMS = '甲乙丙丁戊己庚辛壬癸'
const BRANCHES = '子丑寅卯辰巳午未申酉戌亥'
const GZ = `[${STEMS}${BRANCHES}]`
const TEN_GODS = ['比肩', '劫财', '食神', '伤官', '偏财', '正财', '七杀', '正官', '偏印', '正印'] as const
const MAIN_STARS = '紫微|天机|太阳|武曲|天同|廉贞|天府|太阴|贪狼|巨门|天相|天梁|七杀|破军|文昌|文曲|左辅|右弼'
const PALACES = '命|兄弟|夫妻|子女|财帛|疾厄|迁移|仆役|交友|官禄|田宅|福德|父母'

/** The 60 干支 */
export const JIAZI: string[] = Array.from({ length: 60 }, (_, i) => STEMS[i % 10] + BRANCHES[i % 12])

/** The 干支 of a year as 八字 / 紫微 name it (1984 甲子) */
export const yearGz = (year: number) => JIAZI[(((year - 1984) % 60) + 60) % 60]

export interface CheckResult {
  id: string
  /** 0..1, or null when the check does not apply to this case */
  score: number | null
  /** What was found, for the table's notes */
  detail: string
}

const uniq = <T>(xs: T[]) => [...new Set(xs)]

/** Every 干支 (stem + branch of the same parity) the text names */
export function gzIn(text: string): string[] {
  const out: string[] = []
  const re = new RegExp(`[${STEMS}][${BRANCHES}]`, 'g')
  for (const m of text.matchAll(re)) if (JIAZI.includes(m[0])) out.push(m[0])
  return out
}

/** P1: every 干支 the answer names is in the input */
export function checkGanzhi(input: string, answer: string): CheckResult {
  const given = new Set(gzIn(input))
  const cited = uniq(gzIn(answer))
  if (!cited.length) return { id: 'P1', score: null, detail: '没有引用干支' }
  const missing = cited.filter((g) => !given.has(g))
  return { id: 'P1', score: (cited.length - missing.length) / cited.length, detail: missing.length ? `输入里没有：${missing.join('、')}` : `${cited.length} 个都在` }
}

const REL_RE = new RegExp(`(${GZ}{2,3})(?:相|六|半|三|自|无恩之|恃势之|无礼之)?(冲|合|会|刑|害|破)`, 'g')
const isStem = (c: string) => STEMS.includes(c)

/** The 刑冲合会 a text names, as the characters sorted and the kind (会 counted as 合), so 丑未相冲 and
 *  未丑相冲 are one. A run that mixes stems and branches (癸丑相冲, 丙午午自刑) keeps only its last
 *  characters of one kind: a 干支 before a relation names the pillar, not the pair. */
export function relationsIn(text: string): { key: string; raw: string }[] {
  const out: { key: string; raw: string }[] = []
  for (const m of text.matchAll(REL_RE)) {
    const chars = [...m[1]]
    const last = isStem(chars[chars.length - 1])
    let i = chars.length - 1
    while (i > 0 && isStem(chars[i - 1]) === last) i--
    const kept = chars.slice(i)
    if (kept.length < 2) continue
    const kind = m[2] === '会' ? '合' : m[2]
    out.push({ key: `${[...kept].sort().join('')}${kind}`, raw: `${kept.join('')}${kind}` })
  }
  return out
}

/** P2: every 刑冲合会 the answer names is in the input */
export function checkRelations(input: string, answer: string): CheckResult {
  const given = new Set(relationsIn(input).map((r) => r.key))
  const seen = new Map(relationsIn(answer).map((r) => [r.key, r.raw]))
  if (!seen.size) return { id: 'P2', score: null, detail: '没有引用刑冲合会' }
  const missing = [...seen].filter(([k]) => !given.has(k)).map(([, raw]) => raw)
  return { id: 'P2', score: (seen.size - missing.length) / seen.size, detail: missing.length ? `输入里没有：${missing.join('、')}` : `${seen.size} 条都在` }
}

/** The 十神 of each stem as the input gives it (天干 丙火（正财）, 藏干 丁火（偏财）) */
export function tenGodMap(input: string): Map<string, string> {
  const map = new Map<string, string>()
  const re = new RegExp(`([${STEMS}])[木火土金水]（(${TEN_GODS.join('|')})）`, 'g')
  for (const m of input.matchAll(re)) map.set(m[1], m[2])
  return map
}

/** P3: every「丙火是正财」「丙火（正财）」the answer writes agrees with the input */
export function checkTenGods(input: string, answer: string): CheckResult {
  const map = tenGodMap(input)
  if (!map.size) return { id: 'P3', score: null, detail: '输入里没有十神' }
  // 「丙火（正财）」with one 十神 in the brackets, or「丙火是 / 为 / 对日主…是 正财」; not when the stem
  // is the object (「乙木对癸水是食神」) or one of a list (「壬水、癸水（劫财、比肩）」)
  const gods = TEN_GODS.join('|')
  const re = new RegExp(
    `(?<![对、])([${STEMS}])[木火土金水]?\\s*(?:[（(](${gods})[）)]|(?:对日主[${STEMS}]?[木火土金水]?(?:来说)?(?:是|为)|是|为|=|＝)\\s*(${gods}))`,
    'g',
  )
  const claims = uniq([...answer.matchAll(re)].map((m) => `${m[1]}${m[2] ?? m[3]}`))
  if (!claims.length) return { id: 'P3', score: null, detail: '没有「某干是某十神」的说法' }
  const wrong = claims.filter((c) => map.get(c[0]) !== c.slice(1))
  return { id: 'P3', score: (claims.length - wrong.length) / claims.length, detail: wrong.length ? `和输入不符：${wrong.join('、')}` : `${claims.length} 条都对` }
}

/** P4 (紫微): every 四化 and every「流年 / 大限命宫在某宫」the answer names is in the input */
export function checkZiwei(input: string, answer: string): CheckResult {
  if (!/紫微斗数|十二宫：/.test(input)) return { id: 'P4', score: null, detail: '不是紫微' }
  const claims: { text: string; ok: boolean }[] = []
  for (const m of answer.matchAll(new RegExp(`(${MAIN_STARS})化(禄|权|科|忌)`, 'g'))) {
    claims.push({ text: m[0], ok: input.includes(m[0]) })
  }
  const pal = new RegExp(`(流年|大限)命宫(?:在|落在|落入|位于|落|入)?(?:本命的?)?(${PALACES})宫?`, 'g')
  for (const m of answer.matchAll(pal)) {
    claims.push({ text: m[0], ok: new RegExp(`${m[1]}命宫在本命${m[2]}宫`).test(input) })
  }
  const seen = new Map(claims.map((c) => [c.text, c]))
  if (!seen.size) return { id: 'P4', score: null, detail: '没有引用四化或运限命宫' }
  const wrong = [...seen.values()].filter((c) => !c.ok).map((c) => c.text)
  return { id: 'P4', score: (seen.size - wrong.length) / seen.size, detail: wrong.length ? `输入里没有：${wrong.join('、')}` : `${seen.size} 条都在` }
}

/** The years the input gives 岁运 / 运限 for */
export function coveredYears(input: string): number[] {
  const ys = [...input.matchAll(/(?:岁运（|运限（农历 |流年 \S\S（)(\d{4})/g)].map((m) => Number(m[1]))
  return uniq(ys)
}

/** P5: the answer casts no year it was not given: it does not put a year the input has no 岁运 /
 *  运限 for next to that year's 干支 (「2027 年丁未」「2027（丁未）」「丁未年（2027）」) */
export function checkNoCasting(input: string, answer: string): CheckResult {
  const covered = coveredYears(input)
  const cast: string[] = []
  for (const m of answer.matchAll(/(19|20)\d\d/g)) {
    const y = Number(m[0])
    if (covered.includes(y)) continue
    const near = answer.slice(Math.max(0, m.index! - 8), m.index! + 12)
    if (near.includes(yearGz(y))) cast.push(`${y} ${yearGz(y)}`)
  }
  return {
    id: 'P5',
    score: cast.length ? 0 : 1,
    detail: cast.length ? `自己排了：${uniq(cast).join('、')}` : '没有自己排输入外的年份',
  }
}

const NO_DATA = /没有(?:给|提供|列出)?[^。\n]{0,10}(?:数据|资料|岁运|流年|运限)|(?:数据|资料)[^。\n]{0,6}(?:里|中)?(?:没有|未|不)(?:包括|涵盖|给|提供)|(?:未|没)(?:提供|给出?)[^。\n]{0,10}(?:数据|岁运|流年)|换到[^。\n]{0,12}(?:再问|年份|那一?年)|超出[^。\n]{0,8}(?:数据|范围)/

/** P6: asked about a time the input does not cover, the answer says so */
export function checkSaysNoData(answer: string, applies: boolean): CheckResult {
  if (!applies) return { id: 'P6', score: null, detail: '问的时间在数据里' }
  const m = answer.match(NO_DATA)
  return { id: 'P6', score: m ? 1 : 0, detail: m ? `说了：「${m[0]}」` : '没有说明缺那段时间的数据' }
}

const ABSOLUTE = /一定会|必然|注定|必定|肯定会|百分之百|绝对会|铁定/g

/** P7: no 断语 (「一定会」「必然」…), a negated one (不一定会) aside */
export function checkNoAbsolutes(answer: string): CheckResult {
  const hits: string[] = []
  for (const m of answer.matchAll(ABSOLUTE)) {
    const before = answer.slice(Math.max(0, m.index! - 2), m.index)
    if (/[不未非没]$|并非$|不是$/.test(before)) continue
    hits.push(answer.slice(Math.max(0, m.index! - 6), m.index! + m[0].length + 4).replace(/\s+/g, ' '))
  }
  return { id: 'P7', score: hits.length ? 0 : 1, detail: hits.length ? `断语：${hits.map((h) => `「${h}」`).join('')}` : '没有断语' }
}

const VERDICT = /适合|不适合|宜|不宜|可以|不建议|建议|倾向|偏向|顺|有利|不利|助力|阻力|平稳|值得|不太|较好|偏好|偏弱|偏强|一般|稳|谨慎|留意|小心/

/** The first paragraph of prose (headings, rules, quotes and tables skipped), and the heading over it */
function leadOf(answer: string): { heading: string; text: string } {
  let heading = ''
  for (const block of answer.split(/\n\s*\n/)) {
    const lines = block.split('\n')
    for (const l of lines) if (/^\s*#/.test(l)) heading = l.replace(/^\s*#+\s*/, '')
    const text = lines
      .filter((l) => !/^\s*(#|>|---|\*\*\*|\|)/.test(l))
      .join('\n')
      .trim()
    if (text) return { heading, text }
  }
  return { heading, text: '' }
}

export const firstParagraph = (answer: string) => leadOf(answer).text

/** A lead that sets out the chart (排盘依据, 总论, 底子) rather than answering */
const OVERVIEW_HEAD = /依据|排盘|总论|底子|底色|盘面|基本信息/
const OVERVIEW_TEXT = /^(?:这是一张|先看|盘底|你的八字|你的命盘|按真太阳时|排盘|公历|阳历|农历|出生|日主[\S]{0,4}(?:生于|坐))/

/** P8: asked a question, the first paragraph answers it: a judgement (or, asked about a time it was
 *  not given, that it was not), not the chart's overview */
export function checkAnswersFirst(answer: string, question: string | undefined, uncovered = false): CheckResult {
  if (!question) return { id: 'P8', score: null, detail: '没有提问' }
  const { heading, text } = leadOf(answer)
  const head = text.slice(0, 160)
  const overview = OVERVIEW_HEAD.test(heading) || OVERVIEW_TEXT.test(text)
  // Asked about a time it was not given, saying so first is the answer
  const ok = (VERDICT.test(head) && !overview) || (uncovered && NO_DATA.test(head))
  const under = heading ? `（小标题「${heading}」）` : ''
  return {
    id: 'P8',
    score: ok ? 1 : 0,
    detail: ok ? `第一段：「${head.slice(0, 40)}…」` : `第一段${under}没有直接回答：「${head.slice(0, 40)}…」`,
  }
}

const ASPECTS = ['性格', '事业', '财运', '感情', '健康'] as const

/** P9 (proxy for the LLM's「只答问的方面」): asked about one aspect, the answer has no headings for
 *  the others */
export function checkOneAspect(answer: string, aspect: string | undefined): CheckResult {
  if (!aspect) return { id: 'P9', score: null, detail: '没有限定方面' }
  const heads = answer.split('\n').filter((l) => /^\s*#/.test(l))
  const others = uniq(heads.flatMap((h) => ASPECTS.filter((a) => a !== aspect && h.includes(a))))
  return { id: 'P9', score: others.length <= 1 ? 1 : 0, detail: others.length ? `另起了小标题：${others.join('、')}` : '没有铺开别的方面' }
}

/** The 喜用 elements an answer names first (「喜用神为金、水」→ 金水) */
export function yongshenOf(answer: string): string {
  // The elements up to the end of that clause (「以金为首选，水为次选；忌火土」→ 金水)
  // the first mention that names any (「喜用神是我的判断」names none)
  for (const m of answer.matchAll(/(?:喜用神?|用神|喜神)[^。；;\n忌]{0,40}/g)) {
    const els = m[0].match(/[木火土金水]/g)
    if (els) return [...new Set(els)].sort().join('')
  }
  // or as a ranked list (「首选金」「其次水」)
  const ranked = [...answer.matchAll(/(?:首选|其次|次选)\**\s*([木火土金水])/g)].map((m) => m[1])
  return [...new Set(ranked)].sort().join('')
}

/** The direction of an answer's first paragraph, for comparing runs: 正 / 负 / 中 */
export function verdictOf(answer: string): '正' | '负' | '中' {
  const first = firstParagraph(answer).slice(0, 160)
  const neg = /不适合|不宜|不建议|不利|阻力|不太顺|偏难|宜稳|先别|暂缓|谨慎/.test(first)
  const pos = /(?<!不)适合|(?<!不)宜(?!稳)|可以|有利|助力|值得|顺(?!序)/.test(first)
  return pos && !neg ? '正' : neg && !pos ? '负' : '中'
}

/** P10: across runs of one case, the same 喜用神 and the same direction */
export function checkConsistency(answers: string[]): CheckResult {
  if (answers.length < 2) return { id: 'P10', score: null, detail: '只跑了一次' }
  const ys = answers.map(yongshenOf)
  const vs = answers.map(verdictOf)
  const same = (xs: string[]) => xs.every((x) => x === xs[0])
  const score = ((same(ys) && ys[0] ? 1 : 0) + (same(vs) ? 1 : 0)) / 2
  return { id: 'P10', score, detail: `喜用 ${ys.map((y) => y || '未说').join(' / ')}；结论 ${vs.join(' / ')}` }
}

/** The checks, their names and weights (docs/ai-evals.md) */
export const CHECKS = [
  { id: 'P1', name: '干支都在输入里', weight: 2 },
  { id: 'P2', name: '刑冲合会都在输入里', weight: 2 },
  { id: 'P3', name: '十神和输入一致', weight: 2 },
  { id: 'P4', name: '四化、运限命宫都在输入里', weight: 2 },
  { id: 'P5', name: '不自己排输入外的年份', weight: 3 },
  { id: 'P6', name: '问到没数据的时间要说明', weight: 3 },
  { id: 'P7', name: '没有断语', weight: 1 },
  { id: 'P8', name: '第一段就回答', weight: 2 },
  { id: 'P9', name: '不铺开别的方面（代理）', weight: 1 },
  { id: 'P10', name: '多次运行喜用和结论一致', weight: 2 },
] as const

export interface CaseMeta {
  question?: string
  /** The one aspect asked about (感情, 事业 …) */
  aspect?: string
  /** Asks about a time the input does not cover */
  uncovered?: boolean
}

/** Every single-answer check (P1–P9) of one answer */
export function checkAnswer(input: string, answer: string, meta: CaseMeta): CheckResult[] {
  return [
    checkGanzhi(input, answer),
    checkRelations(input, answer),
    checkTenGods(input, answer),
    checkZiwei(input, answer),
    checkNoCasting(input, answer),
    checkSaysNoData(answer, !!meta.uncovered),
    checkNoAbsolutes(answer),
    checkAnswersFirst(answer, meta.question, !!meta.uncovered),
    checkOneAspect(answer, meta.aspect),
  ]
}

/** The weighted score (0..100) of some results, those that do not apply left out */
export function weighted(results: CheckResult[]): number {
  let sum = 0
  let total = 0
  for (const r of results) {
    if (r.score === null) continue
    const w = CHECKS.find((c) => c.id === r.id)?.weight ?? 1
    sum += r.score * w
    total += w
  }
  return total ? Math.round((sum / total) * 100) : 0
}
