// What to look at for one 方面 (事业, 财运 …) of a chart: the 十神 and 柱 of a 八字, the 宫位, 四化
// and 星曜 of a 紫微 chart, the 宜忌 of a day. The AI 解读 panel hands the model only the lines of
// the 方面 asked about (src/ai/prompts.ts), and the skill mingli-chart-reading prints the same table
// (`chart.mjs aspects`), so the two read a 方面 the same way. Kept to what the common books agree on
// (子平: 十神 and 六亲; 紫微: the 宫 a matter belongs to); the finer points vary by school.

export type Aspect = '整体' | '事业' | '财运' | '感情' | '健康' | '学业'

/** In the order the panel offers them; 整体 (the whole reading) first */
export const ASPECTS: readonly Aspect[] = ['整体', '事业', '财运', '感情', '健康', '学业']

export type AspectSystem = 'bazi' | 'ziwei' | 'day'

export interface AspectGuide {
  /** 八字: which 十神 and 柱 the 方面 is read from */
  bazi: string[]
  /** 紫微: which 宫, its 三方四正, 四化 and 星曜 */
  ziwei: string[]
  /** A day (黄历 and the day's 岁运 against a chart): which 宜忌 and 流日 十神 */
  day: string[]
}

export const ASPECT_GUIDE: Record<Exclude<Aspect, '整体'>, AspectGuide> = {
  事业: {
    bazi: [
      '正官、七杀：职位、上司、规则和压力；官杀为喜时利升迁、受重用，为忌时压力大、易受管束',
      '正印、偏印：资质、证书、单位和贵人的庇护',
      '食神、伤官：技术、作品、表达；伤官旺或伤官见官，常想跳出原有框架、和上级起摩擦',
      '月柱是提纲，也看作事业的环境；岁运冲月柱主环境变动（换岗、调动），合主牵绊或合作',
    ],
    ziwei: [
      '官禄宫为主，三方看命宫、财帛宫，对宫是夫妻宫',
      '化权、化禄入官禄宫利掌权、得机会；化忌入官禄宫或冲官禄宫主波折、压力',
      '大限、流年命宫落在哪一宫，那一宫的事就是这段时间的重心；看流年四化落在本命官禄宫的情况',
    ],
    day: ['宜忌里和工作有关的：开市、交易、立券（签约）、上任、会亲友', '流日对日主的十神：正官、七杀、正印、食神伤官（见八字一栏）'],
  },
  财运: {
    bazi: [
      '正财：固定收入、积蓄、踏实经营；偏财：机会、投资、副业、意外之财',
      '食神、伤官生财：靠技术和作品得财',
      '比肩、劫财：同辈、合伙、开销；比劫旺而财弱，容易破财或分财',
      '财星有没有根（地支藏干里有没有财）、为喜还是为忌，决定得财的难易',
    ],
    ziwei: [
      '财帛宫为主，三方看命宫、官禄宫，对宫是福德宫（花钱的态度）',
      '田宅宫：积蓄、不动产',
      '化禄入财帛、田宅宫利进财；化忌入财帛宫主周转紧、开销大',
      '财星：武曲、太阴、天府；禄存、化禄所在的宫',
    ],
    day: ['宜忌里和钱有关的：纳财、交易、开市、立券', '流日对日主的十神：正财、偏财、比劫'],
  },
  感情: {
    bazi: [
      '日支是夫妻宫：岁运冲日支主感情变动，合日支主有缘、牵绊',
      '男命以财星为妻缘（正财为妻，偏财也看作异性缘），女命以官杀为夫缘（正官为夫，七杀也看作异性缘）',
      '桃花（咸池）、红艳等神煞只看作异性缘和人缘，不单独下结论',
      '比劫重的男命、伤官重的女命，传统上说感情多波折；只说倾向',
    ],
    ziwei: [
      '夫妻宫为主，对宫是官禄宫，三方看迁移宫、福德宫',
      '化禄、化科入夫妻宫利感情；化忌入夫妻宫或冲夫妻宫主波折、心结',
      '桃花星：贪狼、廉贞、天姚、红鸾、天喜、咸池；看它们在命宫、夫妻宫和流年命宫的情况',
    ],
    day: ['宜忌里和感情有关的：嫁娶、纳采、订盟、会亲友', '流日对日主的十神：男命看财星，女命看官杀；流日冲合日支'],
  },
  健康: {
    bazi: [
      '五行偏枯：最多和最缺的五行对应的脏腑（木肝胆、火心与小肠、土脾胃、金肺与大肠、水肾与膀胱）',
      '日主太弱、被克泄太过，或七杀攻身，主劳累、压力大',
      '岁运冲克日柱、和原局形成刑冲，留意作息和意外',
      '只说体质倾向和养生方向，不诊断、不预言疾病；身体的事以医生为准',
    ],
    ziwei: [
      '疾厄宫为主，也看命宫（体质）、福德宫（心情和睡眠）',
      '化忌入疾厄宫，或擎羊、陀罗、火星、铃星、地空、地劫在疾厄宫，主要多注意身体',
      '只说倾向，不诊断；身体的事以医生为准',
    ],
    day: ['宜忌里和身体有关的：求医、疗病、针灸（经络）', '流日冲克日柱、七杀日，宜放慢、少冒险'],
  },
  学业: {
    bazi: [
      '正印、偏印：学习、考试、证书、师长',
      '食神、伤官：理解、表达和发挥，考试时的临场',
      '正官：名次、录取、规则；官印相生利考试和升学',
      '文昌、学堂等神煞只作参考',
    ],
    ziwei: [
      '父母宫（文书、考试、师长）和官禄宫（学业也看官禄）为主，也看命宫',
      '文昌、文曲、化科利考试和文书；天魁、天钺主贵人提携',
      '化忌入父母宫、官禄宫，主考试、文书上有波折',
    ],
    day: ['宜忌里和学习有关的：入学、祭祀（求学业的人常选）', '流日对日主的十神：正印、偏印、食神'],
  },
}

/** The lines for one 方面 in one system, as a short list; '' for 整体 */
export function aspectGuideText(aspect: Aspect, system: AspectSystem): string {
  if (aspect === '整体') return ''
  return ASPECT_GUIDE[aspect][system].map((l) => `- ${l}`).join('\n')
}

const SYSTEM_NAME: Record<AspectSystem, string> = { bazi: '八字', ziwei: '紫微', day: '某一天（黄历和岁运）' }

/** The whole table (or one 方面) as plain text, for the skill's `chart.mjs aspects` */
export function aspectTableText(only?: Aspect): string {
  const aspects = (only && only !== '整体' ? [only] : ASPECTS.filter((a) => a !== '整体')) as Exclude<Aspect, '整体'>[]
  return aspects
    .map((a) =>
      [`【${a}】`, ...(['bazi', 'ziwei', 'day'] as const).flatMap((s) => [`${SYSTEM_NAME[s]}：`, ...ASPECT_GUIDE[a][s].map((l) => `  - ${l}`)])].join('\n'),
    )
    .join('\n\n')
}
