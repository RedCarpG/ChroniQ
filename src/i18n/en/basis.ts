// The program's basis (分步依据, and the reasons of a 择日) in English, for the reader only: lib/baziSteps,
// lib/ziweiSteps and lib/pickDays write
// it in Chinese, the AI is sent that Chinese and its answer is checked against it, so it is not built
// twice. The sentences come from a fixed set of templates; each rule here turns one into English, longer
// ones first. 干支, 十神, 神煞, star and palace names stay Chinese, as elsewhere in the English interface.
// A new template in those files needs a rule here: __tests__/basis.test.ts runs many charts through and
// fails on any Chinese left that is not a name.

import { ACTIVITY_INFO } from '../../lib/almanacInfo'

const S = '[甲乙丙丁戊己庚辛壬癸]'
const B = '[子丑寅卯辰巳午未申酉戌亥]'
const E = '[木火土金水]'
const G = '(?:比劫|食伤|官杀|印|财)'
const QI = '(?:本气|中气|余气)'
const V = '(?:偏助力|助力|偏阻力|阻力|平)'
const LAYER = '(?:大运|大限|流年|流月|流日)'
const PALACE = '(?:命宫|[\\u4e00-\\u9fff]{2}宫)'
const STAR = '[\\u4e00-\\u9fff]{2}'
const ASPECT = '(?:事业|财运|感情|健康|学业)'

const WORDS: Record<string, string> = {
  木: 'Wood', 火: 'Fire', 土: 'Earth', 金: 'Metal', 水: 'Water',
  助力: 'supportive', 偏助力: 'somewhat supportive', 平: 'neutral', 偏阻力: 'somewhat hindering', 阻力: 'hindering',
  身强: 'strong', 偏强: 'leaning strong', 中和: 'balanced', 偏弱: 'leaning weak', 身弱: 'weak',
  为喜: 'favourable', 为忌: 'unfavourable', 看情况: 'depends',
  事业: 'Career', 财运: 'Money', 感情: 'Love', 健康: 'Health', 学业: 'Study',
  年: 'year', 月: 'month', 日: 'day', 时: 'hour',
  得令: 'born in season', 不得令: 'born out of season',
  强: 'strong', 中: 'average', 弱: 'weak',
  吉: 'lucky', 凶: 'unlucky',
  帮: 'helps', 坏: 'harms', 不论: 'not counted',
  '同辈、竞争和开销': 'peers, rivalry and spending',
  '资质、贵人和庇护': 'credentials, helpers and protection',
  '技术、表达和作品': 'skill, expression and work made',
  钱财和经营: 'money and business',
  '职位、规则和压力': 'position, rules and pressure',
}
const w = (x: string) => WORDS[x] ?? x
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const monthDay = (m: string, d: string) => `${d} ${MONTHS[+m - 1]}`
/** 「年、大运」: the pillars and periods a relation is between */
const members = (x: string) => x.split('、').map(w).join(', ')
/** 「订盟、立券」: what the almanac names, each with its English */
const acts = (x: string) =>
  x
    .split('、')
    .map((a) => (ACTIVITY_INFO[a] ? `${a} (${ACTIVITY_INFO[a].en.toLowerCase()})` : a))
    .join(', ')
type Rule = [RegExp, string | ((...m: string[]) => string)]
const rule = (pattern: string, to: Rule[1]): Rule => [new RegExp(pattern, 'g'), to]

/** The reasons of the 喜忌 (lib/baziBasis fuyi, favorOf) that are whole sentences */
const REASONS: Record<string, string> = {
  '身弱财重，用比劫分财、助身': 'weak with heavy 财: 比劫 share the 财 and support the Day Master',
  '财多身弱，耗身': 'too much 财 for a weak Day Master, which it exhausts',
  '克身，又克比劫': 'controls the Day Master, and the 比劫 too',
  泄身又生财: 'drains the Day Master and feeds 财',
  '身弱官杀重，用印化杀生身': 'weak with heavy 官杀: 印 turns the 官杀 into support',
  '身弱食伤重，用印制食伤、生身': 'weak with heavy 食伤: 印 restrains the 食伤 and feeds the Day Master',
  '耗身，又坏印': 'exhausts the Day Master and damages 印',
  '泄身为忌；官杀旺时能制杀，少量为喜': 'unfavourable as it drains; but it restrains strong 官杀, so a little is favourable',
  '克身为忌；有印时官杀生印，可以不忌': 'unfavourable as it controls; but with 印 present it feeds the 印 and need not be avoided',
  '身强比劫重，用官杀制比劫': 'strong with heavy 比劫: 官杀 restrains them',
  '身强比劫重而官杀不见，用食伤泄身': 'strong with heavy 比劫 and no 官杀: 食伤 lets the strength out',
  '比劫重时见财易争财；有食伤生财则为喜': 'with heavy 比劫 it is fought over; with 食伤 to feed it, favourable',
  '身强印重，用财破印': 'strong with heavy 印: 财 breaks the 印',
  '克身为喜，但官杀生印，印重时为忌': 'favourable as it controls, but it feeds the 印, so unfavourable when 印 is heavy',
  '泄身、生财': 'drains the Day Master and feeds 财',
  制比劫: 'restrains the 比劫',
  泄秀: 'lets the strength out as talent',
  生身: 'feeds the Day Master',
  助身: 'supports the Day Master',
  耗身: 'exhausts the Day Master',
  克身: 'controls the Day Master',
  泄身: 'drains the Day Master',
}
const REASON_RULES: Rule[] = Object.entries(REASONS)
  .sort((a, b) => b[0].length - a[0].length)
  .map(([zh, en]) => [new RegExp(`(?<=[：（])${zh}(?=[）、；])`, 'g'), en])

const REL: Rule[] = [
  rule(`(${S}{2})合(${E})`, (_, a, e) => `${a} combine (${w(e)})`),
  rule(`(${B}{2})六合(${E})`, (_, a, e) => `${a} combine (六合, ${w(e)})`),
  rule(`(${B}{2})半合(${E})局`, (_, a, e) => `${a} half-combine (半合, ${w(e)})`),
  rule(`(${B}{3})三合(${E})局`, (_, a, e) => `${a} combine in full (三合, ${w(e)})`),
  rule(`(${B}{3})三会(${E})方`, (_, a, e) => `${a} gather (三会, ${w(e)})`),
  rule(`([${S.slice(1, -1)}${B.slice(1, -1)}]{2})相冲`, (_, a) => `${a} clash`),
  rule(`(${B}{2})相害`, (_, a) => `${a} harm each other`),
  rule(`(${B}{2})相破`, (_, a) => `${a} break each other`),
  rule(`(${B}{2})(无恩之刑|恃势之刑|无礼之刑)`, (_, a, k) => `${a} punish each other (${k})`),
  rule(`(${B}{2})自刑`, (_, a) => `${a} punish themselves (自刑)`),
]

const RULES: Rule[] = [
  // Headings and how long the AI writes a layer
  ['分步依据（程序按规则算的；方向和喜忌照此写，不要改）：', 'Worked out by the program by rule; the AI must keep the directions and the favourable and unfavourable elements as they are:'],
  ['分步依据（程序按规则算的；方向照此写，不要改）：', 'Worked out by the program by rule; the AI must keep the directions as they are:'],
  ['（这一层展开写）', '(The AI writes this layer in full)'],
  ['（这一层写一两句）', '(The AI writes a sentence or two on this layer)'],
  ['（这一层只写一句）', '(The AI writes one sentence on this layer)'],
].map(([a, b]): Rule => [new RegExp(a, 'g'), b])

RULES.push(
  // A day of a 择日 (lib/pickDays)
  rule(`流日(${S}${B})(${V})（`, (_, gz, v) => `流日 ${gz}, ${w(v)} (`),
  rule('天干地支都看情况', 'stem and branch both depend'),
  rule(`(?:天克地冲日柱|冲日支(${B}))（日柱、夫妻宫受冲，择日要避开）`, (_, b) => `${b ? `clashes with the day branch ${b}` : 'clashes with the whole day pillar'} (the day pillar and spouse palace are hit: a day to avoid)`),
  rule(`冲年支(${B})（冲生肖）`, (_, b) => `clashes with the year branch ${b} (the birth animal)`),
  rule('黄历诸事不宜', 'the almanac favours nothing that day'),
  rule('黄历忌([^；（]+?)(?=、黄历|$)', (_, x) => `the almanac is against ${acts(x)}`),
  rule('黄历馀事勿取，没列([^；（]+)$', (_, x) => `the almanac rules out what it does not list: ${acts(x)}`),
  rule('黄历宜忌里没有([^；（]+)$', (_, x) => `the almanac says nothing of ${acts(x)}`),
  rule('黄历宜([^；（]+)$', (_, x) => `the almanac favours ${acts(x)}`),
  rule('值神([\\u4e00-\\u9fff]{2})（(黄道|黑道)）', (_, g, d) => `值神 ${g} (${d === '黄道' ? '黄道, lucky' : '黑道, unlucky'})`),

  rule(`结论：(${V})（([^（）\\n]*)）`, (_, v, x) => `Conclusion: ${w(v)} (${x})`),
  rule('(农历 )?(\\d{4}) 年 (\\d+) 月 (\\d+) 日', (_, l, y, m, d) => (l ? `lunar year ${y}, month ${m}, day ${d}` : `${monthDay(m, d)} ${y}`)),
  rule('(农历 )?(\\d{4}) 年 (\\d+) 月', (_, l, y, m) => (l ? `lunar year ${y}, month ${m}` : `${MONTHS[+m - 1]} ${y}`)),
  rule('(农历 )?(\\d{4}) 年', (_, l, y) => (l ? `lunar year ${y}` : y)),

  // 八字 本命
  rule(`本命：日主(${S})(${E})，(身强|偏强|中和|偏弱|身弱)（生扶 ([\\d.]+) 对 克泄耗 ([\\d.]+)，生扶占 (\\d+)%；(得令|不得令)；根：`, (_, s, e, b, x, y, p, o) => `Natal: Day Master ${s} ${w(e)}, ${w(b)} (help ${x} against ${y} drain, ${p}% helping; ${w(o)}; roots: `),
  rule('roots: 无', 'roots: none'),
  rule(`([年月日时])支(${B})(${S})(${QI})`, (_, p, b, s, q) => `${s} in the ${w(p)} branch ${b} (${q})`),
  rule('可能：(.+?)（程序只给候选，照扶抑写，可以一句话提）', (_, x) => `Possibly ${x} (only a candidate: the reading follows 扶抑 and may mention it)`),
  rule(`格局备选：([^\\n]*?)月令是日主自己的气，各家多另取用神（看透出的财官食伤）`, (_, n) => `格局, another view: in ${n} the month is the Day Master’s own element, and most schools take the 用神 elsewhere (from 财, 官 or 食伤 among the stems)`),
  rule(`格局备选：月支(${B})(${QI})(${S})透出天干，也可论([^\\n。]+)`, (_, b, q, s, n) => `格局, another view: ${s}, the ${q} of the month branch ${b}, shows among the stems, so it may also be read as ${n}`),
  rule('格局备选：', '格局, another view: '),
  rule('，月令之气可能随局而变', ', which may change the element of the month'),
  rule(`（月支(${B})本气(${S})为([^，]{2})，(透出天干|不透)）`, (_, b, s, t, o) => ` (${s}, the 本气 of the month branch ${b}, is ${t} and ${o === '不透' ? 'does not show' : 'shows'} among the stems)`),
  rule('中和档备选（另一边）：喜 ([^；]+)；忌 ([^。]+)。照上面写，可以一句话提', (_, a, b) => `Balanced, so the other side is possible: favourable ${members(a)}; unfavourable ${members(b)}. The reading follows the lines above and may mention this`),

  // 调候 and 通关
  rule(`调候：(${B})月首选(${S})(?:、次选(${S}+))?（`, (_, b, a, c) => `调候: for the ${b} month, first ${a}${c ? `, then ${c}` : ''} (`),
  rule('《穷通宝鉴》调候用神（按原文核对的通行表，B）', '《穷通宝鉴》, the usual table checked against the text, B'),
  rule(`；原局(已见|不见)(${E})`, (_, o, e) => `; the chart ${o === '已见' ? 'has' : 'lacks'} ${w(e)}`),
  rule('；寒暖失调，调候急', '; too hot or too cold, so 调候 is urgent'),
  rule('调候不急，与扶抑所取一致', '调候 is not urgent, and agrees with 扶抑'),
  rule(`调候不急，首选(${S})（(${E})）只作参考`, (_, s, e) => `调候 is not urgent; its first choice ${s} (${w(e)}) is for reference only`),
  rule(`原局已有(${E})，不另取`, (_, e) => `the chart already has ${w(e)}, so nothing is added`),
  rule(`调候首选(${S})（(${E})），扶抑看是忌，取「看情况」`, (_, s, e) => `调候 first takes ${s} (${w(e)}), which 扶抑 has as unfavourable, so it is put under “depends”`),
  rule(`调候：(${S})生(${B})月，《穷通宝鉴》首取(${S})`, (_, d, b, s) => `调候: for ${d} born in the ${b} month, 《穷通宝鉴》 first takes ${s}`),
  rule(`调候次取(${S})`, (_, s) => `second choice for 调候, ${s}`),
  rule(`调候所需（(${B})月(?:寒暖)?失调，原局不见(${E})），少量为喜，多则为忌`, (_, b, e) => `needed for 调候 (the ${b} month is too hot or too cold, and the chart lacks ${w(e)}): a little is favourable, too much is not`),
  rule(`调候：(${B})月(炎热|寒冷)，原局不见(${E})，调候为急`, (_, b, h, e) => `调候: the ${b} month is ${h === '炎热' ? 'hot' : 'cold'} and the chart lacks ${w(e)}, so 调候 comes first`),
  rule(`通关：(${E})、(${E})两强相战，取(${E})通关`, (_, a, b, c) => `通关: ${w(a)} and ${w(b)} are both strong and at war; ${w(c)} mediates`),
  rule(`(${E})(${E})相战，(${E})能通关；扶抑看是忌，少量为喜`, (_, a, b, c) => `${w(a)} and ${w(b)} are at war and ${w(c)} can mediate; unfavourable by 扶抑, but a little is favourable`),
  rule(`(${E})(${E})相战，取(${E})通关`, (_, a, b, c) => `${w(a)} and ${w(b)} are at war; ${w(c)} mediates`),
  rule(`(${E})（([\\d.]+)）与(${E})（([\\d.]+)）分量相近而相克，有两神相战之象`, (_, a, x, b, y) => `${w(a)} (${x}) and ${w(b)} (${y}) weigh about the same and one controls the other: two elements at war`),
  ...REASON_RULES,
  // 喜 / 忌 / 看情况 lists
  rule(`(${E})（(${G})，用神：`, (_, e, g) => `${w(e)} (${g}, the 用神: `),
  rule(`(${E})（(${G})：`, (_, e, g) => `${w(e)} (${g}: `),
  rule('(?<=^|\\n|   )喜：', 'Favourable: '),
  rule('(?<=^|\\n|   )忌：', 'Unfavourable: '),
  rule('(?<=^|\\n|   )看情况：', 'Depends: '),
  rule('avourable: 无', 'avourable: none'),

  // The 时辰 unknown: read from three pillars
  rule('时辰不详：旺衰和喜忌只按三柱算，十二个时辰里有 (\\d+) 个落在同一边(，可以照说|，解读时要说明补上时辰可能会变)', (_, n, x) => `Time unknown: strength and favourable elements are from three pillars only; ${n} of the twelve possible hours fall on the same side${x === '，可以照说' ? '' : ', so the real time may change them'}`),
  rule('时辰不详：十二个时辰里有 (\\d+) 个得出同一方向(，大致可信|，这一层要看时辰)?', (_, n, x) => `time unknown: ${n} of the twelve possible hours give the same direction${x === '，大致可信' ? ', fairly reliable' : x ? ', so this layer depends on the time' : ''}`),

  // A 八字 layer: label, 天干 and 地支
  rule(`([①-⑥]) (流月|流日) (${S}${B})（(\\d+)月(\\d+)日(起?)）：`, (_, n, k, gz, m, d, from) => `${n} ${k} ${gz} (${from ? 'from ' : ''}${monthDay(m, d)}): `),
  rule(`天干(${S})(${E})(${G})(为喜|为忌|看情况)（([^（）]+)）`, (_, s, e, g, st, x) => `stem ${s} ${w(e)} is ${g}, ${w(st)} (${x})`),
  rule(`地支(${B})(${E})(${G})(为喜|为忌|看情况)（([^（），]+)(，大运重地支)?）`, (_, s, e, g, st, x, h) => `branch ${s} ${w(e)} is ${g}, ${w(st)} (${x}${h ? '; a 大运 counts its branch more' : ''})`),
  rule('：已算在三合里', ': already counted in the 三合'),
  rule('（同一组合，不重复计）', ' (same pair, counted once)'),
  rule(`：冲(${S}|${B}中${S})(${E})，(喜用受冲，坏|冲去忌神，帮|不论)`, (_, a, e, r) => `: clashes with ${a.length > 1 ? `${a[2]} in ${a[0]}` : a} ${w(e)}, ${r === '不论' ? 'not counted' : r.endsWith('坏') ? 'a favourable element hit, which harms' : 'an unfavourable element cleared, which helps'}`),
  rule('，(夫妻宫|日柱)(受冲，主变动|逢合，主牵绊)', (_, p, r) => `: the ${p === '日柱' ? 'day pillar' : 'spouse palace'} is ${r.startsWith('受冲') ? 'hit, a sign of change' : 'combined, a sign of ties'}`),
  rule('，提纲受冲，环境变动', '; the month pillar is hit, so surroundings change'),
  rule('，夫妻宫受冲', '; the spouse palace is hit'),
  rule('：合日主，不算合绊，主牵绊、合作', ': combines with the Day Master, not counted as tied up; ties and working together'),
  rule(`：合住([${S.slice(1, -1)}${B.slice(1, -1)}])（(${E})(为喜|为忌)），(坏|帮)`, (_, a, e, st, r) => `: ties up ${a} (${w(e)}, ${w(st)}), which ${w(r)}`),
  rule(`；化神(${E})当令，可能化${E}（(为喜|为忌|看情况)，各家看法不一）`, (_, e, st) => `; ${w(e)} rules the month, so they may turn into ${w(e)} (${w(st)}; schools disagree)`),
  rule('：主摩擦、是非，不改方向', ': friction and disputes, no change of direction'),
  rule(`：(${E})(为喜|为忌|看情况)，(帮|坏|不论)`, (_, e, st, r) => `: ${w(e)} is ${w(st)}, ${w(r)}`),
  rule('：不论', ': not counted'),
  ...REL,
  rule(`（((?:[年月日时]|${LAYER})(?:、(?:[年月日时]|${LAYER}))+)）`, (_, x) => ` (${members(x)})`),
  rule('本命年（流年地支与年支相同）', '本命年 (the year’s branch is the birth year’s)'),
  rule('冲太岁（流年地支冲年支）', '冲太岁 (the year’s branch clashes with the birth year’s)'),
  rule('岁运并临（流年与大运同干支）', '岁运并临 (the year and the 大运 have the same 干支)'),
  rule(`这一年(\\d+)月(\\d+)日交运，之前走(童限|${S}${B})`, (_, m, d, x) => `the 大运 changes on ${monthDay(m, d)} this year; before that it is ${x}`),
  rule('参考（各家说法不一，不改方向）：', 'for reference (schools differ, no change of direction): '),
  rule(`(${LAYER})地支(${B})落在日柱空亡（(${B}{2})）`, (_, k, b, e) => `the ${k} branch ${b} falls in the day pillar’s 空亡 (${e})`),
  rule(`(${LAYER})(${S}${B})逢`, (_, k, gz) => `${k} ${gz} meets `),

  // The 方面 of a 八字 layer
  rule(`(${ASPECT})：这一层不直接牵动${ASPECT}的十神，主要看方向`, (_, a) => `${w(a)}: this layer does not touch its 十神, so go mainly by the direction`),
  rule(`(${ASPECT})：看五行偏枯和日柱（各家只说倾向）`, (_, a) => `${w(a)}: read from how lopsided the elements are and the day pillar (schools speak only of tendencies)`),
  rule(`(?<=${ASPECT}：)看(?=${G})`, ''),
  rule(`(${G})（(${E})，(为喜|为忌|看情况)）`, (_, g, e, st) => `${g} (${w(e)}, ${w(st)})`),
  rule(`([${S.slice(1, -1)}${B.slice(1, -1)}])(${E})是(${G})（([^（）]+)），(为喜|为忌|看情况)`, (_, c, e, g, x, st) => `${c} ${w(e)} is ${g} (${w(x)}), ${w(st)}`),
  rule('，月柱受冲，环境变动', ': the month pillar is hit, so surroundings change'),

  // The 流月 of a year
  rule('流月较顺（从当前这个月起）：', 'Smoother months (from this one on): '),
  rule('流月要留意（从当前这个月起）：', 'Months to watch (from this one on): '),
  rule('流月较顺：', 'Smoother months: '),
  rule('流月要留意：', 'Months to watch: '),
  rule('剩下的月份没有偏阻力的', 'none of those left is hindering'),
  rule('已过的流月：', 'Months already over: '),
  rule('。这些已经过去，不要当成往后的建议', '. These are past, and not advice for what is ahead'),
  rule(`(${S}${B})月（(\\d+)月(\\d+)日起(，当前)?，(${V})：`, (_, gz, m, d, now, v) => `${gz} month (from ${monthDay(m, d)}${now ? ', now' : ''}, ${w(v)}: `),
  rule(`(${S}${B})月（(\\d+)月(\\d+)日起）`, (_, gz, m, d) => `${gz} month (from ${monthDay(m, d)})`),

  // 紫微
  rule('本命：命宫(.)：', (_, b) => `Natal: 命宫 in ${b}: `),
  rule('无主星，借对宫', 'no principal star, so the opposite palace’s are read'),
  rule(`身宫在(${PALACE})`, (_, p) => `身宫 in ${p}`),
  rule('生年四化：', 'Birth-year 四化: '),
  rule(`(${STAR})化([禄权科忌])在(${PALACE})`, (_, s, m, p) => `${s}化${m} in ${p}`),
  rule('（吉）', ' (lucky)'),
  rule('（凶）', ' (unlucky)'),
  rule(`借对宫(${STAR})([庙旺得利平不陷]?)`, (_, s, b) => `${s}${b} from the opposite palace `),
  rule(`对宫(${PALACE})半分`, (_, p) => `half of the opposite ${p} `),
  rule(`三合(${PALACE})半分`, (_, p) => `half of ${p} (三合) `),
  rule(`(${LAYER})(${PALACE})三方四正平均宫位分 ([-\\d.]+)`, (_, k, p, x) => `average palace score of the three palaces facing the ${k} ${p} (三方四正): ${x}`),
  rule(`(${LAYER})(${PALACE})在本命(${PALACE})（(${B})）`, (_, k, p, q, b) => `the ${k} ${p} is the natal ${q} (${b})`),
  rule(`(${ASPECT})：(${LAYER})(${PALACE})在本命(${PALACE})，(偏强|强|中|偏弱|弱)`, (_, a, k, p, q, b) => `${w(a)}: the ${k} ${p} is the natal ${q}, ${w(b)}`),
  rule(`(${ASPECT})：本命(${PALACE})（(${B})）`, (_, a, p, b) => `${w(a)}: the natal ${p} (${b}), `),
  rule('宫位分 ([-\\d.]+)（(偏强|强|中|偏弱|弱)）', (_, x, b) => `palace score ${x} (${w(b)})`),
  rule(`(${STAR})化([禄权科忌])入本命(${PALACE})`, (_, s, m, p) => `${s}化${m} enters the natal ${p}`),
  rule(`，入(${PALACE})（`, (_, p) => `, which is the ${p} (`),
  rule(`，冲(${PALACE})（`, (_, p) => `, clashing with the ${p} (`),
  rule(`，照(${PALACE})（`, (_, p) => `, facing the ${p} (`),
  rule('（中）', ' (mixed)'),
  rule('化([禄权科忌])入(?=[、；。]|$)', (_, m) => `化${m} enters`),
  rule('化([禄权科忌])照(?=[、；。]|$)', (_, m) => `化${m} faces it`),
  rule('化忌冲(?=[、；。]|$)', '化忌 clashes with it'),
  rule(`(${LAYER})四化不全`, (_, k) => `the 四化 of the ${k} are incomplete`),
  rule(`忌叠：(${LAYER})化忌与(.+?)（(\\d)忌）`, (_, k, x, n) => `忌叠: the ${k} 化忌 is ${x.replace(/(生年|大运|大限|流年|流月|流日)忌(同宫|对冲)/g, (__: string, who: string, how: string) => `${how === '同宫' ? 'in the same palace as' : 'opposite'} the ${who === '生年' ? 'birth-year' : who} 忌`)} (${n} 忌)`),
  rule(`禄忌同宫：(${PALACE})`, (_, p) => `禄 and 忌 in the same palace: ${p}`),
  rule(`大限 (${S}${B})（(?:(\\d+)–(\\d+)岁)?，命宫在本命(${PALACE})）`, (_, gz, a, b, p) => `大限 ${gz} (${a ? `age ${a}–${b}, ` : ''}命宫 in the natal ${p})`),
  rule('（农历(\\d+)年）', (_, y) => ` (lunar year ${y})`),
  rule('（农历(\\d+)月(?:(\\d+)日)?）', (_, m, d) => ` (lunar month ${m}${d ? `, day ${d}` : ''})`),

  // What is left of a line: 方面, 方向, punctuation
  rule(`(?<=，)接近(${V})`, (_, v) => `close to ${w(v)}`),
  rule(`[：:] ?(${V})(?=[，。])`, (_, v) => `: ${w(v)}`),
  rule(`(${ASPECT})(?=：|\\)|，)`, (_, a) => w(a)),
  rule('格局：', '格局: '),
  rule('调候：', '调候: '),
  rule('本命：', 'Natal: '),
  rule('；', '; '),
  rule('：', ': '),
  rule('[，、]', ', '),
  rule('。(?=\\S)', '. '),
  rule('。', '.'),
  rule(' ?（', ' ('),
  rule('）', ')'),
  rule('「', '“'),
  rule('」', '”'),
  rule('(?<=\\S)  +', ' '),
  rule(' +(?=[,.;:)])', ''),
  rule('(?<=\\. )(the|stem|branch|for)(?= )', (_, x) => x[0].toUpperCase() + x.slice(1)),
)

/** A piece of the program's basis, as lib/baziSteps and lib/ziweiSteps write it, in English */
export function basisEnglish(text: string): string {
  return RULES.reduce((s, [re, to]) => s.replace(re, to as string), text)
}
