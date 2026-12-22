// 梅花易數 流派設置: where the source is silent or says two things, with each option's ground. The
// time ones are shared by 小六壬 (RFC-oracle-lab §13). Kept apart from the 八字 settings: the 晚子時
// question here is a different one. See docs/schools.md「梅花易数流派」.

export interface MeihuaSchoolSettings {
  /** 年數 changes at 正月初一 or at 立春 */
  yearBoundary: 'lunarNewYear' | 'lichun'
  /** From 23:00 the 日數 is the next day's, or still today's */
  lateZi: 'nextDay' | 'sameDay'
  /** A 閏月 counts as its own month, or as the next */
  leapMonth: 'same' | 'next'
  /** 報數: the 動爻 adds the 時數 (「物數占例」) or not (「今日動靜」「西林寺」) */
  numbersAddHour: 'add' | 'none'
  /** 乾、坤 take their 互 from the middle lines like any other, or from the 變卦 (「乾坤無互，互其變卦」) */
  qianKunHu: 'middle' | 'fromBian'
}

export const DEFAULT_MEIHUA_SCHOOLS: MeihuaSchoolSettings = {
  yearBoundary: 'lunarNewYear',
  lateZi: 'nextDay',
  leapMonth: 'same',
  numbersAddHour: 'add',
  qianKunHu: 'middle',
}

type Grade = 'A' | 'B' | 'C'

export const MEIHUA_SCHOOLS: {
  [K in keyof MeihuaSchoolSettings]: {
    title: string
    summary: string
    grade: Grade
    options: { value: MeihuaSchoolSettings[K]; label: string; source: string }[]
  }
} = {
  yearBoundary: {
    title: '年数换年',
    summary: '年数按地支计（子一……亥十二），原文只说「子年一數」，没说从哪天换年。',
    grade: 'B',
    options: [
      { value: 'lunarNewYear', label: '正月初一换年', source: '与「月如正月一數」按农历计月一致' },
      { value: 'lichun', label: '立春换年', source: '按干支纪年的通行换年点' },
    ],
  },
  lateZi: {
    title: '子时换日',
    summary: '23 点起已是子时，日数算今天还是明天，原文没说。',
    grade: 'C',
    options: [
      { value: 'nextDay', label: '23 点起按次日', source: '多数梅花排盘软件的做法，子时为一日之始' },
      { value: 'sameDay', label: '仍按当日', source: '农历日在午夜才换' },
    ],
  },
  leapMonth: {
    title: '闰月',
    summary: '闰月取几数，原文没说。',
    grade: 'C',
    options: [
      { value: 'same', label: '取本月数（闰四月取四）', source: '通行做法' },
      { value: 'next', label: '取下月数（闰四月取五）', source: '另一种说法' },
    ],
  },
  numbersAddHour: {
    title: '报数加时',
    summary: '报数起卦时动爻要不要加时数，原文前后不一。',
    grade: 'A',
    options: [
      { value: 'add', label: '加时数', source: '卷一「物數占例」「以卦數並時數總除六取動爻」，又「爻以六除」「取爻當以時加之」' },
      { value: 'none', label: '不加', source: '卷一「今日動靜如何」「西林寺牌額占」两例都没加' },
    ],
  },
  qianKunHu: {
    title: '乾坤之互',
    summary: '本卦是乾为天或坤为地时，中爻取互还是本卦，原文另有一说。',
    grade: 'A',
    options: [
      { value: 'middle', label: '照常取中爻', source: '卷一「互卦起例」：去初爻、上爻，中间四爻分作两卦' },
      { value: 'fromBian', label: '取变卦之互', source: '卷一「互卦起例」：「又云：乾坤無互，互其變卦」' },
    ],
  },
}

const KEY = 'chroniq-meihua-schools'

export function loadMeihuaSchools(storage: Pick<Storage, 'getItem'> = localStorage): MeihuaSchoolSettings {
  try {
    const saved = JSON.parse(storage.getItem(KEY) ?? '{}') as Partial<MeihuaSchoolSettings>
    const merged = { ...DEFAULT_MEIHUA_SCHOOLS }
    for (const key of Object.keys(MEIHUA_SCHOOLS) as (keyof MeihuaSchoolSettings)[]) {
      if (MEIHUA_SCHOOLS[key].options.some((o) => o.value === saved[key])) (merged as Record<string, unknown>)[key] = saved[key]
    }
    return merged
  } catch {
    return { ...DEFAULT_MEIHUA_SCHOOLS }
  }
}

export function saveMeihuaSchools(settings: MeihuaSchoolSettings, storage: Pick<Storage, 'setItem'> = localStorage): void {
  try {
    storage.setItem(KEY, JSON.stringify(settings))
  } catch {
    // Storage unavailable: settings last for this visit only.
  }
}
