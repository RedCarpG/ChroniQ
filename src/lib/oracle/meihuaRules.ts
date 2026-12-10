// 梅花易數 rules: from a cast and the kind of question, the findings (each with its rule number,
// source, kind and grade), the candidates for 何時 / 何方 / 何處 / 動靜, and where the rules disagree.
// Pure and deterministic. The rule table is docs/rfc/RFC-oracle-lab.md §4.4; quotes are from
// 《梅花易數》卷二 (Wikisource, CC BY-SA 4.0), short and in their own 繁體.
//
// `says` and the evidence templates are plain Chinese sentences the page passes through t(); trigram
// and branch names go in params so the page can wrap them in term().

import type { MeihuaCast } from './meihua'
import { branchHours, relation, TRIGRAMS, vigor, type Branch, type Trigram } from './trigrams'

export const MEIHUA_RULES_VERSION = 'meihua-rules@1'

export type QuestionType = 'traveler' | 'travel' | 'general'
export type Posture = 'walk' | 'stand' | 'sit' | 'lie'

export type Topic = 'overall' | 'move' | 'when' | 'where-dir' | 'where-place' | 'meet' | 'note'
export type Kind = '原文' | '流派' | '借用' | '现代扩展'
export type Grade = 'A' | 'B' | 'C'

export interface Finding {
  ruleId: string
  topic: Topic
  /** The finding in a short plain sentence (a fixed string per rule, for t()) */
  says: string
  /** More fixed sentences when a rule gives several (行人在外的几种兆头, 出行的几种走法) */
  extra?: string[]
  /** Which trigrams or relation set it off: a template for t() and its params */
  evidence: { text: string; params: Record<string, string | number> }
  kind: Kind
  grade: Grade
  /** Book and section */
  source: string
  /** The source's own words, short */
  quote?: string
  /** Where a school setting could change it: shown as a「!」with this note */
  bang?: string
}

export type PlaceCategory =
  | '住宅'
  | '机关 / 公司'
  | '商铺 / 市场'
  | '餐饮'
  | '水边'
  | '山野 / 公园'
  | '道路 / 车站'
  | '学校 / 文化场所'
  | '医院'
  | '宗教场所'
  | '其他'

export const PLACE_CATEGORIES: PlaceCategory[] = ['住宅', '机关 / 公司', '商铺 / 市场', '餐饮', '水边', '山野 / 公园', '道路 / 车站', '学校 / 文化场所', '医院', '宗教场所', '其他']

/** 现代扩展 (C): each trigram's 地理 / 屋舍 (卷一) read as today's kinds of place */
export const TRIGRAM_PLACES: Record<Trigram, PlaceCategory[]> = {
  乾: ['机关 / 公司'],
  兑: ['水边', '餐饮'],
  离: ['餐饮', '学校 / 文化场所'],
  震: ['商铺 / 市场', '道路 / 车站', '山野 / 公园'],
  巽: ['山野 / 公园', '宗教场所'],
  坎: ['水边', '餐饮'],
  艮: ['道路 / 车站', '山野 / 公园'],
  坤: ['住宅', '山野 / 公园'],
}

export type Move = 'likely' | 'unlikely' | 'mixed'

export interface OracleReport {
  cast: MeihuaCast
  questionType: QuestionType
  posture?: Posture
  rulesVersion: typeof MEIHUA_RULES_VERSION
  findings: Finding[]
  candidates: {
    move?: Move
    hours: { branch: Branch; from: string; to: string; ruleIds: string[] }[]
    directions: { dir: string; ruleIds: string[] }[]
    places: { category: PlaceCategory; ruleIds: string[] }[]
  }
  conflicts: { a: string; b: string; note: string }[]
  notes: string[]
}

const V2 = '《梅花易數》卷二'
const V1 = '《梅花易數》卷一'

/** All rule numbers the engine can give, for checking an AI's citations */
export const MEIHUA_RULE_IDS = [
  'MH-TY-01', 'MH-TY-02', 'MH-TY-03', 'MH-TY-04', 'MH-TY-05',
  'MH-WS-01', 'MH-DS-01',
  'MH-XR-01', 'MH-XR-02', 'MH-XR-03', 'MH-XR-04', 'MH-XR-05', 'MH-XR-06',
  'MH-CX-01', 'MH-CX-02', 'MH-CX-03', 'MH-CX-04', 'MH-CX-05', 'MH-CX-06', 'MH-CX-07',
  'MH-YQ-01', 'MH-YQ-02', 'MH-YQ-03', 'MH-YQ-04',
  'MH-FX-01', 'MH-FX-02',
  'MH-CS-01', 'MH-CS-02',
  'MH-YJ-01', 'MH-YJ-02', 'MH-YJ-03', 'MH-YJ-04', 'MH-YJ-05',
  'MH-JZ-01',
] as const

// The five relations of 體 to 用, in the order every 占 lists them
type TiYong = 'tiOvercomes' | 'yongOvercomes' | 'tiGenerates' | 'yongGenerates' | 'same'
const TI_YONG_ORDER: TiYong[] = ['tiOvercomes', 'yongOvercomes', 'tiGenerates', 'yongGenerates', 'same']

function tiYong(ti: Trigram, yong: Trigram): TiYong {
  switch (relation(TRIGRAMS[ti].element, TRIGRAMS[yong].element)) {
    case 'overcomes': return 'tiOvercomes'
    case 'overcomeBy': return 'yongOvercomes'
    case 'generates': return 'tiGenerates'
    case 'generatedBy': return 'yongGenerates'
    default: return 'same'
  }
}

const TY_WORDS: Record<TiYong, string> = {
  tiOvercomes: '体克用',
  yongOvercomes: '用克体',
  tiGenerates: '体生用',
  yongGenerates: '用生体',
  same: '体用比和',
}

/** Per 占, the five sentences in TI_YONG_ORDER */
const TABLES: Record<'TY' | 'XR' | 'CX' | 'YJ', { ids: string[]; says: string[]; quotes: string[]; source: string; topic: Topic }> = {
  TY: {
    ids: ['MH-TY-01', 'MH-TY-02', 'MH-TY-03', 'MH-TY-04', 'MH-TY-05'],
    says: ['体克用，诸事吉', '用克体，诸事凶', '体生用，有耗失之患', '用生体，有进益之喜', '体用比和，百事顺遂'],
    quotes: ['體克用，諸事吉', '用克體，諸事凶', '體生用，有耗失之患', '用生體，有進益之喜', '體用比和，則百事順遂'],
    source: `${V2}「體用總訣」`,
    topic: 'overall',
  },
  XR: {
    ids: ['MH-XR-01', 'MH-XR-02', 'MH-XR-03', 'MH-XR-04', 'MH-XR-05'],
    says: ['行人归来得迟', '行人不归', '行人未归', '行人即归', '行人不日即归'],
    quotes: ['體克用，行人歸遲', '用克體，行人不歸', '體生用，行人未歸', '用生體，行人即歸', '體用比和，歸期不日矣'],
    source: `${V2}「行人占第十三」`,
    topic: 'move',
  },
  CX: {
    ids: ['MH-CX-03', 'MH-CX-04', 'MH-CX-05', 'MH-CX-06', 'MH-CX-07'],
    says: ['可以出行，所到之处多得意', '出行有祸', '出行有破耗之失', '出行有意外之财', '出行顺快'],
    quotes: ['體克用，可行，所至多得意', '用克體，出則有禍', '體生用，出行有破耗之失', '用生體，有意外之財', '體用比和，出行順快'],
    source: `${V2}「出行占第十二」`,
    topic: 'overall',
  },
  YJ: {
    ids: ['MH-YJ-01', 'MH-YJ-02', 'MH-YJ-03', 'MH-YJ-04', 'MH-YJ-05'],
    says: ['可以见到', '见不到', '难见，见了也无益', '可以见到，见了还有所得', '欢然相见'],
    quotes: ['體克用，可見', '用克體，不見', '體生用，難見，見之而無益', '用生體，可見，見之且有得', '體用比和，歡然相見'],
    source: `${V2}「謁見占第十四」`,
    topic: 'meet',
  },
}

function fromTable(table: keyof typeof TABLES, rel: TiYong, ti: Trigram, yong: Trigram): Finding {
  const t = TABLES[table]
  const i = TI_YONG_ORDER.indexOf(rel)
  return {
    ruleId: t.ids[i],
    topic: t.topic,
    says: t.says[i],
    evidence: { text: '体{ti}（{tiEl}），用{yong}（{yongEl}）：{rel}', params: { ti, tiEl: TRIGRAMS[ti].element, yong, yongEl: TRIGRAMS[yong].element, rel: TY_WORDS[rel] } },
    kind: '原文',
    grade: 'A',
    source: t.source,
    quote: t.quotes[i],
  }
}

const OPPOSITE: Record<string, string> = { 北: '南', 南: '北', 东: '西', 西: '东', 东北: '西南', 西南: '东北', 东南: '西北', 西北: '东南' }

const POSTURE: Record<Posture, { says: string; quote: string }> = {
  walk: { says: '起卦时在走：事应得快', quote: '行則事應速' },
  stand: { says: '起卦时站着：事应不快不慢', quote: '立則以成卦之數' },
  sit: { says: '起卦时坐着：事应得迟', quote: '坐則事應遲' },
  lie: { says: '起卦时躺着：事应更迟', quote: '臥則愈遲' },
}

export function meihuaReport(cast: MeihuaCast, questionType: QuestionType, posture?: Posture): OracleReport {
  const { ti, yong } = cast
  // The 變卦's changed trigram (the 用's place in the 變卦): what the 末應 reads
  const bianT: Trigram = cast.tiPlace === 'upper' ? cast.bian.lower : cast.bian.upper
  const others: { role: string; t: Trigram }[] = [
    { role: '用', t: yong },
    { role: '互上', t: cast.hu.upper },
    { role: '互下', t: cast.hu.lower },
    { role: '变', t: bianT },
  ]
  const all: Trigram[] = [cast.ben.upper, cast.ben.lower, cast.hu.upper, cast.hu.lower, bianT]
  const count = (ts: Trigram[]) => all.filter((t) => ts.includes(t)).length
  const tiEl = TRIGRAMS[ti].element
  const rel = tiYong(ti, yong)
  const findings: Finding[] = []
  const conflicts: OracleReport['conflicts'] = []
  const notes: string[] = []

  // 總綱
  findings.push(fromTable('TY', rel, ti, yong))

  // 旺衰 and who helps or hurts the 體
  const tiVigor = vigor(ti, cast.time.monthBranch)
  const helps = others.filter((o) => relation(TRIGRAMS[o.t].element, tiEl) === 'generates')
  const hurts = others.filter((o) => relation(TRIGRAMS[o.t].element, tiEl) === 'overcomes')
  const vigorSays =
    tiVigor === '衰' && hurts.length > 0
      ? '体衰又逢克，凶上加凶'
      : tiVigor === '旺' && helps.length > 0
        ? '体旺又逢生，吉'
        : tiVigor === '衰' && helps.length > 0
          ? '体衰而有生体之卦，衰稍解'
          : tiVigor === '旺'
            ? '体卦当令而旺'
            : tiVigor === '衰'
              ? '体卦失令而衰'
              : '体卦不旺不衰'
  findings.push({
    ruleId: 'MH-WS-01',
    topic: 'overall',
    says: vigorSays,
    evidence: {
      text: '体{ti}在{month}月{vigor}；生体的：{helps}；克体的：{hurts}',
      params: { ti, month: cast.time.monthBranch, vigor: tiVigor, helps: helps.map((o) => `${o.role}${o.t}`).join('、') || '无', hurts: hurts.map((o) => `${o.role}${o.t}`).join('、') || '无' },
    },
    kind: '原文',
    grade: 'A',
    source: `${V2}「衰旺論」，${V1}「卦氣旺」「卦氣衰」（按节气月）`,
    quote: '體衰而逢克，則其凶甚矣',
  })

  // 體黨、用黨
  const yongEl = TRIGRAMS[yong].element
  const mates = [cast.hu.upper, cast.hu.lower, bianT]
  const tiParty = mates.filter((t) => TRIGRAMS[t].element === tiEl).length
  const yongParty = mates.filter((t) => TRIGRAMS[t].element === yongEl).length
  if (tiEl !== yongEl && tiParty !== yongParty) {
    findings.push({
      ruleId: 'MH-DS-01',
      topic: 'overall',
      says: tiParty > yongParty ? '体党多，体势盛' : '用党多，体势衰',
      evidence: { text: '互、变卦里与体同五行的 {tiParty} 个，与用同五行的 {yongParty} 个', params: { tiParty, yongParty } },
      kind: '原文',
      grade: 'A',
      source: `${V2}「體用總訣」`,
      quote: '體党多而體勢盛，用黨多則體勢衰',
    })
  }

  const hours: OracleReport['candidates']['hours'] = []
  const directions: OracleReport['candidates']['directions'] = []
  const places: OracleReport['candidates']['places'] = []
  let move: Move | undefined
  const addHour = (b: Branch, id: string) => {
    const h = hours.find((x) => x.branch === b)
    if (h) h.ruleIds.push(id)
    else hours.push({ branch: b, ...branchHours(b), ruleIds: [id] })
  }
  const addDir = (dir: string, id: string) => {
    const d = directions.find((x) => x.dir === dir)
    if (d) d.ruleIds.push(id)
    else directions.push({ dir, ruleIds: [id] })
  }

  let xr: Finding | undefined
  if (questionType === 'traveler') {
    xr = fromTable('XR', rel, ti, yong)
    findings.push(xr)
    const yongVigor = vigor(yong, cast.time.monthBranch)
    const yongHurt = [ti, cast.hu.upper, cast.hu.lower, bianT].some((t) => relation(TRIGRAMS[t].element, yongEl) === 'overcomes')
    const yongHelped = [cast.hu.upper, cast.hu.lower, bianT].some((t) => relation(TRIGRAMS[t].element, yongEl) === 'generates')
    const signs: string[] = []
    if (count(['震']) >= 2) signs.push('震多不宁')
    if (count(['艮']) >= 2) signs.push('艮多有阻')
    if (count(['坎']) >= 1) signs.push('坎有险难')
    if (count(['兑']) >= 1) signs.push('兑主纷争')
    const outside = yongVigor === '衰' && yongHurt ? '在外有灾殃' : yongHelped || yongVigor === '旺' ? '在外顺快' : '在外平常'
    findings.push({
      ruleId: 'MH-XR-06',
      topic: 'move',
      says: outside,
      ...(signs.length ? { extra: signs } : {}),
      evidence: { text: '用{yong}在{month}月{vigor}，{helped}，{hurt}', params: { yong, month: cast.time.monthBranch, vigor: yongVigor, helped: yongHelped ? '有卦生用' : '无卦生用', hurt: yongHurt ? '有卦克用' : '无卦克用' } },
      kind: '原文',
      grade: 'A',
      source: `${V2}「行人占第十三」`,
      quote: '逢生，在外順快；逢衰受克，在外災殃。震多不寧，艮多有阻。坎有險難，兌主紛爭',
    })
  }
  if (questionType === 'travel') findings.push(fromTable('CX', rel, ti, yong))

  if (questionType !== 'general') {
    // 動靜
    const active = count(['乾', '震'])
    const still = count(['坤', '艮'])
    move = active >= 2 && active > still ? 'likely' : still >= 2 && still > active ? 'unlikely' : 'mixed'
    findings.push({
      ruleId: 'MH-CX-01',
      topic: 'move',
      says: move === 'likely' ? '卦中乾、震多，主动' : move === 'unlikely' ? '卦中坤、艮多，不动' : '乾震与坤艮不分多少，动静未定',
      evidence: { text: '本、互、变五卦中乾震 {active} 个，坤艮 {still} 个', params: { active, still } },
      kind: '原文',
      grade: 'A',
      source: `${V2}「出行占第十二」`,
      quote: '乾、震多，主動。坤、艮多，不動',
    })
    const ways: string[] = []
    if (all.includes('巽')) ways.push('巽宜舟行')
    if (all.includes('离')) ways.push('离宜陆行')
    if (questionType === 'travel') {
      if (all.includes('坎')) ways.push('坎妨失脱')
      if (all.includes('兑')) ways.push('兑主纷争')
    }
    if (ways.length) {
      findings.push({
        ruleId: 'MH-CX-02',
        topic: 'move',
        says: '卦象所示的走法',
        extra: ways,
        evidence: { text: '卦中有{list}', params: { list: ways.map((w) => w[0]).join('、') } },
        kind: '原文',
        grade: 'A',
        source: `${V2}「出行占第十二」`,
        quote: '巽宜舟行，離宜陸行。坎妨失脫，兌主紛爭',
      })
    }

    // 何時
    for (const b of TRIGRAMS[yong].timeBranches) addHour(b, 'MH-YQ-01')
    findings.push({
      ruleId: 'MH-YQ-01',
      topic: 'when',
      says: '用卦的卦气所值之时，是可能的时间',
      evidence: { text: '用{yong}，时序{branches}', params: { yong, branches: TRIGRAMS[yong].timeBranches.join('、') } },
      kind: '原文',
      grade: 'B',
      source: `${V2}「先天後天論」；时序取${V1}「八卦萬物屬類」`,
      quote: '先天之卦，定事應之期，則取之卦氣',
    })
    for (const b of TRIGRAMS[bianT].timeBranches) addHour(b, 'MH-YQ-02')
    findings.push({
      ruleId: 'MH-YQ-02',
      topic: 'when',
      says: '变卦的卦气所值之时，是事情末了的时间',
      evidence: { text: '变出{bian}，时序{branches}', params: { bian: bianT, branches: TRIGRAMS[bianT].timeBranches.join('、') } },
      kind: '借用',
      grade: 'B',
      source: `${V2}「體用總訣」（變卦為事之終）`,
      quote: '變乃末後之期',
    })
    if (helps.length || hurts.length) {
      findings.push({
        ruleId: 'MH-YQ-03',
        topic: 'when',
        says: '生体之卦的卦气所值之时顺利，克体之卦的卦气所值之时不利',
        evidence: {
          text: '顺：{good}；不利：{bad}',
          params: {
            good: [...new Set(helps.flatMap((o) => TRIGRAMS[o.t].timeBranches))].join('、') || '无',
            bad: [...new Set(hurts.flatMap((o) => TRIGRAMS[o.t].timeBranches))].join('、') || '无',
          },
        },
        kind: '原文',
        grade: 'B',
        source: `${V2}「求財占」「疾病占」等（以生體、克體之卦氣定吉凶之期）`,
      })
    }
    if (posture) {
      findings.push({
        ruleId: 'MH-YQ-04',
        topic: 'when',
        says: POSTURE[posture].says,
        evidence: { text: '起卦时{posture}', params: { posture: { walk: '走', stand: '站', sit: '坐', lie: '躺' }[posture] } },
        kind: '原文',
        grade: 'A',
        source: `${V2}「占卜總決」，${V1}「為人占」`,
        quote: POSTURE[posture].quote,
      })
    }
  }

  if (questionType === 'traveler') {
    // 何方、何處
    addDir(TRIGRAMS[yong].direction, 'MH-FX-01')
    findings.push({
      ruleId: 'MH-FX-01',
      topic: 'where-dir',
      says: '用卦的后天方位，是可能去的方向',
      evidence: { text: '用{yong}在{dir}', params: { yong, dir: TRIGRAMS[yong].direction } },
      kind: '借用',
      grade: 'B',
      source: `后天方位见${V1}附录；用于去向是借用（原文用于方卦之應、失物所在）`,
    })
    addDir(TRIGRAMS[bianT].direction, 'MH-FX-02')
    findings.push({
      ruleId: 'MH-FX-02',
      topic: 'where-dir',
      says: '变卦的后天方位，是最后所在的方向',
      evidence: { text: '变出{bian}在{dir}', params: { bian: bianT, dir: TRIGRAMS[bianT].direction } },
      kind: '借用',
      grade: 'B',
      source: `${V2}「失物占第十五」（以變卦為所在）`,
      quote: '以變卦為失物之所在',
    })
    findings.push({
      ruleId: 'MH-CS-01',
      topic: 'where-place',
      says: '变卦的地理、屋舍之象，是可能的去处',
      evidence: { text: '{bian}：{place}；{house}', params: { bian: bianT, place: TRIGRAMS[bianT].placeLine, house: TRIGRAMS[bianT].houseLine } },
      kind: '借用',
      grade: 'B',
      source: `${V1}「八卦萬物屬類」；借${V2}「失物占第十五」的思路`,
    })
    for (const c of TRIGRAM_PLACES[bianT]) places.push({ category: c, ruleIds: ['MH-CS-01', 'MH-CS-02'] })
    findings.push({
      ruleId: 'MH-CS-02',
      topic: 'where-place',
      says: '换成今天的场所类别',
      evidence: { text: '{bian}：{list}', params: { bian: bianT, list: TRIGRAM_PLACES[bianT].join('、') } },
      kind: '现代扩展',
      grade: 'C',
      source: '本应用的对应表（RFC-oracle-lab 4.4）',
    })
    findings.push(fromTable('YJ', rel, ti, yong))

    // 矛盾
    if (move === 'unlikely' && xr && (xr.ruleId === 'MH-XR-04' || xr.ruleId === 'MH-XR-05')) {
      conflicts.push({ a: 'MH-CX-01', b: xr.ruleId, note: '卦中坤艮多主不动，行人一节却说即将归来' })
    }
    if (move === 'likely' && xr && xr.ruleId === 'MH-XR-02') {
      conflicts.push({ a: 'MH-CX-01', b: xr.ruleId, note: '卦中乾震多主动，行人一节却说不归' })
    }
    const d1 = TRIGRAMS[yong].direction
    const d2 = TRIGRAMS[bianT].direction
    if (OPPOSITE[d1] === d2) conflicts.push({ a: 'MH-FX-01', b: 'MH-FX-02', note: '用卦和变卦的方位正相反' })
  }

  const good = rel === 'tiOvercomes' || rel === 'yongGenerates' || rel === 'same'
  if (good && tiVigor === '衰' && hurts.length > helps.length) {
    conflicts.push({ a: TABLES.TY.ids[TI_YONG_ORDER.indexOf(rel)], b: 'MH-WS-01', note: '体用看是吉，但体卦衰而克体的卦多' })
  }
  if (!good && tiVigor === '旺' && helps.length > hurts.length) {
    conflicts.push({ a: TABLES.TY.ids[TI_YONG_ORDER.indexOf(rel)], b: 'MH-WS-01', note: '体用看不吉，但体卦旺而生体的卦多' })
  }

  findings.push({
    ruleId: 'MH-JZ-01',
    topic: 'note',
    says: '程序看不到起卦时的外应，按原书「静室占卜」之法，只以五行衰旺、体用断',
    evidence: { text: '静室占卜', params: {} },
    kind: '原文',
    grade: 'A',
    source: `${V2}「靜占」`,
    quote: '凡占在靜室，無所聞見，則無外卦……但以全卦年月日值五行衰旺之氣，以體用決之',
  })
  notes.push('静室占卜：未计外应')
  if (cast.huFromBian) notes.push('乾坤无互：互卦取自变卦')

  return {
    cast,
    questionType,
    ...(posture ? { posture } : {}),
    rulesVersion: MEIHUA_RULES_VERSION,
    findings,
    candidates: { ...(move ? { move } : {}), hours, directions, places },
    conflicts,
    notes,
  }
}
