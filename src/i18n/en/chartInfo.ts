// English for what the 紫微 stars and the 星盘 planets, signs, houses and aspects stand for
// (lib/ziweiInfo.ts, lib/astroInfo.ts): the bubbles and the 白话解读 cards. Written by name and keyed
// to the Chinese sentence below, so the Chinese is not repeated here. Star, palace and 四化 names
// stay Chinese; Western astrology uses its own English names.
import { ASPECT_INFO, HOUSE_INFO, PLANET_INFO, SIGN_INFO } from '../../lib/astroInfo'
import { BRIGHTNESS_INFO, MUTAGEN_INFO, SANFANG_INFO, STAR_INFO } from '../../lib/ziweiInfo'

const PLANETS: Record<keyof typeof PLANET_INFO, string> = {
  sun: 'Self, will and vitality: who you want to become. Your everyday “star sign” is your Sun sign.',
  moon: 'Emotions, security and instinct: inner needs, and the mark left by early family life.',
  mercury: 'How you think, communicate and learn.',
  venus: 'Love, taste and values, and how you get along with people and enjoy life.',
  mars: 'Drive, desire and push; also how you compete and show anger.',
  jupiter: 'Growth, opportunity and belief. Where it sits, growth and luck come more easily.',
  saturn: 'Duty, limits and discipline. Where it sits takes time and effort, and brings maturity.',
  uranus: 'Change, independence and breakthroughs, often sudden. A generational planet: for one person, look mostly at its house.',
  neptune: 'Ideals, inspiration and fantasy, sometimes confusion. A generational planet: for one person, look mostly at its house.',
  pluto: 'Deep change, power and renewal. A generational planet: for one person, look mostly at its house.',
  node: 'The North Node (Dragon’s Head): said to be the direction to grow towards in this life.',
  southNode: 'The South Node (Dragon’s Tail), always opposite the North Node: familiar patterns that come naturally but need letting go.',
  asc: 'The Ascendant: the point of the zodiac on the eastern horizon at birth. The first impression you give and how you meet the world; the 1st house starts here.',
  mc: 'The Midheaven: the highest point of the zodiac at birth. Career direction, public role and life goals; the 10th house starts here.',
}

const SIGNS: string[] = [
  'Pioneering, direct and quick to act; ruled by Mars.',
  'Steady, practical and fond of comfort; ruled by Venus.',
  'Curious, adaptable and good at communicating; ruled by Mercury.',
  'Sensitive, home-loving and in need of emotional security; ruled by the Moon.',
  'Confident, warm and expressive; ruled by the Sun.',
  'Careful, practical and always improving things; ruled by Mercury.',
  'Cares about relationships, balance and fairness; ruled by Venus.',
  'Deep and focused, with strong feelings and a need for control; ruled by Pluto (traditionally Mars).',
  'Optimistic, freedom-loving and in search of meaning; ruled by Jupiter.',
  'Down-to-earth, goal-minded and responsible; ruled by Saturn.',
  'Independent and rational, drawn to groups and new ideas; ruled by Uranus (traditionally Saturn).',
  'Empathetic, romantic and imaginative; ruled by Neptune (traditionally Jupiter).',
]

const HOUSES: string[] = [
  'Self, appearance and outlook on life',
  'Money, possessions and self-worth',
  'Communication, learning, siblings and short trips',
  'Home, roots and inner belonging',
  'Creativity, romance, fun and children',
  'Daily work, health and habits',
  'Partners, cooperation and open rivals',
  'Shared assets, intimacy and transformation',
  'Belief, higher education, long journeys and philosophy',
  'Career, social standing and public image',
  'Friends, groups and hopes',
  'The unconscious, solitude, hidden things and the spiritual',
]

const ASPECTS: Record<keyof typeof ASPECT_INFO, string> = {
  conjunction: 'Conjunction (0°): the two planets merge. The strongest aspect; good or bad depends on the planets.',
  sextile: 'Sextile (60°): harmonious and full of opportunity, but you have to take it up.',
  square: 'Square (90°): tension and conflict. It brings pressure, and also growth.',
  trine: 'Trine (120°): smooth and harmonious, like a natural gift.',
  opposition: 'Opposition (180°): pulled both ways, seeking a balance, often met through other people.',
}

const GROUPS: Record<string, string> = {
  '北斗主星 · 帝座': 'Major star of the Northern Dipper · the emperor',
  南斗主星: 'Major star of the Southern Dipper',
  '南斗主星 · 将星': 'Major star of the Southern Dipper · the general',
  北斗主星: 'Major star of the Northern Dipper',
  中天主星: 'Major star of the central sky',
  '六吉星 · 辅佐': 'Six lucky stars · support',
  '六吉星 · 科甲': 'Six lucky stars · learning',
  '六吉星 · 贵人': 'Six lucky stars · benefactor',
  '吉星 · 禄星': 'Lucky star · wealth',
  '吉星 · 驿马': 'Lucky star · travel',
  六煞星: 'Six harsh stars',
  桃花星: 'Romance star',
  解厄星: 'Relief star',
  杂曜: 'Minor star',
  '杂曜 · 吉': 'Minor star · lucky',
  '杂曜 · 德星': 'Minor star · virtue',
  '杂曜 · 凶': 'Minor star · unlucky',
  '杂曜 · 空': 'Minor star · void',
}

const STARS: Record<string, string> = {
  紫微: 'The star of honour. Dignity, leadership and self-respect. It does best with lucky stars such as 左辅, 右弼, 文昌, 文曲, 天魁 and 天钺 around it; without them it can turn proud and isolated.',
  天机: 'The star of kindness. Wisdom, strategy and change: quick-minded and good at planning, but also prone to overthinking and restlessness.',
  太阳: 'The star of rank. Openness, reputation and giving; keen to help others. In a chart it also stands for the father, husband or son. Brighter in the daytime palaces (卯 to 午).',
  武曲: 'The star of earned wealth. Firm, decisive, good with money and at getting things done; blunt, and a little solitary.',
  天同: 'The star of blessings. Gentle, content and fond of comfort, and well liked; also easy-going to the point of lacking drive.',
  廉贞: 'The star of restraint, also called the second romance star. Strong-willed, with a clear sense of right and wrong, talent and social skill; with harsh stars or 化忌 it points to legal trouble or injury.',
  天府: 'The treasury star. Steady, conservative, good at saving and managing, and generous. It likes 禄存 or 化禄, and fears an “empty treasury”.',
  太阴: 'The star of riches. Wealth, property and gentle beauty; sensitive and mild. In a chart it also stands for the mother, wife or daughter. Brighter in the night-time palaces.',
  贪狼: 'The star of romance. Desire, social life and many talents and interests, with a bent for the mystical and religious; in excess, indulgence in drink and romance.',
  巨门: 'The star of shadow. Eloquence, research and a questioning mind, but it easily draws arguments and gossip. Suited to work that relies on speaking, such as teaching, law or sales.',
  天相: 'The seal star. Assisting, fairness, service and daily needs, with care for appearance. The palaces on either side matter a great deal: between wealth and shelter (财荫夹印) it is lucky, between punishment and 化忌 (刑忌夹印) unlucky.',
  天梁: 'The star of shelter. Protection, the manner of an elder, integrity, and turning bad luck into good; also aloof, and apt to meddle.',
  七杀: 'Drive, independence and boldness; dares to act, with a life of larger ups and downs. Sharing a palace with 紫微, it is said that 紫微 turns its force into authority (紫微化杀为权).',
  破军: 'The star of spending. Breaks the old to build the new; pioneering, changeable and unconventional. Also using things up, impatience and a life of many changes.',

  左辅: 'Help and support from peers; generous and steady. Strongest when it shares a palace with 右弼, or the two flank one.',
  右弼: 'Help and benefactors; more flexible and quick than 左辅. Strongest when it shares a palace with 左辅, or the two flank one.',
  文昌: 'Study, exams, documents and formal learning; favours recognition.',
  文曲: 'Eloquence, the arts and inspiration, more the unconventional kind of talent; also a touch of romance.',
  天魁: 'The daytime one of the two 天乙贵人 (benefactors). Support from elders and superiors, and more opportunities.',
  天钺: 'The night-time one of the two 天乙贵人 (benefactors). Help from the opposite sex, or from people behind the scenes.',

  禄存: 'Income, stability and savings, on the cautious side. 擎羊 and 陀罗 always sit in the palaces on either side of it.',
  天马: 'Travel, moving and change. Together with 禄存 or 化禄 it is called 禄马交驰: making money on the move.',

  擎羊: 'The star of punishment. Hardness and conflict: injuries, rivalry, obstacles out in the open. Used well, it is decisiveness.',
  陀罗: 'The star of hindrance. Delay and entanglement, obstacles out of sight; slow but persistent.',
  火星: 'Impatience and outbursts; change comes suddenly. Sharing a palace with 贪狼 it forms 火贪格, sudden gains.',
  铃星: 'Much like 火星, but darker and longer-lasting. Sharing a palace with 贪狼 it forms 铃贪格.',
  地空: 'Daydreams, disappointment and loss; also fresh, unconventional ideas and a bent for philosophy and religion.',
  地劫: 'Material loss and large ups and downs; also going one’s own way.',

  红鸾: 'Love, marriage, happy events and popularity. 天喜 is always in the opposite palace.',
  天喜: 'Celebrations, childbirth and joy. 红鸾 is always in the opposite palace.',
  天姚: 'Charm, flirtation and artistic talent; also tangled feelings.',
  咸池: 'The harsh romance star. Desire and pleasure; feelings can easily lead to trouble.',

  解神: 'Placed by the month. Eases disputes and misfortune.',
  年解: 'Placed by the year’s branch. Relieves misfortune and legal trouble.',

  三台: 'Paired with 八座. Status, ceremony and promotion.',
  八座: 'Paired with 三台. Status, ceremony and promotion.',
  恩光: 'Favour and honours; good for exams.',
  天贵: 'Distinction; respected by others.',
  台辅: 'Position and support; good for documents and posts.',
  封诰: 'Awards and recognition; good for reputation.',
  天官: 'Official rank and status.',
  天福: 'Blessings and enjoyment.',
  天巫: 'Promotion and inheritance; also a link with religion and the mystical.',
  天厨: 'Food and good eating; also skill at cooking.',
  天才: 'Talent and cleverness.',
  天寿: 'Long life and steadiness.',
  龙池: 'Paired with 凤阁. Artistic talent, bearing and literary grace.',
  凤阁: 'Paired with 龙池. Artistic talent, bearing and literary grace.',
  天德: 'Turns bad luck into good and lightens misfortune.',
  月德: 'Turns bad luck into good and lightens misfortune.',
  龙德: 'Placed by the 中州派 school. Relieves misfortune and brings help from others.',
  华盖: 'Aloof and refined; drawn to religion and the arts.',
  天刑: 'Punishment, discipline and self-control; also medicine, law, the military and police.',
  天月: 'Illness, mostly the long-lasting kind.',
  阴煞: 'People working against you in secret, and hidden matters.',
  天哭: 'Worry and sorrow.',
  天虚: 'Emptiness and waste.',
  孤辰: 'Loneliness and distant family ties; counted as worse in a man’s chart.',
  寡宿: 'Loneliness and distant family ties; counted as worse in a woman’s chart.',
  蜚廉: 'Gossip, arguments and petty people.',
  破碎: 'Loss, and things left incomplete.',
  大耗: 'Placed by the 中州派 school. Loss and money draining away.',
  劫杀: 'Placed by the 中州派 school. Hardship and accidents.',
  天伤: 'Usually in the 交友宫 (仆役宫), flanking the 迁移宫 with 天使; the 中州派 school moves it to the 疾厄宫 for 阴男 and 阳女. Harm and loss when a period reaches it.',
  天使: 'Usually in the 疾厄宫, flanking the 迁移宫 with 天伤; the 中州派 school moves it to the 交友宫 for 阴男 and 阳女. Illness and misfortune when a period reaches it.',
  天空: 'In the palace after the birth year’s branch. Daydreams and idealism; less practical in getting things done.',
  旬空: 'The void branches of the birth year’s ten-day cycle (旬). Hollow rather than solid: lucky stars do less good, unlucky ones less harm.',
  截路: '截路空亡 is placed by the year’s stem over two adjoining palaces; the star in the 阳 palace is called 截路. Blockage: things are easily cut off halfway.',
  空亡: '截路空亡 is placed by the year’s stem over two adjoining palaces; the star in the 阴 palace is called 空亡. Things come to nothing, and both good and bad are weakened.',
  截空: 'The 中州派 school places only one 截空: where 截路 would be for a 阳 year stem, where 空亡 would be for a 阴 one. Blockage and things coming to nothing.',
}

const MUTAGENS: Record<string, string> = {
  禄: '化禄 brings income, opportunity and goodwill, and lets the star’s strengths come through more easily.',
  权: '化权 brings power, control and a chance to show ability, along with rivalry and stubbornness.',
  科: '化科 brings reputation, learning and benefactors, and eases misfortune.',
  忌: '化忌 brings obstacles, fixation and a sense of debt; matters of the palace this star is in meet more setbacks.',
}

const BRIGHTNESS: Record<string, string> = {
  庙: 'Brightest: the star shows its full nature.',
  旺: 'Next to 庙: strong.',
  得: 'Well placed: fairly strong.',
  利: 'Slightly favourable.',
  平: 'Average strength.',
  不: 'Poorly placed: not strong enough.',
  陷: 'Darkest: the star’s negative side shows more easily.',
}

const SANFANG =
  '三方四正 is the palace itself, the one opposite (six away) and the two in trine (four away each way). A palace is read with the stars of all four: it is the main one, the opposite palace affects it most directly, and the two in trine help or hold it back.'

/** English by name, keyed instead by the Chinese text of that name */
const byText = (zh: Record<string, string>, en: Record<string, string>) =>
  Object.fromEntries(Object.entries(en).flatMap(([k, v]) => (zh[k] ? [[zh[k], v]] : [])))

export const CHART_INFO: Record<string, string> = {
  ...byText(PLANET_INFO, PLANETS),
  ...byText(Object.fromEntries(SIGN_INFO.entries()), Object.fromEntries(SIGNS.entries())),
  ...byText(Object.fromEntries(HOUSE_INFO.entries()), Object.fromEntries(HOUSES.entries())),
  ...byText(ASPECT_INFO, ASPECTS),
  ...GROUPS,
  ...byText(Object.fromEntries(Object.entries(STAR_INFO).map(([k, v]) => [k, v.nature])), STARS),
  ...byText(MUTAGEN_INFO, MUTAGENS),
  ...byText(BRIGHTNESS_INFO, BRIGHTNESS),
  [SANFANG_INFO]: SANFANG,
}
