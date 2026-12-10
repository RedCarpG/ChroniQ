// 大六壬 findings (RFC-daliuren §4, 乙档): the lines of 《畢法賦》 whose conditions can be read off the
// chart alone — branches, stems, 天將, 旬空 — each with its number, the line, and where it stands in
// 《六壬大全》(四庫全書本) 卷九、卷十. Lines that need the asker's 年命 or a reading of the matter are left
// to the AI. The conditions are this app's reading of the 賦 and its notes (grade B).

import type { Finding } from './meihuaRules'
import { BRANCHES, JI_GONG, STEMS, type LiurenChart } from './liuren'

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

export const LIUREN_RULE_IDS = [
  'LR-BF-01', 'LR-BF-02', 'LR-BF-05', 'LR-BF-06', 'LR-BF-07', 'LR-BF-08', 'LR-BF-13', 'LR-BF-14',
  'LR-BF-15', 'LR-BF-16', 'LR-BF-17', 'LR-BF-18', 'LR-BF-27', 'LR-BF-35',
] as const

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
  const add = (ruleId: string, topic: Finding['topic'], says: string, quote: string, source: string, text: string, params: Record<string, string | number> = {}) =>
    out.push({ ruleId, topic, says, quote, source, evidence: { text, params }, kind: '原文', grade: 'B' })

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
  if (ganUp === HORSE(branch) && zhiUp === LU[stem]) add('LR-BF-27', 'overall', '干上驿马、支上日禄，真富贵', '富貴干支逢禄馬', V10, '干上{g}是驿马，支上{z}是日禄', { g: BRANCHES[ganUp], z: BRANCHES[zhiUp] })
  // 干支乘墓: 干上神是干之墓，支上神是支之墓
  if (ganUp === TOMB[STEM_EL[stem]] && zhiUp === TOMB[BRANCH_EL[branch]]) add('LR-BF-35', 'overall', '干支乘墓，人宅昏沉', '干支乘墓各昏迷', V10, '干上{g}、支上{z}各是墓', { g: BRANCHES[ganUp], z: BRANCHES[zhiUp] })
  return out
}
