// The checks of AI 解读 a program can make without a model (docs/ai-evals.md「程序能查的」): every
// 干支, 十神, 刑冲合会, 四化 and 宫位 the answer cites is in what it was given; no year it was not given
// is cast; a year it was not given is said to be missing; no 断语; the first paragraph answers; the
// 方向 and the 喜用 are the program's. Pure functions of (input, answer), shared by the web's 分步推演
// (verifyLayer, docs/rfc/RFC-ai-steps.md §3.5), the skill's `chart.mjs verify` and scripts/ai-eval.ts.
import { VERDICTS, type Verdict } from '../steps'
import { splitLayer } from './split'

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
  /** What failed, in plain words for the reader (a template for t() and its values), when it failed */
  plain?: Plain
}

/** A line for the reader: `text` is the Chinese template the panel hands t(), `vars` its values;
 *  `rerun`: writing it again may fix it (the panel adds how) */
export interface Plain {
  text: string
  vars?: Record<string, string>
  rerun: boolean
}

const plain = (text: string, vars?: Record<string, string>): Plain => ({ text, vars, rerun: true })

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
  return {
    id: 'P1',
    score: (cited.length - missing.length) / cited.length,
    detail: missing.length ? `输入里没有：${missing.join('、')}` : `${cited.length} 个都在`,
    ...(missing.length ? { plain: plain('AI 写了程序没给它的干支（{list}），可能是自己推的', { list: missing.join('、') }) } : {}),
  }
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
  return {
    id: 'P2',
    score: (seen.size - missing.length) / seen.size,
    detail: missing.length ? `输入里没有：${missing.join('、')}` : `${seen.size} 条都在`,
    ...(missing.length ? { plain: plain('AI 写了程序没列出的刑冲合会（{list}）', { list: missing.join('、') }) } : {}),
  }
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
  const said = wrong.map((c) => `${c[0]}是${c.slice(1)}`).join('、')
  const right = wrong.map((c) => `${c[0]}是${map.get(c[0])}`).join('、')
  return {
    id: 'P3',
    score: (claims.length - wrong.length) / claims.length,
    detail: wrong.length ? `和输入不符：${wrong.join('、')}` : `${claims.length} 条都对`,
    ...(wrong.length ? { plain: plain('AI 把十神说错了：写成{said}，程序算的是{right}', { said, right }) } : {}),
  }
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
  return {
    id: 'P4',
    score: (seen.size - wrong.length) / seen.size,
    detail: wrong.length ? `输入里没有：${wrong.join('、')}` : `${seen.size} 条都在`,
    ...(wrong.length ? { plain: plain('AI 说的四化或运限命宫和盘上不一样（{list}）', { list: wrong.join('、') }) } : {}),
  }
}

/** The years the input gives 岁运 / 运限 for */
export function coveredYears(input: string): number[] {
  const ys = [...input.matchAll(/(?:岁运（|运限（农历 ?|流年 \S\S（(?:农历 ?)?)(\d{4})/g)].map((m) => Number(m[1]))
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
    ...(cast.length ? { plain: plain('AI 自己推了程序没给它的年份（{list}）', { list: uniq(cast).join('、') }) } : {}),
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
const ABSOLUTE_ONE = new RegExp(ABSOLUTE.source)

/** P7: no 断语 (「一定会」「必然」…), a negated one (不一定会) aside */
export function checkNoAbsolutes(answer: string): CheckResult {
  const hits: string[] = []
  for (const m of answer.matchAll(ABSOLUTE)) {
    const before = answer.slice(Math.max(0, m.index! - 2), m.index)
    if (/[不未非没]$|并非$|不是$/.test(before)) continue
    hits.push(answer.slice(Math.max(0, m.index! - 6), m.index! + m[0].length + 4).replace(/\s+/g, ' '))
  }
  const words = uniq(hits.map((h) => h.match(ABSOLUTE_ONE)?.[0] ?? h))
  return {
    id: 'P7',
    score: hits.length ? 0 : 1,
    detail: hits.length ? `断语：${hits.map((h) => `「${h}」`).join('')}` : '没有断语',
    ...(hits.length ? { plain: { text: 'AI 用了太绝对的说法（{list}），命理只说倾向，读的时候打个折扣', vars: { list: words.map((w) => `「${w}」`).join('') }, rerun: false } } : {}),
  }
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
  // Asked what the 喜用 are, naming them is the answer
  // The fixed opening 「结论：X。」 is the program's verdict copied as asked: it answers, whatever X is (平 too)
  const answers = /^[*_\s]*结论[*_]*[：:]/.test(text) || VERDICT.test(head) || (/喜用|用神/.test(question) && /喜用|用神/.test(head))
  const ok = (answers && !overview) || (uncovered && NO_DATA.test(head))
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
  // the asides in brackets and the clauses that call something 忌 or 看情况 left out
  // (「以金（印）为主、水为辅，木、火是忌，土要看情况」→ 金水)
  const plain = answer.replace(/（[^）]*）|\([^)]*\)/g, '')
  for (const m of plain.matchAll(/(?:喜用神?|用神|喜神)[^。；;\n]{0,40}/g)) {
    const cut = /忌|不喜|看情况/
    // a colon after the elements, or a clause about a year, starts something else
    // (「喜用神是金和水，2026 年对你偏阻力：流年火旺」「…，今年丙午流年火旺」→ 金水)
    const first = m[0].search(/[木火土金水]/)
    const colon = first < 0 ? -1 : m[0].slice(first).search(/[：:]/)
    const clauses = (colon < 0 ? m[0] : m[0].slice(0, first + colon)).split(/[，,]/)
    const end = clauses.findIndex((c, i) => i > 0 && /\d{4}|今年|明年|流年|大运/.test(c))
    const kept = (end < 0 ? clauses : clauses.slice(0, end)).filter((c, i) => i === 0 || !cut.test(c))
    const els = kept.map((c) => c.split(cut)[0]).join('').match(/[木火土金水]/g)
    if (els) return [...new Set(els)].sort().join('')
  }
  // or as a ranked list (「首选金」「其次水」)
  const ranked = [...answer.matchAll(/(?:首选|其次|次选)\**\s*([木火土金水])/g)].map((m) => m[1])
  return [...new Set(ranked)].sort().join('')
}

/** The direction of an answer's first paragraph by its wording (before 结论： was asked for): 正 / 负 / 中 */
export function verdictOf(answer: string): '正' | '负' | '中' {
  const first = firstParagraph(answer).slice(0, 160)
  const neg = /不适合|不宜|不建议|不利|阻力|不太顺|偏难|宜稳|先别|暂缓|谨慎/.test(first)
  const pos = /(?<!不)适合|(?<!不)宜(?!稳)|可以|有利|助力|值得|顺(?!序)/.test(first)
  return pos && !neg ? '正' : neg && !pos ? '负' : '中'
}

const VERDICT_WORD = `(${[...VERDICTS].sort((a, b) => b.length - a.length).join('|')})`

/** The 方向 word after a fixed opening (结论：, 方向：) at the start of an answer, markup aside */
export function leadWord(answer: string, opening = '结论'): Verdict | undefined {
  const head = answer.replace(/^[\s#>*_]+/, '').slice(0, 40)
  const m = head.match(new RegExp(`^\\**${opening}\\**[：:]\\s*\\**${VERDICT_WORD}`))
  return m?.[1] as Verdict | undefined
}

/** P10: across runs of one case, the same 方向 word after 「结论：」 and the same 喜用 */
export function checkConsistency(answers: string[], withLead = true): CheckResult {
  if (answers.length < 2) return { id: 'P10', score: null, detail: '只跑了一次' }
  const ys = answers.map(yongshenOf)
  const vs = answers.map((a) => leadWord(a) ?? '')
  const same = (xs: string[]) => xs.every((x) => x === xs[0])
  // A 紫微 reading names no 喜用; a natal one (no 「结论：」 asked for) has no 方向 to compare
  const parts = [...(ys.some(Boolean) ? [ys] : []), ...(withLead ? [vs] : [])].map((xs) => (same(xs) && xs[0] ? 1 : 0))
  const score = parts.length ? parts.reduce<number>((a, b) => a + b, 0) / parts.length : 0
  return { id: 'P10', score, detail: `喜用 ${ys.map((y) => y || '未说').join(' / ')}；结论 ${vs.map((v) => v || '没有「结论：」').join(' / ')}` }
}

/** P11: the answer opens with the program's fixed opening, word for word (「方向：偏阻力」) */
export function checkLead(answer: string, expected: string | undefined): CheckResult {
  if (!expected) return { id: 'P11', score: null, detail: '没有给方向' }
  const [opening, word] = expected.split('：')
  const head = answer.replace(/^[\s#>*_]+/, '').replace(/\*\*/g, '').slice(0, 40)
  const m = head.match(new RegExp(`^${opening}[：:]\\s*(\\S+?)[。，,.；;\\s]`))
  if (!m) return { id: 'P11', score: 0, detail: `第一句没有以「${opening}：」开头`, plain: plain('AI 没有照固定格式开头（第一句应是「{lead}」）', { lead: expected }) }
  return m[1] === word
    ? { id: 'P11', score: 1, detail: `${opening}：${word}` }
    : { id: 'P11', score: 0, detail: `写成了「${opening}：${m[1]}」，程序给的是「${word}」`, plain: plain('AI 写的「{said}」和程序算的「{word}」不一样', { said: m[1], word }) }
}

const ELEMENTS = '木火土金水'

/** Where a clause about the 喜用 turns to something else: a colon, a time (今年, 流年, 大运 …), 遇 / 逢, a turn */
const FAVOR_STOP = /[：:]|今年|明年|去年|今天|当天|这一?年|这个月|本月|流年|大运|流月|流日|岁运|遇|逢|碰到|走到|但|不过|却|可是/

/** The elements an answer calls 喜用, 用神 or 喜神, each with its sentence */
export function favoredIn(answer: string): { element: string; sentence: string }[] {
  const out: { element: string; sentence: string }[] = []
  // asides in brackets are not what it calls 喜用 (「金和水（金生身、制住过重的木）」)
  const plain = answer.replace(/（[^）]*）|\([^)]*\)/g, '')
  for (const sentence of plain.split(/[。！？\n]/)) {
    for (const m of sentence.matchAll(/(?:喜用神?|用神|喜神)[^；;，,忌]{0,24}|(?:以|取)([木火土金水、和与]{1,7})为(?:喜用|用神|喜)/g)) {
      // Only the elements this clause calls 喜用, not those it calls 忌 or says are not; the clause
      // ends where it turns to a time or a turn (「喜用神金水的你今年遇丙午火旺」→ 金水)
      const clause = m[0].replace(/(?:不是|并非|而非)[木火土金水、和与]+/g, '').split(FAVOR_STOP)[0]
      for (const el of clause.match(new RegExp(`[${ELEMENTS}]`, 'g')) ?? []) out.push({ element: el, sentence })
    }
  }
  return out
}

/** P12: every element the answer calls 喜用 is in the program's 喜 (or, said as the 备选, the other side's); none of the 忌 is */
export function checkFavor(answer: string, favor?: { like: string[]; avoid: string[]; altLike?: string[] }): CheckResult {
  if (!favor) return { id: 'P12', score: null, detail: '没有喜忌' }
  const said = favoredIn(answer)
  if (!said.length) return { id: 'P12', score: null, detail: '没有说喜用' }
  const wrong = said.filter(
    ({ element, sentence }) =>
      favor.avoid.includes(element) || (!favor.like.includes(element) && !((favor.altLike ?? []).includes(element) && sentence.includes('备选'))),
  )
  const els = (xs: { element: string }[]) => [...new Set(xs.map((w) => w.element))].join('、')
  const avoided = wrong.filter((w) => favor.avoid.includes(w.element))
  if (avoided.length) {
    return {
      id: 'P12',
      score: 0,
      detail: `把忌的五行说成了喜用：${els(wrong)}`,
      plain: plain('AI 的说法和程序算的喜忌对不上（程序算{el}是忌）', { el: els(avoided) }),
    }
  }
  return wrong.length
    ? {
        id: 'P12',
        score: 0,
        detail: `喜用不在程序给的「喜」里：${els(wrong)}`,
        plain: plain('AI 说的喜用（{el}）不在程序算的「喜」里（程序算的喜是{like}）', { el: els(wrong), like: favor.like.join('、') }),
      }
    : { id: 'P12', score: 1, detail: `喜用 ${[...new Set(said.map((s) => s.element))].join('、')} 都在「喜」里` }
}

const GOOD_WORDS = /有利|助力|利于|好事|顺利|加分|帮你|帮到|是好的/
const BAD_WORDS = /不利|阻力|麻烦|坏事|减分|拖累|压力大|受阻/
const TURN = /但|不过|然而|却|只是|虽/
// Words that already put a relation on the bad side (「木是你的忌，这会把一部分助力抵掉」「这一条是坏的，帮你的那股力被打散」「属于坏：帮身的壬水被冲到」)
const HARM_HINT = /忌|抵掉|抵消|削弱|减弱|冲淡|打折|坏的|属于坏|打散|被冲|受冲|冲击/

/** The relations the 依据 marks as 帮 or 坏, keyed as relationsIn keys them */
export function helpHarmOf(basis: string): { help: Set<string>; harm: Set<string> } {
  const help = new Set<string>()
  const harm = new Set<string>()
  for (const part of basis.split(/[；\n]/)) {
    const verdict = /[，：]帮(?:[，。；）]|$)/.test(part) ? help : /[，：]坏(?:[，。；）]|$)/.test(part) ? harm : null
    if (!verdict) continue
    for (const r of relationsIn(part)) verdict.add(r.key)
  }
  return { help, harm }
}

/** H: no relation the 依据 marks 坏 is called good in the same sentence (nor 帮 bad), unless the sentence turns */
export function checkHelpHarm(basis: string, answer: string): CheckResult {
  const { help, harm } = helpHarmOf(basis)
  if (!help.size && !harm.size) return { id: 'H', score: null, detail: '依据里没有帮坏' }
  const flipped: string[] = []
  for (const sentence of answer.split(/[。！？\n]/)) {
    if (TURN.test(sentence)) continue
    for (const r of relationsIn(sentence)) {
      if (harm.has(r.key) && GOOD_WORDS.test(sentence) && !BAD_WORDS.test(sentence) && !HARM_HINT.test(sentence)) flipped.push(`${r.raw}（依据：坏）`)
      if (help.has(r.key) && BAD_WORDS.test(sentence) && !GOOD_WORDS.test(sentence)) flipped.push(`${r.raw}（依据：帮）`)
    }
  }
  return flipped.length
    ? {
        id: 'H',
        score: 0,
        detail: `说反了：${[...new Set(flipped)].join('、')}`,
        plain: plain('AI 把程序算作不利的关系说成了有利（或反过来）：{list}', { list: [...new Set(flipped)].join('、') }),
      }
    : { id: 'H', score: 1, detail: '帮坏没有说反' }
}

const REF_NAMES = /天乙贵人|贵人|驿马|将星|禄神|桃花|红鸾|天喜|文昌|华盖|羊刃|空亡/
const UP_WORDS = /有利|助力|顺利|转好|转顺|化解|逢凶化吉|吉利|好运|加分|贵人相助|不用担心|无碍/
const DOWN_WORDS = /不利|阻力|受阻|麻烦|凶|减分|拖累|不顺/

/**
 * S: a 神煞 or 空亡 the 依据 gives as a reference is not used to turn the 方向: a sentence that names
 * one and calls a 偏阻力 / 阻力 layer good (or a 助力 one bad), with no turn in it, fails.
 */
export function checkShensha(basis: string, answer: string, lead: string | undefined): CheckResult {
  if (!/参考（各家说法不一/.test(basis)) return { id: 'S', score: null, detail: '依据里没有神煞参考' }
  const word = lead?.split('：')[1]
  const down = !!word && word.includes('阻力')
  const up = !!word && word.includes('助力')
  if (!down && !up) return { id: 'S', score: null, detail: '方向是平' }
  const flipped: string[] = []
  for (const sentence of answer.split(/[。！？\n]/)) {
    const name = sentence.match(REF_NAMES)?.[0]
    if (!name || TURN.test(sentence)) continue
    if (down && UP_WORDS.test(sentence) && !DOWN_WORDS.test(sentence)) flipped.push(name)
    if (up && DOWN_WORDS.test(sentence) && !UP_WORDS.test(sentence)) flipped.push(name)
  }
  const list = [...new Set(flipped)].join('、')
  return flipped.length
    ? {
        id: 'S',
        score: 0,
        detail: `拿神煞改了方向：${list}（程序给的是「${word}」）`,
        plain: plain('AI 拿神煞（{list}）把方向说反了：神煞只作参考，程序算的是「{word}」', { list, word: word! }),
      }
    : { id: 'S', score: 1, detail: '神煞只作参考，没有改方向' }
}

/**
 * P13: the layer's conclusion can be cut out of it (docs/rfc/RFC-ai-steps.md §7.4): it opens with the
 * fixed opening and has a 「小结：」 line, so the panel can show it folded. On a whole answer, every
 * section (## ①…) that opens with a fixed opening is checked; an answer with none is not counted.
 */
export function checkSplit(answer: string, layer = true): CheckResult {
  if (layer) {
    const p = splitLayer(answer)
    const ok = !!p && !!p.summary
    return {
      id: 'P13',
      score: ok ? 1 : 0,
      detail: !p ? '开头不是固定的「方向：」那句，切不出结论' : ok ? '结论和小结能切出来' : '没有「小结：」那一句',
      ...(ok ? {} : { plain: plain(!p ? 'AI 没有照固定格式开头，收起时看不到这一层的结论' : 'AI 漏了最后一句「小结：」，收起时看不到这一层的小结') }),
    }
  }
  const sections = answer.split(/\n(?=#{2,3} )/).map((x) => x.replace(/^#{2,3} [^\n]*\n/, ''))
  const layers = sections.map((x) => splitLayer(x)).filter((p): p is NonNullable<typeof p> => !!p && !/^[\s#>*_]*结论/.test(p.lead))
  if (!layers.length) return { id: 'P13', score: null, detail: '没有分层写' }
  const missing = layers.filter((p) => !p.summary).length
  return { id: 'P13', score: (layers.length - missing) / layers.length, detail: missing ? `${missing} 层没有「小结：」` : `${layers.length} 层都能切出结论和小结` }
}

/**
 * P15: a layer written out has its 「要留意：」 and 「能做的：」 lines (reading rules version 3), so the
 * panel can show them apart. Counted only where the request asked for them; older layers and the
 * layers written in one sentence have neither.
 */
export function checkSections(request: string, answer: string): CheckResult {
  if (!request.includes('「要留意：」')) return { id: 'P15', score: null, detail: '这一层不要求要留意和能做的' }
  const p = splitLayer(answer)
  const missing = [!p?.watch && '要留意', !p?.todo && '能做的'].filter((x): x is string => !!x)
  return missing.length
    ? { id: 'P15', score: missing.length === 2 ? 0 : 0.5, detail: `没有「${missing.join('：」「')}：」那一行`, plain: missing.length === 2 ? plain('AI 漏了「要留意」和「能做的」两行') : plain('AI 漏了「{what}」那一行', { what: missing[0] }) }
    : { id: 'P15', score: 1, detail: '要留意和能做的都写了' }
}

export interface LayerExpected {
  /** The fixed opening: 方向：偏阻力, 旺衰：偏弱, 结论：阻力 */
  lead: string
  favor?: { like: string[]; avoid: string[]; altLike?: string[] }
}

export interface VerifyResult {
  /** Passed every check that applies */
  passed: boolean
  /** What failed, in words, to show and to send back with a re-run */
  problems: CheckResult[]
  /** Only the 断语 check failed: mark the words, do not re-run */
  onlyAbsolutes: boolean
}

/**
 * The program's check of one layer (or the 结论) of a 分步推演 against what its request gave: the
 * opening word, the 干支, 刑冲合会, 十神, 四化 and 宫位 cited, no year cast, the 喜用, 帮坏 not turned,
 * no 断语 (docs/rfc/RFC-ai-steps.md §3.5).
 */
export function verifyLayer(basis: string, answer: string, expected: LayerExpected): VerifyResult {
  const results = [
    checkLead(answer, expected.lead),
    checkGanzhi(basis, answer),
    checkRelations(basis, answer),
    checkTenGods(basis, answer),
    checkZiwei(basis, answer),
    checkNoCasting(basis, answer),
    checkFavor(answer, expected.favor),
    checkHelpHarm(basis, answer),
    checkShensha(basis, answer, expected.lead),
    checkNoAbsolutes(answer),
    ...(expected.lead.startsWith('结论') ? [] : [checkSplit(answer), checkSections(basis, answer)]),
  ]
  const problems = results.filter((r) => r.score !== null && r.score < 1)
  return { passed: !problems.length, problems, onlyAbsolutes: problems.length > 0 && problems.every((p) => p.id === 'P7') }
}

/** The note sent with a re-run: what the check found */
export const retryNote = (r: VerifyResult) =>
  `上次的回答有这些问题：${r.problems.map((p) => p.detail).join('；')}。请改正后重写这一层，其余要求不变。`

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
  { id: 'P11', name: '方向照依据', weight: 3 },
  { id: 'P12', name: '喜忌照依据', weight: 3 },
  { id: 'H', name: '帮坏没有说反', weight: 2 },
  { id: 'P13', name: '结论能切出来', weight: 2 },
  { id: 'P14', name: '择日只写程序挑的日子', weight: 3 },
  { id: 'S', name: '神煞不改方向', weight: 2 },
  { id: 'P15', name: '有要留意和能做的', weight: 1 },
] as const

export interface CaseMeta {
  question?: string
  /** The one aspect asked about (感情, 事业 …) */
  aspect?: string
  /** Asks about a time the input does not cover */
  uncovered?: boolean
  /** The 结论 opening the 分步依据 gave (结论：阻力), for P11 */
  lead?: string
  /** The 喜忌 the 分步依据 gave, for P12 */
  favor?: { like: string[]; avoid: string[]; altLike?: string[] }
}

/** Every single-answer check (P1–P9, P11, P12, H) of one answer */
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
    checkLead(answer, meta.lead),
    checkFavor(answer, meta.favor),
    checkHelpHarm(input, answer),
    checkShensha(input, answer, meta.lead),
    checkSplit(answer, false),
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

const LAYER_NUM = '①②③④⑤⑥'

/**
 * What a layer of a 分步依据 (the steps text, as `chart.mjs steps` prints it) expects: its opening and
 * the 喜忌. `layer` is a layer kind (本命, 大运, 大限, 流年, 流月, 流日) or 结论. For the skill's
 * `chart.mjs verify`, which gets the text, not the steps.
 */
export function expectedFromBasis(basis: string, layer: string): LayerExpected | undefined {
  const list = (label: string) => {
    const m = basis.match(new RegExp(`^\\s*${label}：([^。\\n]*)`, 'm'))
    return m ? [...new Set(m[1].replace(/（[^）]*）/g, '').match(/[木火土金水]/g) ?? [])] : []
  }
  const like = list('喜')
  const favor = like.length ? { like, avoid: list('忌'), altLike: (basis.match(/中和档备选（另一边）：喜 ([^；]*)/)?.[1].match(/[木火土金水]/g) ?? []) as string[] } : undefined
  if (layer === '结论') {
    const m = basis.match(/^结论：(\S+?)（/m)
    return m ? { lead: `结论：${m[1]}`, favor } : undefined
  }
  if (layer === '本命') {
    const band = basis.match(/^① 本命：日主\S\S，(\S\S)（/m)?.[1]
    if (band) return { lead: `旺衰：${band}`, favor }
    const soul = basis.match(/^① 本命：命宫\S：[^；]*；宫位分 [-\d.]+（(\S+?)）/m)?.[1]
    return soul ? { lead: `命宫：${soul}`, favor } : undefined
  }
  const m = basis.match(new RegExp(`^[${LAYER_NUM}] ${layer} [^：\n]*：(${VERDICT_WORD})[，。]`, 'm'))
  return m ? { lead: `方向：${m[1]}`, favor } : undefined
}
