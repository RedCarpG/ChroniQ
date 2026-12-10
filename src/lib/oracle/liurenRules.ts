// 大六壬 findings (RFC-daliuren §4, 乙档): the lines of 《畢法賦》 whose conditions can be read off the
// chart alone — branches, stems, 天將, 旬空 — each with its number, the line, and where it stands in
// 《六壬大全》(四庫全書本) 卷九、卷十. Lines that need the asker's 年命 or a reading of the matter are left
// to the AI. The conditions are this app's reading of the 賦 and its notes (grade B).

import type { Finding } from './meihuaRules'
import { BRANCHES, JI_GONG, nobleOf, STEMS, type LiurenChart } from './liuren'

export const LIUREN_RULES_VERSION = 'liuren-rules@1'

const V9 = '《六壬大全》卷九「畢法賦上」'
const V10 = '《六壬大全》卷十「畢法賦下」'

const b = (x: string) => BRANCHES.indexOf(x as never)
const m12 = (n: number) => ((n % 12) + 12) % 12
/** 日祿: 甲寅 乙卯 丙戊巳 丁己午 庚申 辛酉 壬亥 癸子 */
const LU = [2, 3, 5, 6, 5, 6, 8, 9, 11, 0]
/** 六合 */
const HE = (x: number) => m12(1 - x)
/** 驛馬 of a branch: 申子辰寅, 寅午戌申, 巳酉丑亥, 亥卯未巳 */
const HORSE = (x: number) => [2, 11, 8, 5][x % 4]
/** 墓: 木未 火戌 金丑 水土辰 */
const TOMB: Record<string, number> = { 木: 7, 火: 10, 金: 1, 水: 4, 土: 4 }
const STEM_EL = ['木', '木', '火', '火', '土', '土', '金', '金', '水', '水']
const BRANCH_EL = ['水', '土', '木', '木', '土', '火', '火', '土', '金', '金', '土', '水']

/** Each rule's place in the 賦 (第N), the order the page lists them in */
export const BIFA_ORDER: Record<string, number> = {
  'LR-BF-01': 1, 'LR-BF-02': 2, 'LR-BF-05': 5, 'LR-BF-06': 6, 'LR-BF-07': 7, 'LR-BF-08': 8, 'LR-BF-36': 11,
  'LR-BF-37': 15, 'LR-BF-13': 16, 'LR-BF-14': 17, 'LR-BF-38': 18, 'LR-BF-15': 21, 'LR-BF-16': 22, 'LR-BF-39': 23, 'LR-BF-40': 24,
  'LR-BF-17': 25, 'LR-BF-18': 26, 'LR-BF-41': 27, 'LR-BF-42': 29, 'LR-BF-44': 31, 'LR-BF-45': 32,
  'LR-BF-46': 33, 'LR-BF-47': 35, 'LR-BF-27': 41, 'LR-BF-48': 42, 'LR-BF-49': 45, 'LR-BF-50': 47, 'LR-BF-51': 49,
  'LR-BF-52': 50, 'LR-BF-53': 82, 'LR-BF-35': 88,
}

export const LIUREN_RULE_IDS = Object.keys(BIFA_ORDER)

/** 生: 木火土金水 each gives birth to the next; 克: each beats the one two on */
const ELS = ['木', '火', '土', '金', '水']
const GEN = (e: string) => ELS[(ELS.indexOf(e) + 1) % 5]
const KE = (e: string) => ELS[(ELS.indexOf(e) + 2) % 5]
/** 天將 elements */
const GENERAL_EL: Record<string, string> = { 贵人: '土', 腾蛇: '火', 朱雀: '火', 六合: '木', 勾陈: '土', 青龙: '木', 天空: '土', 白虎: '金', 太常: '土', 玄武: '水', 太阴: '金', 天后: '水' }
/** 長生, as 《六壬大全》 has it: 水土同宮 (戊己壬癸 申) */
const BIRTH: Record<string, number> = { 木: 11, 火: 2, 金: 5, 水: 8, 土: 8 }
/** 三合 and 方 (三會) groups: the element the three make together */
const GROUPS: [number[], string][] = [
  [[8, 0, 4], '水'], [[11, 3, 7], '木'], [[2, 6, 10], '火'], [[5, 9, 1], '金'],
  [[11, 0, 1], '水'], [[2, 3, 4], '木'], [[5, 6, 7], '火'], [[8, 9, 10], '金'],
]
/** The three transmissions' element: their 局 or 方 when they make one, or the one they share */
function chainElement(chain: number[]): string | null {
  const set = [...new Set(chain)].sort((a, b) => a - b).join()
  for (const [g, e] of GROUPS) if ([...g].sort((a, b) => a - b).join() === set) return e
  const els = new Set(chain.map((x) => BRANCH_EL[x]))
  return els.size === 1 ? [...els][0] : null
}

export function liurenFindings(c: LiurenChart): Finding[] {
  const out: Finding[] = []
  const stem = STEMS.indexOf(c.day.stem)
  const branch = b(c.day.branch)
  const ji = JI_GONG[stem]
  const heaven = c.heaven.map(b)
  const placeOf = (x: number) => heaven.indexOf(x)
  const ganUp = b(c.lessons[0].upper)
  const zhiUp = b(c.lessons[2].upper)
  const chain = c.transmissions.map((t) => b(t.branch))
  const all = [...c.lessons.map((l) => b(l.upper)), ...chain]
  const sixty = [...Array(60)].findIndex((_, n) => n % 10 === stem && n % 12 === branch)
  const head = m12(sixty - (sixty % 10))
  const tail = m12(head + 9)
  const add = (ruleId: string, topic: Finding['topic'], says: string, quote: string, source: string, text: string, params: Record<string, string | number> = {}, extra: Partial<Finding> = {}) =>
    out.push({ ruleId, topic, says, quote, source, evidence: { text, params }, kind: '原文', grade: 'B', ...extra })
  const n = (x: number) => BRANCHES[x]
  const stemEl = STEM_EL[stem]
  const branchEl = BRANCH_EL[branch]
  const el = (x: number) => BRANCH_EL[x]
  const voidAt = (x: number) => c.void.includes(n(x))
  /** 空 or 落空: void itself, or sitting on a void place */
  const empty = (x: number) => voidAt(x) || voidAt(placeOf(x))
  const chainEl = chainElement(chain)
  const chainStr = chain.map(n).join('')

  // 第一 前後引從: 初傳臨干（或支）前一位，末傳臨其後一位
  const first = placeOf(chain[0])
  const last = placeOf(chain[2])
  if (first === m12(ji + 1) && last === m12(ji - 1)) add('LR-BF-01', 'overall', '初末引从日干，宜进职升迁', '前後引從陞遷吉', V9, '初传临{a}，末传临{b}，夹住干寄宫{g}', { a: BRANCHES[first], b: BRANCHES[last], g: BRANCHES[ji] })
  else if (first === m12(branch + 1) && last === m12(branch - 1)) add('LR-BF-01', 'overall', '初末引从日支，宜迁宅', '前後引從陞遷吉', V9, '初传临{a}，末传临{b}，夹住日支{g}', { a: BRANCHES[first], b: BRANCHES[last], g: BRANCHES[branch] })
  // 第二 首尾相見: 干上旬尾、支上旬首（或反之）
  if ((ganUp === tail && zhiUp === head) || (ganUp === head && zhiUp === tail)) add('LR-BF-02', 'overall', '首尾相见，事有始有终', '首尾相見始終宜', V9, '干上{g}、支上{z}，旬首{h}、旬尾{t}', { g: BRANCHES[ganUp], z: BRANCHES[zhiUp], h: BRANCHES[head], t: BRANCHES[tail] })
  // 第五、六 六陽數足 / 六隂相繼: 課傳皆陽或皆陰
  if (all.every((x) => x % 2 === 0)) add('LR-BF-05', 'overall', '课传皆阳，宜公开行事', '六陽數足須公用', V9, '四课上神和三传都是阳支')
  if (all.every((x) => x % 2 === 1)) add('LR-BF-06', 'overall', '课传皆阴，宜私不宜公，事多昏昧', '六隂相繼儘昏迷', V9, '四课上神和三传都是阴支')
  // 第七 旺禄臨身 / 第八 權攝不正禄臨支
  if (ganUp === LU[stem]) add('LR-BF-07', 'overall', '日禄临干，宜守不宜妄动', '旺禄臨身徒妄作', V9, '干上{x}是日禄', { x: BRANCHES[ganUp] })
  if (zhiUp === LU[stem]) add('LR-BF-08', 'overall', '日禄临支，权摄不正、受屈于人', '權攝不正禄臨支', V9, '支上{x}是日禄', { x: BRANCHES[zhiUp] })
  // 空上乘空: 干上旬空，又乘天空
  if (c.void.includes(BRANCHES[ganUp]) && c.lessons[0].general === '天空') add('LR-BF-13', 'overall', '空上乘空，所言多虚', '空上乗空事莫追', V9, '干上{x}旬空，乘天空', { x: BRANCHES[ganUp] })
  // 進茹空亡: 三傳順進一位，初傳旬空
  if (chain[1] === m12(chain[0] + 1) && chain[2] === m12(chain[1] + 1) && c.transmissions[0].void) add('LR-BF-14', 'move', '进茹而初传空亡，宜退步', '進茹空亡宜退步', V9, '三传{c}顺进，初传旬空', { c: chain.map((x) => BRANCHES[x]).join('') })
  // 交車相合: 干上神合支，支上神合干（寄宮）
  if (HE(ganUp) === branch && HE(zhiUp) === ji) add('LR-BF-15', 'overall', '交车相合，宜交易、交关', '交車相合交闗利', V9, '干上{g}合日支，支上{z}合干寄宫', { g: BRANCHES[ganUp], z: BRANCHES[zhiUp] })
  // 上下皆合: 干支上神相合，地盤干支亦相合
  if (HE(ganUp) === zhiUp && HE(ji) === branch) add('LR-BF-16', 'overall', '上下皆合，两心相齐', '上下皆合兩心齊', V9, '干上{g}与支上{z}相合，寄宫与日支相合', { g: BRANCHES[ganUp], z: BRANCHES[zhiUp] })
  // 金日逢丁 / 水日逢丁: 三傳遁干見丁
  const ding = c.transmissions.some((t) => t.stem === '丁')
  if (ding && (stem === 6 || stem === 7)) add('LR-BF-17', 'overall', '金日逢丁，防凶祸动', '金日逢丁㐫禍動', V9, '庚辛日，三传遁干见丁')
  if (ding && (stem === 8 || stem === 9)) add('LR-BF-18', 'overall', '水日逢丁，财动', '水日逢丁財動之', V9, '壬癸日，三传遁干见丁')
  // 富貴干支逢禄馬: 干上支之驛馬，支上干之禄
  if (ganUp === HORSE(branch) && zhiUp === LU[stem]) add('LR-BF-27', 'overall', '干上驿马、支上日禄，真富贵', '富貴干支逢禄馬', V9, '干上{g}是驿马，支上{z}是日禄', { g: BRANCHES[ganUp], z: BRANCHES[zhiUp] })
  // 干支乘墓: 干上神是干之墓，支上神是支之墓
  if (ganUp === TOMB[STEM_EL[stem]] && zhiUp === TOMB[BRANCH_EL[branch]]) add('LR-BF-35', 'overall', '干支乘墓，人宅昏沉', '干支乘墓各昏迷', V10, '干上{g}、支上{z}各是墓', { g: BRANCHES[ganUp], z: BRANCHES[zhiUp] })

  // ── the second batch (R3) ──
  // 第十一 衆鬼雖彰全不畏: 三傳（或其局）皆日鬼，干上神能制之
  if (chainEl && KE(chainEl) === stemEl && KE(el(ganUp)) === chainEl)
    add('LR-BF-36', 'overall', '三传皆鬼，干上神能制，终不为害', '衆鬼雖彰全不畏', `${V9}第十一`, '三传{c}属{e}，克日干；干上{g}属{ge}，克{e}', { c: chainStr, e: chainEl, g: n(ganUp), ge: el(ganUp) })
  // 第十五 脱上逢脱: 日干生干上神，干上神又生所乘天將
  const ganGeneralEl = GENERAL_EL[c.lessons[0].general]
  if (GEN(stemEl) === el(ganUp) && GEN(el(ganUp)) === ganGeneralEl)
    add('LR-BF-37', 'overall', '脱上逢脱，防虚诈、耗散', '脱上逢脱防虚詐', `${V9}第十五`, '日干{s}生干上{g}，{g}又生所乘{t}', { s: c.day.stem, g: n(ganUp), t: c.lessons[0].general })
  // 第十八 踏脚空亡: 三傳退連茹而有空
  const back = chain[1] === m12(chain[0] - 1) && chain[2] === m12(chain[1] - 1)
  if (back && c.transmissions.some((t) => t.void))
    add('LR-BF-38', 'move', '退茹逢空，宜进不宜退', '踏脚空亡進用宜', `${V9}第十八`, '三传{c}一位一位退，又逢旬空', { c: chainStr })
  // 第二十三 彼求我事: 初傳起支上，末傳歸干上
  if (chain[0] === zhiUp && chain[2] === ganUp && ganUp !== zhiUp)
    add('LR-BF-39', 'overall', '初起支上、末归干上：他人来求于我', '彼求我事支傳干', `${V9}第二十三`, '初传{a}是支上神，末传{b}是干上神', { a: n(chain[0]), b: n(chain[2]) })
  // 第二十四 我求彼事: 初傳起干上，末傳歸支上
  if (chain[0] === ganUp && chain[2] === zhiUp && ganUp !== zhiUp)
    add('LR-BF-40', 'overall', '初起干上、末归支上：我求于人，宜低心下意', '我求彼事干傳支', `${V9}第二十四`, '初传{a}是干上神，末传{b}是支上神', { a: n(chain[0]), b: n(chain[2]) })
  // 第二十七 傳財化鬼: 三傳皆日財，生起干上日鬼
  if (chainEl && KE(stemEl) === chainEl && KE(el(ganUp)) === stemEl)
    add('LR-BF-41', 'overall', '三传皆财，生起干上之鬼：因财致祸', '傳財化鬼財休覔', `${V9}第二十七`, '三传{c}属{e}，是日财；干上{g}是日鬼', { c: chainStr, e: chainEl, g: n(ganUp) })
  // 第二十九 眷屬豐盈居狹宅: 三傳生干、脫支
  if (chainEl && GEN(chainEl) === stemEl && GEN(branchEl) === chainEl)
    add('LR-BF-42', 'overall', '三传生干、脱支：人口丰盈而居室狭窄', '眷屬豐盈居狹宅', `${V9}第二十九`, '三传{c}属{e}：生日干{s}，又受日支{z}所生', { c: chainStr, e: chainEl, s: c.day.stem, z: c.day.branch })
  // 第三十一 三傳遞生: 初生中、中生末、末生干（或倒過來）
  const [e0, e1, e2] = chain.map(el)
  if ((GEN(e0) === e1 && GEN(e1) === e2 && GEN(e2) === stemEl) || (GEN(e2) === e1 && GEN(e1) === e0 && GEN(e0) === stemEl))
    add('LR-BF-44', 'overall', '三传递生日干，有人举荐', '三傳遞生人舉薦', `${V9}第三十一`, '三传{c}一个生一个，生到日干{s}', { c: chainStr, s: c.day.stem })
  // 第三十二 三傳互克: 初克中、中克末、末克干（或倒過來）
  if ((KE(e0) === e1 && KE(e1) === e2 && KE(e2) === stemEl) || (KE(e2) === e1 && KE(e1) === e0 && KE(e0) === stemEl))
    add('LR-BF-45', 'overall', '三传递克日干，众人相欺', '三傳互尅衆人欺', `${V9}第三十二`, '三传{c}一个克一个，克到日干{s}', { c: chainStr, s: c.day.stem })
  // 第三十三 有始無終難變易: 初長生末墓（有始無終）；初墓末長生（先難後易）
  const earth = stemEl === '土' ? { bang: '戊己日的长生，六壬多取水土同宫（长生在申），也有取火土同宫（在寅）的；这里照《六壬大全》取申' } : {}
  if (chain[0] === BIRTH[stemEl] && chain[2] === TOMB[stemEl])
    add('LR-BF-46', 'overall', '初传长生、末传入墓：有始无终', '有始無終難變易', `${V9}第三十三`, '初传{a}是日干长生，末传{b}是日干之墓', { a: n(chain[0]), b: n(chain[2]) }, earth)
  else if (chain[0] === TOMB[stemEl] && chain[2] === BIRTH[stemEl])
    add('LR-BF-46', 'overall', '初传是墓、末传长生：先难后易', '有始無終難變易', `${V9}第三十三`, '初传{a}是日干之墓，末传{b}是日干长生', { a: n(chain[0]), b: n(chain[2]) }, earth)
  // 第三十五 人宅受脫: 干上、支上各脫干支，或交互相脫
  if ((GEN(stemEl) === el(ganUp) && GEN(branchEl) === el(zhiUp)) || (GEN(branchEl) === el(ganUp) && GEN(stemEl) === el(zhiUp)))
    add('LR-BF-47', 'overall', '人宅受脱，防耗失、盗窃', '人宅受脱俱招盜', `${V9}第三十五`, '干上{g}、支上{z}都是被干支所生的脱气', { g: n(ganUp), z: n(zhiUp) }, { grade: 'C' })
  // 第四十二 三奇: 三傳遁干全是甲戊庚或乙丙丁（旬遁之法）
  const stems = c.transmissions.map((t) => t.stem ?? '').sort().join('')
  if (stems === '庚戊甲'.split('').sort().join('') || stems === '丁丙乙'.split('').sort().join(''))
    add('LR-BF-48', 'overall', '三传遁得三奇，尊崇吉庆，可消灾祸', '尊崇傳内遇三奇', `${V9}第四十二`, '三传遁干{s}', { s: c.transmissions.map((t) => t.stem).join('') })
  // 第四十五 晝夜貴加: 所用貴人加在另一貴人的地盤上
  const other = nobleOf(stem, !c.daytime, c.schools.nobleRhyme)
  const noble = b(c.noble.branch)
  if (placeOf(noble) === other)
    add('LR-BF-49', 'overall', '昼夜贵人相加：求事要经两位贵人', '晝夜貴加求兩責', `${V9}第四十五`, '{w}贵{x}加在{o}贵{y}的本位上', { w: c.daytime ? '昼' : '夜', x: n(noble), o: c.daytime ? '夜' : '昼', y: n(other) })
  // 第四十七 貴雖在獄: 貴人臨地盤辰戌（乙辛日不作獄論；臨日支辰戌是入宅）
  const nobleAt = placeOf(noble)
  if ((nobleAt === 4 || nobleAt === 10) && nobleAt !== branch)
    add(
      'LR-BF-50',
      'overall',
      stem === 1 || stem === 7 ? '贵人临辰戌，乙辛日反宜干贵' : '贵人入狱：干贵则怒，宜私谋暗祷',
      '貴雖在獄宜臨干',
      `${V9}第四十七`,
      '贵人{x}临地盘{p}',
      { x: n(noble), p: n(nobleAt) },
      { grade: 'C' },
    )
  // 第四十九 兩貴受克: 晝夜貴人所臨之地都克它
  if (KE(el(placeOf(noble))) === el(noble) && KE(el(placeOf(other))) === el(other))
    add('LR-BF-51', 'overall', '两贵受克，不宜干贵', '兩貴受尅難干貴', `${V9}第四十九`, '{x}临{p}、{y}临{q}，都受所临之地克', { x: n(noble), p: n(placeOf(noble)), y: n(other), q: n(placeOf(other)) })
  // 第五十 二貴皆空: 晝夜貴人都空亡或落空
  if (empty(noble) && empty(other))
    add('LR-BF-52', 'overall', '二贵皆空，所许多虚，换旬才有望', '二貴皆空虛喜期', `${V9}第五十`, '昼夜贵人{x}、{y}都空亡或坐在空亡上', { x: n(noble), y: n(other) })
  // 第八十二 不行傳: 中末空亡（或落空），只以初傳論
  if (empty(chain[1]) && empty(chain[2]))
    add('LR-BF-53', 'overall', '中末皆空，只看初传', '不行傳者考初時', `${V10}第八十二`, '中传{a}、末传{b}空亡或坐在空亡上', { a: n(chain[1]), b: n(chain[2]) })
  return out.sort((x, y) => BIFA_ORDER[x.ruleId] - BIFA_ORDER[y.ruleId])
}
