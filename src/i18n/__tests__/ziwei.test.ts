import { describe, expect, it } from 'vitest'
import { SIGNS } from '../../lib/astrology'
import { PALACE_BANDS } from '../../lib/ziweiSteps'
import { BRIGHTNESS_INFO, MUTAGEN_INFO, SANFANG_INFO, STAR_INFO } from '../../lib/ziweiInfo'
import { EN } from '../en'

describe('紫微斗数 English', () => {
  // ZiweiView shows iztro's chart.sign (白羊座 …) through t(), so the i18n test
  // can't see these keys as literals.
  it('covers every sun sign iztro names', () => {
    const signs = SIGNS.map((s) => `${s}座`)
    expect(signs.filter((s) => EN[s] === undefined)).toEqual([])
  })

  it('says what every star, 四化 and 亮度 stands for, and how strong the 命宫 is', () => {
    const texts = [
      ...Object.values(STAR_INFO).flatMap((s) => [s.group, s.nature]),
      ...Object.values(MUTAGEN_INFO),
      ...Object.values(BRIGHTNESS_INFO),
      SANFANG_INFO,
      ...[...PALACE_BANDS.map(([, band]) => band), '弱'].map((band) => `命宫${band}`),
    ]
    expect(texts.filter((t) => EN[t] === undefined)).toEqual([])
  })
})
