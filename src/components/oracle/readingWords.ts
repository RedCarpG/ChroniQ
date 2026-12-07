// What both 问事 pages (the 2D one and the 3D table, until RFC-oracle-3d S5 takes the 2D one away)
// say about a cast: the reading rule in plain words, and the script the 經 shows in.
import { reading, type Cast } from '../../lib/oracle/yijing'
import { useSettings, useT } from '../../settingsContext'

/** The reading rule in plain words, through t() (Reading.says, as interface text) */
export function useRuleSays(): (cast: Cast) => string {
  const t = useT()
  return (cast) => {
    const r = reading(cast)
    switch (r.ruleId) {
      case 'ZX-0':
        return t('六爻都不变：读本卦卦辞（内卦为贞，外卦为悔）。')
      case 'ZX-1':
        return t('一爻变：读本卦这一变爻的爻辞。')
      case 'ZX-2':
        return t('二爻变：读本卦两个变爻的爻辞，以上面那一爻为主。')
      case 'ZX-3':
        return r.lead === 'ben'
          ? t('三爻变：读本卦和之卦的卦辞。变爻含初爻，属前十卦，以本卦（贞）为主。')
          : t('三爻变：读本卦和之卦的卦辞。变爻不含初爻，属后十卦，以之卦（悔）为主。')
      case 'ZX-4':
        return t('四爻变：读之卦里两个不变爻的爻辞，以下面那一爻为主。')
      case 'ZX-5':
        return t('五爻变：读之卦里那个不变爻的爻辞。')
      default:
        return cast.ben.number === 1
          ? t('六爻全变：乾卦读「用九」。')
          : cast.ben.number === 2
            ? t('六爻全变：坤卦读「用六」。')
            : t('六爻全变：读之卦的卦辞。')
    }
  }
}

/** The script the 經 shows in: 繁體 for the 繁體 interface, the 专有名词 setting in English */
export function useScript(): 'hans' | 'hant' {
  const { language, script } = useSettings()
  if (language === 'zh-Hant') return 'hant'
  if (language === 'en') return script === 'trad' ? 'hant' : 'hans'
  return 'hans'
}
