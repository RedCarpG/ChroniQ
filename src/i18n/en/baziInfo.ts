// English for the 八字 bubbles: the concepts, 纳音, 十二长生 (lib/glossary.ts) and 神煞
// (lib/shenshaInfo.ts). Written by name and keyed to the Chinese sentence, like chartInfo.ts.
// 干支, 十神 and the names themselves stay Chinese.
import { CONCEPTS, SOUND_INFO, TERRAIN_INFO } from '../../lib/glossary'
import { SHENSHA_INFO } from '../../lib/shenshaInfo'

/** name → what it is, and how to read it */
const CONCEPT: Record<string, [string, string?]> = {
  主星: [
    'The 十神 (Ten Gods) relation of this pillar’s stem to the Day Master, the stem of the day pillar. The day stem is the Day Master itself.',
    'The 十神 come from how the five elements generate and control each other, and from yin and yang: what generates me is 印, what I control is 财, what controls me is 官杀.',
  ],
  天干: ['The ten stems 甲乙丙丁戊己庚辛壬癸: the element a pillar shows on the outside.'],
  地支: ['The twelve branches 子丑寅卯辰巳午未申酉戌亥: a pillar’s root and its season.', 'Branches clash, combine, punish and harm one another.'],
  藏干: [
    'The stems hidden inside a branch, by strength from top to bottom: main (本气), middle (中气) and residual (余气).',
    'Beside each is its 十神 to the Day Master, which shows what the branch does from within.',
  ],
  纳音: [
    'The “sound element”: the sixty 干支 matched to the five elements through the five notes. Each two neighbours share one; 甲子 and 乙丑 are both 海中金.',
    'Traditionally used for the year of birth and for matching couples. It differs from the elements of the stem and branch themselves.',
  ],
  星运: [
    'Which of the twelve life stages (十二长生) the Day Master is at in this pillar’s branch.',
    'It shows where the Day Master is strong: 长生, 临官 and 帝旺 are strong stages; 病, 死 and 绝 are weak ones.',
  ],
  自坐: ['Which of the twelve life stages (十二长生) this pillar’s own stem is at in its own branch: how strong the pillar is by itself.'],
  空亡: [
    'The void branches, also called 旬空. The sixty 干支 run in tens; ten stems take only ten of the twelve branches, and the two left over are the void of that ten.',
    'When a branch of the chart or of a period falls in the void, tradition holds that its effect, good or bad, is weaker.',
  ],
  神煞: [
    'Lucky and unlucky stars worked out from the day stem, year stem, month branch and so on: a side reference in traditional reading.',
    'Hover over each one to see how it is found and what it means.',
  ],
  大运: ['Ten-year periods counted forwards or backwards from the month pillar, beginning at the starting age.'],
  流年: ['The 干支 of each year, which changes at 立春 (Start of Spring).'],
  流月: ['The solar-term months of a year: each runs from its opening term (立春, 惊蛰 …) to the day before the next.'],
  流日: ['The day pillar of each day in the month.'],
  胎元: ['The 干支 of the month of conception: the month stem moved on by one and the month branch by three. Traditionally read for what one is born with.'],
  胎息: ['The 干支 that combines with the day pillar, its stem by 五合 and its branch by 六合. Read with the 胎元 for what one is born with.'],
  命宫: ['A palace found from the birth month and hour, with a stem added. Traditionally read for the basic pattern of a life.'],
  身宫: ['A second palace found from the birth month and hour, the counterpart of the 命宫. Traditionally read for what one makes of life.'],
}

const SOUNDS: Record<string, string> = {
  海中金: 'Gold at the bottom of the sea: real but hidden, waiting for its moment.',
  炉中火: 'Fire in a furnace: it thrives on wood, and tempers what it touches.',
  大林木: 'A great forest: thick with leaves, and grand in scale.',
  路旁土: 'Earth by the roadside: it carries all who pass, plain and solid.',
  剑锋金: 'A sword’s edge, forged in fire: hard, sharp and strong.',
  山头火: 'Fire on a hilltop: bright, and seen from afar.',
  涧下水: 'A stream in a ravine: clear and slender.',
  城头土: 'Earth of a city wall: firm, and good at holding on.',
  白蜡金: 'Metal fresh from the ore, pale as wax: it still needs fire to be made into something.',
  杨柳木: 'Willow by the water: soft, and moving with the wind.',
  泉中水: 'Water from a spring: it never stops rising.',
  屋上土: 'Tiles on a roof: shelter from wind and rain.',
  霹雳火: 'Lightning: violent, loud and quick to change.',
  松柏木: 'Pine and cypress: evergreen, hardy, upright and lasting.',
  长流水: 'A long river: flowing on without end.',
  沙中金: 'Gold in sand: reserved, and seen only once washed out.',
  山下火: 'Fire at the foot of a hill, like the last of the sunset: gentle, not fierce.',
  平地木: 'Young trees on the plain: growing steadily.',
  壁上土: 'Earth on a wall: it takes its form from what it leans on, and stays put.',
  金箔金: 'Gold leaf: thin, decorative and fine.',
  覆灯火: 'A lamp’s flame: it lights a room, an image of learning.',
  天河水: 'Rain and dew from the sky: it nourishes everything.',
  大驿土: 'Earth of the post road: it leads everywhere.',
  钗钏金: 'Gold of hairpins and bracelets: delicate and pretty.',
  桑柘木: 'Mulberry trees, which feed silkworms: above all, useful.',
  大溪水: 'Streams run together: rushing on, lively and strong.',
  沙中土: 'Sand by the water: loose and changeable.',
  天上火: 'The sun: shining on all the earth, open and upright.',
  石榴木: 'A pomegranate tree heavy with fruit: an image of harvest.',
  大海水: 'The ocean: vast and deep, with room for everything.',
}

const STAGES: Record<string, string> = {
  长生: 'Like a birth: life begins and strength starts to grow.',
  沐浴: 'Like a baby being bathed: tender and easily affected. Also called 败地.',
  冠带: 'Like a youth coming of age: maturing.',
  临官: 'Like an adult taking office: strong. Also called 禄.',
  帝旺: 'Like the prime of life: strength at its peak.',
  衰: 'Past the peak: strength starts to fade.',
  病: 'Like an illness: strength is low.',
  死: 'Like the last breath: strength is very low.',
  墓: 'Like a tomb or a storehouse: things are put away and kept. Also called 库.',
  绝: 'The form is gone and the breath nearly so, and a new beginning stirs.',
  胎: 'Like conception: a new life begins to form.',
  养: 'Like a child growing in the womb, waiting to be born.',
}

const TRIO = 'By the 三合 group of the year or day branch: '
const DAY = 'By the day stem, in the branches: '
const DAY_OR_YEAR = 'By the day stem (or year stem), in the branches: '
const DAYS = 'The day pillar is one of '

/** name → how it is found, what it means */
const STARS: Record<string, [string, string]> = {
  天乙贵人: [`${DAY_OR_YEAR}甲 戊 庚 take 丑 未; 乙 己 take 子 申; 丙 丁 take 亥 酉; 壬 癸 take 卯 巳; 辛 takes 寅 午.`, 'The luckiest star of all: people who help turn up when needed, and bad turns to good.'],
  太极贵人: [`${DAY_OR_YEAR}甲 乙 take 子 午; 丙 丁 take 卯 酉; 戊 己 take 辰 戌 丑 未; 庚 辛 take 寅 亥; 壬 癸 take 巳 申.`, 'Bright and eager to learn, drawn to philosophy and the esoteric; said to bring blessings and long life.'],
  文昌贵人: [`${DAY_OR_YEAR}甲 takes 巳; 乙 takes 午; 丙 戊 take 申; 丁 己 take 酉; 庚 takes 亥; 辛 takes 子; 壬 takes 寅; 癸 takes 卯.`, 'Intelligent and gifted; good for study, exams and writing.'],
  国印贵人: [`${DAY_OR_YEAR}甲 takes 戌; 乙 takes 亥; 丙 戊 take 丑; 丁 己 take 寅; 庚 takes 辰; 辛 takes 巳; 壬 takes 未; 癸 takes 申.`, 'The seal of office: good for public posts and management; honest and true to one’s word.'],
  禄神: [`${DAY}where the day stem is at 临官. 甲 takes 寅; 乙 takes 卯; 丙 戊 take 巳; 丁 己 take 午; 庚 takes 申; 辛 takes 酉; 壬 takes 亥; 癸 takes 子.`, 'Food, pay and good health: a steady living through life.'],
  羊刃: [`${DAY}for yang stems, one place past the 禄. 甲 takes 卯; 丙 戊 take 午; 庚 takes 酉; 壬 takes 子. Schools differ on yin stems.`, 'Fierce, decisive and bold. It helps a weak Day Master; with a strong one it tends to rashness, and loss or injury is to be guarded against.'],
  红艳煞: [`${DAY}甲 乙 take 午; 丙 takes 寅; 丁 takes 未; 戊 己 take 辰; 庚 takes 戌; 辛 takes 酉; 壬 takes 子; 癸 takes 申.`, 'Romantic and attractive to others, with a taste for flirtation.'],
  金舆: [`${DAY}two places past the 禄. 甲 takes 辰; 乙 takes 巳; 丙 戊 take 未; 丁 己 take 申; 庚 takes 戌; 辛 takes 亥; 壬 takes 丑; 癸 takes 寅.`, 'The golden carriage: help from a spouse, a comfortable life and travelling in ease.'],
  天德贵人: ['By the month branch, in the stems and branches of the four pillars: 寅 takes 丁; 卯 takes 申; 辰 takes 壬; 巳 takes 辛; 午 takes 亥; 未 takes 甲; 申 takes 癸; 酉 takes 寅; 戌 takes 丙; 亥 takes 乙; 子 takes 巳; 丑 takes 庚.', 'Few disasters in life and bad turned to good; a kind heart.'],
  天德合: ['The stem or branch that combines with the 天德 (stems by 五合, branches by 六合).', 'Works like 天德, a little weaker.'],
  月德贵人: ['By the 三合 group of the month branch, among the stems: 寅午戌 takes 丙; 申子辰 takes 壬; 亥卯未 takes 甲; 巳酉丑 takes 庚.', 'Blessings, peace and bad turned to good; with 天德 it makes the “two virtues” (二德).'],
  月德合: ['The stem that combines with the 月德: 丙 with 辛, 壬 with 丁, 甲 with 己, 庚 with 乙.', 'Works like 月德, a little weaker.'],
  天医: ['By the month branch: the branch just before it.', 'Health and long life; a tie with medicine, psychology or religion.'],
  将星: [`${TRIO}the middle branch of the three. 申子辰 takes 子; 寅午戌 takes 午; 巳酉丑 takes 酉; 亥卯未 takes 卯.`, 'The general’s star: able to lead and organise, and respected for it.'],
  驿马: [`${TRIO}申子辰 takes 寅; 寅午戌 takes 申; 巳酉丑 takes 亥; 亥卯未 takes 巳.`, 'The post horse: travel, moving about, making a life elsewhere or changing jobs.'],
  桃花: [`Also called 咸池. ${TRIO}申子辰 takes 酉; 寅午戌 takes 卯; 巳酉丑 takes 午; 亥卯未 takes 子.`, 'Peach blossom: charm, good looks and being liked; too much of it, and love gets tangled.'],
  华盖: [`${TRIO}the storehouse branch of the three. 申子辰 takes 辰; 寅午戌 takes 戌; 巳酉丑 takes 丑; 亥卯未 takes 未.`, 'The canopy: clever and aloof, fond of art, religion and the esoteric; inclined to solitude.'],
  劫煞: [`${TRIO}申子辰 takes 巳; 寅午戌 takes 亥; 巳酉丑 takes 寅; 亥卯未 takes 申.`, 'Unexpected loss and disputes; put to good use, also decisive and resourceful.'],
  亡神: [`${TRIO}申子辰 takes 亥; 寅午戌 takes 巳; 巳酉丑 takes 申; 亥卯未 takes 寅.`, 'Deep and guarded; also disputes and lawsuits. Put to good use, a strategist.'],
  灾煞: [`${TRIO}the branch that clashes with the 将星. 申子辰 takes 午; 寅午戌 takes 子; 巳酉丑 takes 卯; 亥卯未 takes 酉.`, 'Accidents and injury: take care.'],
  孤辰: ['By the 三会 group of the year branch: 亥子丑 takes 寅; 寅卯辰 takes 巳; 巳午未 takes 申; 申酉戌 takes 亥.', 'Solitary by nature, with thin family ties; traditionally held to matter more for men.'],
  寡宿: ['By the 三会 group of the year branch: 亥子丑 takes 戌; 寅卯辰 takes 丑; 巳午未 takes 辰; 申酉戌 takes 未.', 'Loneliness and a difficult marriage; traditionally held to matter more for women.'],
  红鸾: ['By the year branch: 卯 for a 子 year, then backwards through the branches (丑 takes 寅, 寅 takes 丑, 卯 takes 子, 辰 takes 亥 …).', 'Love and weddings: a time when a match is likely.'],
  天喜: ['The branch opposite the 红鸾: 酉 for a 子 year, 申 for a 丑 year …', 'Happy events; the counterpart of 红鸾.'],
  丧门: ['By the year branch, two places ahead: 寅 for a 子 year, 卯 for a 丑 year …', 'Mourning and grief.'],
  吊客: ['By the year branch, two places behind: 戌 for a 子 year, 亥 for a 丑 year …', 'Mourning and visits of condolence; the counterpart of 丧门.'],
  魁罡: [`${DAYS}庚辰, 庚戌, 壬辰, 戊戌.`, 'Strong-willed, decisive, clever and bold; does badly when punished or clashed.'],
  阴差阳错: [`${DAYS}丙子, 丁丑, 戊寅, 辛卯, 壬辰, 癸巳, 丙午, 丁未, 戊申, 辛酉, 壬戌, 癸亥.`, 'Traditionally held to mean ups and downs in marriage and friction with in-laws.'],
  十恶大败: [`${DAYS}甲辰, 乙巳, 丙申, 丁亥, 戊戌, 己丑, 庚辰, 辛巳, 壬申, 癸亥 (the day stem’s 禄 falls in the void).`, 'Poor at handling money, and apt to lose it.'],
  孤鸾煞: [`${DAYS}乙巳, 丁巳, 辛亥, 戊申, 甲寅, 壬子, 丙午, 戊午.`, 'A difficult marriage and thin ties between spouses.'],
  十灵日: [`${DAYS}甲辰, 乙亥, 丙辰, 丁酉, 戊午, 庚戌, 庚寅, 辛亥, 壬寅, 癸未.`, 'Quick-witted and nimble, with sharp intuition.'],
  金神: ['The day or hour pillar is 乙丑, 己巳 or 癸酉.', 'Hard and decisive; traditionally glad of a Fire period to temper it.'],
  天赦: ['By the season of the month: 戊寅 days in spring (寅 卯 辰 months), 甲午 in summer, 戊申 in autumn, 甲子 in winter.', 'The day of pardon in each season: bad turned to good through life, and few disasters.'],
}

/** [Chinese, English] pairs of two-line notes, as a dictionary */
const pairs = (names: string[], zh: (k: string) => (string | undefined)[], en: (k: string) => (string | undefined)[]) =>
  Object.fromEntries(names.flatMap((k) => zh(k).flatMap((text, i) => (text && en(k)?.[i] ? [[text, en(k)[i]!]] : []))))

export const BAZI_INFO: Record<string, string> = {
  ...pairs(Object.keys(CONCEPT), (k) => [CONCEPTS[k]?.what, CONCEPTS[k]?.read], (k) => CONCEPT[k]),
  ...pairs(Object.keys(SOUNDS), (k) => [SOUND_INFO[k]], (k) => [SOUNDS[k]]),
  ...pairs(Object.keys(STAGES), (k) => [TERRAIN_INFO[k]], (k) => [STAGES[k]]),
  ...pairs(Object.keys(STARS), (k) => [SHENSHA_INFO[k]?.rule, SHENSHA_INFO[k]?.meaning], (k) => STARS[k]),
}
