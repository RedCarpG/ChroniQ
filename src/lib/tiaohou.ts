// 调候用神: for each 日主 and each month, the 天干 《穷通宝鉴》(《栏江网》, 余春台 编) takes, in its order.
// Months from 寅 (正月, 立春) to 丑. Started from the commonly reproduced summary table and checked cell
// by cell against the plain text (Wikisource 《穷通宝鉴》): where the text says 「先X后Y」「X为尊，Y次之」
// the order follows the text (12 cells differ from the summary table, see docs/schools.md). The text
// lacks 十二月乙木 and is unclear on 甲 in 丑月, so those keep the table's reading. Grade B.

/** 日主 → twelve months (寅 … 丑) → the 用神 天干, first choice first */
export const TIAOHOU: Record<string, string[]> = {
  甲: ['丙癸', '庚丙丁戊己', '庚壬丁', '癸丁庚', '癸丁庚', '丁庚癸', '丁庚壬', '丁丙庚', '丁癸庚壬甲', '庚丁丙戊', '丁庚丙', '丁庚丙'],
  乙: ['丙癸', '丙癸', '癸丙戊', '癸', '癸丙', '癸丙', '丙癸己', '癸丙丁', '癸辛', '丙戊', '丙', '丙'],
  丙: ['壬庚', '壬己', '壬甲', '壬癸庚', '壬庚', '壬庚', '壬戊', '壬癸', '甲壬', '甲戊庚壬', '壬戊己', '壬甲'],
  丁: ['甲庚', '庚甲', '甲庚戊', '甲庚', '壬庚癸', '甲壬庚', '甲庚丙戊', '甲庚丙戊', '甲庚戊', '甲庚', '甲庚', '甲庚'],
  戊: ['丙甲癸', '丙甲癸', '甲丙癸', '甲丙癸', '壬甲丙', '癸丙甲', '丙癸甲', '丙癸', '甲癸丙', '甲丙', '丙甲', '丙甲'],
  己: ['丙庚甲', '甲癸丙', '丙癸甲', '癸丙', '癸丙', '癸丙', '癸丙', '癸丙', '甲癸丙', '丙甲戊', '丙甲戊', '丙甲戊'],
  庚: ['丙甲丁戊壬', '丁甲庚丙', '甲丁壬癸', '壬戊丙丁', '壬癸', '丁甲', '丁甲', '丁甲丙', '甲壬', '丁丙', '丁甲丙', '丙丁甲'],
  辛: ['己壬庚', '壬甲', '壬甲', '壬甲癸', '壬己癸', '壬庚甲', '壬甲戊', '壬甲', '壬甲', '壬丙', '丙戊壬甲', '丙壬戊己'],
  壬: ['庚丙戊', '戊辛庚', '甲庚', '壬辛庚癸', '癸庚辛', '辛甲癸', '戊丁', '甲庚', '甲丙', '戊丙庚', '戊丙', '丙丁甲'],
  癸: ['辛丙', '庚辛', '丙辛甲', '辛', '庚辛壬癸', '庚辛壬癸', '丁', '辛丙', '辛甲壬癸', '庚辛戊丁', '丙辛', '丙丁'],
}

export const TIAOHOU_SOURCE = '《穷通宝鉴》调候用神（按原文核对的通行表，B）'
