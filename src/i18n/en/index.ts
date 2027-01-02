// English for the interface, keyed by the Chinese source text. One file per
// part of the app, so they can be edited apart; a key may appear in more than
// one only with the same English (the i18n test checks).
import { AI } from './ai'
import { BAZI } from './bazi'
import { BAZI_INFO } from './baziInfo'
import { CALENDAR } from './calendar'
import { CHART_INFO } from './chartInfo'
import { COMMON } from './common'
import { HOUR } from './hour'
import { MOON } from './moon'
import { ORACLE } from './oracle'
import { PLACES } from './places'
import { QIZHENG } from './qizheng'
import { SCHOOLS } from './schools'
import { SKY } from './sky'
import { STAR } from './star'
import { ZIWEI } from './ziwei'

export const EN_PARTS = { COMMON, CALENDAR, BAZI, SCHOOLS, PLACES, ZIWEI, QIZHENG, STAR, SKY, MOON, AI, ORACLE, CHART_INFO, BAZI_INFO, HOUR }
export const EN: Record<string, string> = Object.assign({}, ...Object.values(EN_PARTS))
export { basisEnglish } from './basis'
export { patternEnglish } from './patterns'
