// The 紫微 格局 (lib/ziweiPatterns.ts) in English, for its card: the verses and meanings are whole
// sentences, looked up; what makes, strengthens and breaks a pattern in a chart is put together there
// from a fixed set of templates, each with a rule here. Star, palace and 格局 names stay Chinese.
// __tests__/basis.test.ts runs many charts through and fails on any Chinese left that is not a name.

const SENTENCES: Record<string, string> = {
  '紫府同宫，终身福厚': '紫微 and 天府 in one palace: good fortune all one’s life',
  '帝星与库星同守命宫，主稳重有度量，一生衣食丰足；喜左辅右弼、天魁天钺来会。':
    'The emperor star and the treasury star hold the 命宫 together: steady and large-minded, well provided for through life. Better still when 左辅 右弼 or 天魁 天钺 join.',
  '君臣庆会，才擅经邦': 'Lord and ministers meet: a gift for running a state',
  '紫微为君、辅弼为臣，君臣相得：主有统筹领导之才，又得人辅助。紫微无辅弼则成孤君。':
    '紫微 is the lord, 左辅 and 右弼 the ministers, and they work well together: a talent for planning and leading, with people to help. Without them 紫微 is a lord alone.',
  '府相朝垣，千钟食禄': '天府 and 天相 attend the palace: a great salary',
  '财库与印星从两个三合宫来朝命宫，主衣食丰足、处事稳当，宜在机构中担当要职。':
    'The treasury and the seal attend the 命宫 from its two 三合 palaces: well provided for and steady in affairs, suited to a senior post in an organisation.',
  机月同梁作吏人: '天机, 太阴, 天同 and 天梁 make an official',
  '四星齐会，性情温和、心思细密，宜在机关、学校、医疗等稳定的机构中凭专业与资历累积，不宜大起大落的投机。':
    'With all four stars met: gentle and careful, best at building up skill and seniority in a stable place such as government, a school or medicine, and not suited to speculation.',
  '阳梁昌禄，胪传第一名': '太阳, 天梁, 文昌 and 禄: first on the examination list',
  '主读书考试运佳，利功名、学术与专业资格，宜走考试与学问之路。':
    'Lucky in study and exams; good for honours, scholarship and professional qualifications. The path of exams and learning suits.',
  '日照雷门，富贵荣华': 'The sun lights the gate of thunder: wealth, rank and glory',
  '太阳在卯，旭日东升，主光明磊落、积极进取，名声早显。': '太阳 in 卯 is the rising sun: open, upright and enterprising, with a name made early.',
  '太阳居午，谓之日丽中天，有专权之贵': '太阳 in 午 is called the sun at its height: the rank of one who holds power',
  '太阳在午，日正当中、光辉最盛，主有魄力与名望，宜任公众与管理之职；也须防锋芒太露。':
    '太阳 in 午 is the sun at noon, at its brightest: drive and standing, suited to public and managing roles. Take care not to outshine others too much.',
  '月朗天门，进爵封侯': 'The moon is bright at heaven’s gate: titles and honours',
  '太阴在亥，月入天门，主温和清秀、心思细腻，利财富与田宅。': '太阴 in 亥 is the moon at heaven’s gate: gentle, refined and sensitive; good for wealth and property.',
  '太阴在子，月映沧海，主清雅聪慧、富于才情。': '太阴 in 子 is the moon over the sea: refined, intelligent and gifted.',
  '日月守命，不如照合并明': 'Sun and moon in the 命宫 are not as good as both shining on it',
  '日月同守命宫，阴阳兼备，但在丑未一明一暗，力量不如日月从三方照合；主性情多面、一生起伏。':
    'Sun and moon together hold the 命宫, yin and yang both, but in 丑 or 未 one is bright and the other dim, so they are weaker than when shining in from the other palaces: many-sided, with ups and downs in life.',
  '日月夹命，不权则富': 'Sun and moon on either side of the 命宫: if not power, then wealth',
  '日月分居命宫两侧，得光明照耀，主得贵人提携；日月庙旺才是真夹。':
    'Sun and moon stand on either side of the 命宫 and light it: helped on by others. It truly counts only when both are bright (庙 or 旺).',
  '明珠出海，财官双美': 'A bright pearl out of the sea: wealth and rank both fine',
  '命宫借三方的日月：太阳在卯、太阴在亥皆得地，从两个三合宫拱照，主才华外显、财官双美。':
    'The 命宫 borrows the sun and moon: 太阳 in 卯 and 太阴 in 亥 are both well placed and shine in from its two 三合 palaces. Talent that shows, with wealth and rank both fine.',
  '巨门子午科权禄，石中隐玉福兴隆': '巨门 in 子 or 午 with 科, 权 or 禄: jade hidden in stone, and fortune flourishes',
  '巨门在子午坐命，如玉藏石中：才学深藏，早年未必得志，中年后凭口才与专业显达；喜化禄、化权、化科。':
    '巨门 in the 命宫 at 子 or 午 is like jade inside stone: learning kept deep, perhaps unrecognised when young, then rising from middle age by eloquence and expertise. Better with 化禄, 化权 or 化科.',
  '七杀朝斗，爵禄荣昌': '七杀 faces the Dipper: titles and pay flourish',
  '七杀坐命寅申，与对宫紫微天府相朝，主有魄力担当，能开创立业、掌握权柄。':
    '七杀 in the 命宫 at 寅 or 申 faces 紫微 and 天府 opposite: bold and ready to take charge, able to found an enterprise and hold power.',
  '七杀坐命子午，对宫紫微相照，主刚毅果决，奋发而有成。': '七杀 in the 命宫 at 子 or 午, with 紫微 shining from the opposite palace: resolute and decisive, succeeding by effort.',
  '破军在子午入庙，主开创力强、敢作敢为，能在变动中建功；忌见煞忌。':
    '破军 at 子 or 午 is at its brightest (庙): strong at starting things, daring, and able to achieve in times of change. Harmed by the 煞 stars and 化忌.',
  武贪不发少年人: '武曲 and 贪狼 do not make the young rich',
  '财星武曲与贪狼同守，主经营理财之才，大器晚成，三十岁后方渐发达。':
    'The wealth star 武曲 and 贪狼 hold the palace together: a head for business and money that matures late, prospering only after thirty.',
  '贪狼火星居庙旺，名镇诸邦': '贪狼 and 火星 in bright palaces: a name that awes every land',
  '贪狼遇火星，主突发之机与横财，来得快也去得快，宜见好就收。': '贪狼 meets 火星: sudden chances and windfalls, which go as fast as they come. Stop while ahead.',
  '贪狼遇铃星，主突发之机与横财，来得快也去得快，宜见好就收。': '贪狼 meets 铃星: sudden chances and windfalls, which go as fast as they come. Stop while ahead.',
  '禄马交驰，发财远郡': '禄 and 马 gallop together: riches made far away',
  '禄与天马相逢，主在奔波变动、远行异地中求财得财。': '禄 meets 天马: money sought and found on the move, in change and far from home.',
  '禄存与化禄相会，主财源充足、一生衣禄丰厚。': '禄存 and 化禄 meet: ample sources of money, and well provided for through life.',
  '科权禄拱，名誉昭彰': '科, 权 and 禄 surround the palace: a shining reputation',
  '禄、权、科三化齐会，主名利双收，机遇多而能把握。': '禄, 权 and 科 all meet: both fame and gain, with many chances and the ability to take them.',
  '左辅右弼分居命宫两侧来夹，主一生多得平辈与下属之助。': '左辅 and 右弼 stand on either side of the 命宫: much help through life from peers and those one leads.',
  '文昌文曲夹命，主聪明好学、有文采，利考试与文书。': '文昌 and 文曲 on either side of the 命宫: bright, studious and good with words; good for exams and paperwork.',
  昌曲夹命最为奇: '文昌 and 文曲 on either side of the 命宫: the most remarkable of all',
  '天魁天钺夹命，主多遇贵人提携。': '天魁 and 天钺 on either side of the 命宫: often helped on by people of standing.',
  '天乙贵人一坐一照，主在家出外都有贵人相助。': 'One noble star in the palace and one shining on it: people to help both at home and away.',
  '天相为印，左右得天梁之荫与禄星之财相夹，主得庇荫与财助，做事有依靠。':
    '天相 is the seal, with the shelter of 天梁 on one side and the wealth of 禄 on the other: protection and money behind one, and something to rely on.',
  '天相之印被擎羊之刑与化忌夹制，主受人牵连、多是非与劳碌，宜谨守本分。':
    'The seal of 天相 is pinned between the 刑 of 擎羊 and a 化忌: dragged into others’ troubles, with disputes and toil. Best to keep to one’s own duties.',
  羊陀夹忌为败局: '擎羊 and 陀罗 on either side of a 忌: a losing pattern',
  '命宫化忌又被羊陀夹制，主做事多阻、易因小失大，宜稳守、少冒险。':
    'A 化忌 in the 命宫 pinned between 擎羊 and 陀罗: many obstacles, and much lost for little. Best to hold steady and take few risks.',
  '火星铃星夹命，主性急易躁、易有突发的波折。': '火星 and 铃星 on either side of the 命宫: impatient and quick-tempered, with sudden setbacks.',
  火铃夹命为败局: '火星 and 铃星 on either side of the 命宫: a losing pattern',
  '地空地劫夹命，主想法多变、钱财难聚，宜务实。': '地空 and 地劫 on either side of the 命宫: changeable ideas and money that is hard to keep. Best to be practical.',
  空劫夹命为败局: '地空 and 地劫 on either side of the 命宫: a losing pattern',
  '马头带箭，镇卫边疆': 'An arrow at the horse’s head: guarding the frontier',
  '主刚强好胜，宜武职、竞争激烈或需冲劲的事业，能在逆境中立威；也须防刑伤。':
    'Tough and competitive: suited to uniformed service or work that is fiercely contested or needs drive, and able to win respect in adversity. Beware of injury.',
  '七杀、破军、贪狼总在三方相会，命逢其一即为杀破狼格局：一生变动多、敢闯敢拼，宜开创而不宜守成。':
    '七杀, 破军 and 贪狼 always meet across the 三方, so any one of them in the 命宫 makes this pattern: a life of many changes, daring and hard-driving, better at starting things than at keeping them.',
  '命宫空宫，性格多受环境与他人影响，适应力强；看命以对宫主星为主，再参看本宫辅星。':
    'An empty 命宫: a character shaped much by surroundings and other people, and adaptable. It is read mainly by the principal stars opposite, then by its own lesser stars.',
}

const N = '[\\u4e00-\\u9fff]{2,3}'
type Rule = [RegExp, string | ((...m: string[]) => string)]
const r = (p: string, to: Rule[1]): Rule => [new RegExp(p, 'g'), to]
const RULES: Rule[] = [
  // What makes it
  r('^(.{2})、(.{2})同坐命宫（(.)）$', (_, a, b, m) => `${a} and ${b} share the 命宫 (${m})`),
  r('^紫微坐命，左辅、右弼夹命$', '紫微 in the 命宫, with 左辅 and 右弼 on either side'),
  r('^紫微坐命，左辅、右弼会入三方四正$', '紫微 in the 命宫, with 左辅 and 右弼 in its 三方四正'),
  r(`^天府、天相分居命宫的三合宫（(${N})、(${N})）来朝$`, (_, a, b) => `天府 and 天相 attend from the two 三合 palaces of the 命宫 (${a}, ${b})`),
  r('^天机、太阴、天同、天梁四星齐会命宫三方四正$', '天机, 太阴, 天同 and 天梁 all meet in the 三方四正 of the 命宫'),
  r('^太阳、天梁、文昌与(禄存|化禄)齐会命宫三方四正$', (_, a) => `太阳, 天梁, 文昌 and ${a} all meet in the 三方四正 of the 命宫`),
  r('^(.{2})在(.)宫坐命，对宫(.+)有(.*)相照$', (_, s, b, p, x) => `${s} in the 命宫 at ${b}, with ${x.split('、').join(' and ')} shining from the opposite palace, ${p}`),
  r('^(.{2})在(.)宫(入庙)?坐命$', (_, s, b, k) => `${s} in the 命宫 at ${b}${k ? ', at its brightest (庙)' : ''}`),
  r('^命宫在未、无主星，太阳在卯、太阴在亥从三合拱照$', 'The 命宫 is at 未 with no principal star, and 太阳 in 卯 and 太阴 in 亥 shine in from its 三合 palaces'),
  r('^(.{2})、(.{2})分居命宫两侧来夹$', (_, a, b) => `${a} and ${b} stand on either side of the 命宫`),
  r(`^贪狼与(.{2})同宫（(${N})），在命宫三方四正$`, (_, f, p) => `贪狼 and ${f} share a palace (${p}) in the 三方四正 of the 命宫`),
  r(`^(.+?)与天马同宫（(${N})），会入命宫三方四正$`, (_, l, p) => `${l} and 天马 share a palace (${p}) that meets the 命宫 in its 三方四正`),
  r(`^(.+?)与天马对拱（(${N})、(${N})），会入命宫三方四正$`, (_, l, a, b) => `${l} and 天马 face each other (${a}, ${b}) and meet the 命宫 in its 三方四正`),
  r('^禄存与化禄（(.{2})）同会命宫三方四正$', (_, s) => `禄存 and 化禄 (${s}) both meet in the 三方四正 of the 命宫`),
  r('^生年化禄、化权、化科都会入命宫三方四正（(.+)）$', (_, x) => `The birth year’s 化禄, 化权 and 化科 all meet in the 三方四正 of the 命宫 (${x.split('、').join(', ')})`),
  r(`^天魁、天钺一在命宫、一在对宫(${N})$`, (_, p) => `天魁 and 天钺, one in the 命宫 and one opposite, in ${p}`),
  r(`^天相坐命，一侧天梁（(${N})）、一侧(禄存|化禄)（(${N})）相夹$`, (_, a, l, b) => `天相 in the 命宫, between 天梁 (${a}) and ${l} (${b})`),
  r('^天相坐命，一侧擎羊、一侧化忌相夹$', '天相 in the 命宫, between 擎羊 and a 化忌'),
  r('^命宫(.{2})化忌，擎羊、陀罗前后相夹$', (_, s) => `${s}化忌 in the 命宫, between 擎羊 and 陀罗`),
  r('^命宫坐(.+)，七杀、破军、贪狼会于三方四正$', (_, x) => `${x.split('、').join(' and ')} in the 命宫; 七杀, 破军 and 贪狼 meet across its 三方四正`),
  r(`^命宫没有主星，借对宫(${N})的(.+)来看$`, (_, p, x) => `No principal star in the 命宫, so it is read by ${x === '星曜' ? 'the stars' : x.split('、').join(' and ')} of the opposite palace, ${p}`),
  // What strengthens and breaks it, in a list
  r('(?<=^|；)会左辅右弼(?=；|$)', 'meets 左辅 or 右弼'),
  r('(?<=^|；)会辅弼(?=；|$)', 'meets 左辅 or 右弼'),
  r('(?<=^|；)会魁钺(?=；|$)', 'meets 天魁 or 天钺'),
  r('(?<=^|；)会昌曲(?=；|$)', 'meets 文昌 or 文曲'),
  r('(?<=^|；)会(禄存|化禄|化科)(?=；|$)', (_, x) => `meets ${x}`),
  r('(?<=^|；)会([^；]+)', (_, x) => `meets ${x.split('、').join(', ')}`),
  r('天府逢空劫（空库）', '天府 meets 地空 or 地劫 (an empty treasury)'),
  r('逢空劫，财来财去', 'meets 地空 or 地劫: money comes and goes'),
  r('逢空劫', 'meets 地空 or 地劫'),
  r('逢([^；]+)', (_, x) => `meets ${x.split('、').join(' and ')}`),
  r('(太阳|太阴|贪狼)庙旺', (_, s) => `${s} is bright (庙 or 旺)`),
  r('太阳落陷，阳梁失辉', '太阳 is dim (陷), so the pattern loses its light'),
  r('(太阳|太阴)落陷', (_, s) => `${s} is dim (陷)`),
  r('再见火铃', '火星 or 铃星 is there too'),
  r('又见羊陀', '擎羊 or 陀罗 is there too'),
  r('天马宫见化忌', 'a 化忌 in the palace of 天马'),
  r('(.{2})化忌也在三方四正', (_, s) => `${s}化忌 is in the 三方四正 too`),
  r('；', '; '),
]

/** A line of the 格局 card, as lib/ziweiPatterns writes it, in English */
export const patternEnglish = (text: string): string => SENTENCES[text] ?? RULES.reduce((s, [re, to]) => s.replace(re, to as string), text)
