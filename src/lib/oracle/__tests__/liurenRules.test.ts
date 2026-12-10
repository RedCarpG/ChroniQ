import { describe, expect, it } from 'vitest'
import { BRANCHES, DEFAULT_LIUREN_SCHOOLS, JI_GONG, liurenChart, STEMS } from '../liuren'
import { BIFA_ORDER, liurenFindings, LIUREN_RULE_IDS } from '../liurenRules'
import { EN } from '../../../i18n/en'

const S = DEFAULT_LIUREN_SCHOOLS
const day = (gz: string) => [STEMS.indexOf(gz[0] as never), BRANCHES.indexOf(gz[1] as never)] as const
const ids = (gz: string, shift: number, hour = 0) => {
  const [s, b] = day(gz)
  return liurenFindings(liurenChart(s, b, (shift + hour) % 12, hour, S)).map((f) => f.ruleId)
}

describe('《畢法賦》', () => {
  it('上下皆合: the five 伏吟 days the 賦 names', () => {
    for (const gz of ['乙酉', '丙申', '戊申', '辛卯', '壬寅']) expect(ids(gz, 0), gz).toContain('LR-BF-16')
    expect(ids('甲子', 0)).not.toContain('LR-BF-16')
  })

  it('前後引從: 庚辰日 初傳寅加酉、末傳子加未', () => {
    const [s, b] = day('庚辰')
    const c = liurenChart(s, b, 5, 0, S)
    expect(c.transmissions[0].branch).toBe('寅')
    expect(c.transmissions[2].branch).toBe('子')
    expect(liurenFindings(c).map((f) => f.ruleId)).toContain('LR-BF-01')
  })

  it('every finding is a known rule with its line and source, over all 720 課 and twelve hours', () => {
    const seen = new Set<string>()
    for (let n = 0; n < 60; n++)
      for (let shift = 0; shift < 12; shift++)
        for (const hour of [0, 6]) {
          for (const f of liurenFindings(liurenChart(n % 10, n % 12, (shift + hour) % 12, hour, S))) {
            expect(LIUREN_RULE_IDS).toContain(f.ruleId)
            expect(f.quote).toBeTruthy()
            expect(f.source).toMatch(/六壬大全/)
            for (const k of Object.keys(f.evidence.params)) expect(f.evidence.text).toContain(`{${k}}`)
            seen.add(f.ruleId)
          }
        }
    // each rule fires somewhere
    expect([...LIUREN_RULE_IDS].filter((id) => !seen.has(id))).toEqual([])
  })

  it("the page lists them in the 賦's order", () => {
    for (let n = 0; n < 60; n++)
      for (let shift = 0; shift < 12; shift++) {
        const order = liurenFindings(liurenChart(n % 10, n % 12, shift, 0, S)).map((f) => BIFA_ORDER[f.ruleId])
        expect(order).toEqual([...order].sort((a, b) => a - b))
      }
  })

  it('no rule is too common to tell anything (over a fifth of 720 課 × 晝夜), none never fires', () => {
    const count: Record<string, number> = {}
    for (let n = 0; n < 60; n++)
      for (let shift = 0; shift < 12; shift++)
        for (const hour of [6, 0])
          for (const f of liurenFindings(liurenChart(n % 10, n % 12, (shift + hour) % 12, hour, S))) count[f.ruleId] = (count[f.ruleId] ?? 0) + 1
    for (const id of LIUREN_RULE_IDS) {
      expect(count[id] ?? 0, id).toBeGreaterThan(0)
      expect(count[id] / 1440, id).toBeLessThanOrEqual(0.2)
    }
  })

  it('every text has its English', () => {
    const missing = new Set<string>()
    for (let n = 0; n < 60; n++)
      for (let shift = 0; shift < 12; shift++)
        for (const hour of [6, 0])
          for (const f of liurenFindings(liurenChart(n % 10, n % 12, (shift + hour) % 12, hour, S)))
            for (const x of [f.says, f.evidence.text, ...(f.bang ? [f.bang] : [])]) if (!(x in EN)) missing.add(x)
    expect([...missing]).toEqual([])
  })
})

// The second batch (R3): each tested on the worked examples in the 賦's notes (《六壬大全》卷九、卷十).
// `on` is 'X加Y' (天盤 X over 地盤 Y; Y may be the day stem, meaning its 寄宮); 晝 at 午, 夜 at 子.
const chartOf = (gz: string, on: string, night = false) => {
  const [s, b] = day(gz)
  const x = BRANCHES.indexOf(on[0] as never)
  const y = STEMS.includes(on[2] as never) ? JI_GONG[STEMS.indexOf(on[2] as never)] : BRANCHES.indexOf(on[2] as never)
  const hour = night ? 0 : 6
  return liurenChart(s, b, (hour + x - y + 24) % 12, hour, S)
}
const fires = (id: string, gz: string, on: string, night = false) => liurenFindings(chartOf(gz, on, night)).some((f) => f.ruleId === id)
const chain = (gz: string, on: string) => chartOf(gz, on).transmissions.map((t) => t.branch).join('')

describe("《畢法賦》 second batch, on the notes' own examples", () => {
  it('第十一 衆鬼雖彰全不畏: 壬辰日戌加未, 三傳戌丑辰, 干上寅', () => {
    expect(chain('壬辰', '戌加未')).toBe('戌丑辰')
    expect(fires('LR-BF-36', '壬辰', '戌加未')).toBe(true)
  })

  it('第十五 脱上逢脱: 六庚干上子夜青龍, 六甲干上巳晝太常, 六乙午晝天空, 六丁丑晝太陰, 六己酉夜天后', () => {
    const cases: [string, string, boolean, string][] = [
      ['庚', '子', true, '青龙'],
      ['甲', '巳', false, '太常'],
      ['乙', '午', false, '天空'],
      ['丁', '丑', false, '太阴'],
      ['己', '酉', true, '天后'],
    ]
    for (const [stem, up, night, general] of cases)
      for (const b of BRANCHES) {
        const gz = stem + b
        if ((STEMS.indexOf(stem as never) - BRANCHES.indexOf(b)) % 2) continue
        const c = chartOf(gz, `${up}加${stem}`, night)
        expect(c.lessons[0].general, gz).toBe(general)
        expect(fires('LR-BF-37', gz, `${up}加${stem}`, night), gz).toBe(true)
      }
  })

  it('第十八 踏脚空亡: 丁巳日干上午、戊申日干上辰, 三傳卯寅丑', () => {
    expect(chain('丁巳', '午加丁')).toBe('卯寅丑')
    expect(fires('LR-BF-38', '丁巳', '午加丁')).toBe(true)
    expect(chain('戊申', '辰加戊')).toBe('卯寅丑')
    expect(fires('LR-BF-38', '戊申', '辰加戊')).toBe(true)
  })

  it('第二十三、二十四 彼求我事 / 我求彼事: 癸酉日支上巳起、干上酉止; 丁亥日干上酉起、支上丑止', () => {
    expect(chain('癸酉', '巳加酉')).toBe('巳丑酉')
    expect(fires('LR-BF-39', '癸酉', '巳加酉')).toBe(true)
    expect(chain('丁亥', '酉加丁')).toBe('酉亥丑')
    expect(fires('LR-BF-40', '丁亥', '酉加丁')).toBe(true)
  })

  it('第二十七 傳財化鬼: 辛亥、辛卯、辛未日干上午', () => {
    for (const gz of ['辛亥', '辛卯', '辛未']) expect(fires('LR-BF-41', gz, '午加辛'), gz).toBe(true)
  })

  it('第二十九 眷屬豐盈: 甲申日干上午 (辰申子); 乙酉日干上申、干上巳', () => {
    expect(chain('甲申', '午加甲')).toBe('辰申子')
    for (const [gz, on] of [['甲申', '午加甲'], ['乙酉', '申加乙'], ['乙酉', '巳加乙']]) expect(fires('LR-BF-42', gz, on), gz + on).toBe(true)
  })

  it('第三十一 三傳遞生: 辛丑日卯加丑, 卯巳未生到辛', () => {
    expect(chain('辛丑', '卯加丑')).toBe('卯巳未')
    expect(fires('LR-BF-44', '辛丑', '卯加丑')).toBe(true)
  })

  it('第三十二 三傳互克: 丙辰日寅加酉 (寅未子); 丙子日倒過來 (子未寅)', () => {
    expect(chain('丙辰', '寅加酉')).toBe('寅未子')
    expect(fires('LR-BF-45', '丙辰', '寅加酉')).toBe(true)
    expect(chain('丙子', '寅加未')).toBe('子未寅')
    expect(fires('LR-BF-45', '丙子', '寅加未')).toBe(true)
  })

  it('第三十三 有始無終難變易: 乙未亥加未、乙丑亥加丑; 倒過來 丙寅戌加寅、壬子壬寅辰加寅; 戊己日標「!」', () => {
    const says = (gz: string, on: string) => liurenFindings(chartOf(gz, on)).find((f) => f.ruleId === 'LR-BF-46')?.says
    expect(says('乙未', '亥加未')).toMatch(/有始无终/)
    expect(says('乙丑', '亥加丑')).toMatch(/有始无终/)
    for (const gz of ['丙寅', '壬子', '壬寅']) expect(says(gz, gz === '丙寅' ? '戌加寅' : '辰加寅'), gz).toMatch(/先难后易/)
    const earth = [...Array(60).keys()].flatMap((n) => [...Array(12).keys()].map((k) => liurenFindings(liurenChart(n % 10, n % 12, k, 0, S)).find((f) => f.ruleId === 'LR-BF-46')).filter(Boolean).map((f) => [n % 10, f!.bang] as const))
    expect(earth.length).toBeGreaterThan(0)
    for (const [stem, bang] of earth) expect(!!bang, STEMS[stem]).toBe(stem === 4 || stem === 5)
  })

  it('第四十二 三奇 (旬遁): 己卯干上午, 己巳卯加辰, 壬申丑加子, 戊辰卯加辰', () => {
    for (const [gz, on] of [['己卯', '午加己'], ['己巳', '卯加辰'], ['壬申', '丑加子'], ['戊辰', '卯加辰']]) expect(fires('LR-BF-48', gz, on), gz).toBe(true)
  })

  it('第四十五 晝夜貴加: 六丁亥加酉晝、酉加亥夜; 六癸巳加卯晝; 辛酉午加寅晝', () => {
    for (const b of ['卯', '巳', '未', '酉', '亥', '丑']) {
      expect(fires('LR-BF-49', '丁' + b, '亥加酉'), b).toBe(true)
      expect(fires('LR-BF-49', '丁' + b, '酉加亥', true), b).toBe(true)
    }
    expect(fires('LR-BF-49', '癸未', '巳加卯')).toBe(true)
    expect(fires('LR-BF-49', '辛酉', '午加寅')).toBe(true)
  })

  it('第四十九 兩貴受克: 六乙六己申加午, 六丙丁亥加未; 甲戊庚日無此例', () => {
    expect(fires('LR-BF-51', '乙卯', '申加午')).toBe(true)
    expect(fires('LR-BF-51', '己巳', '申加午')).toBe(true)
    expect(fires('LR-BF-51', '丙寅', '亥加未')).toBe(true)
    for (let n = 0; n < 60; n++)
      if ([0, 4, 6].includes(n % 10))
        for (let k = 0; k < 12; k++) for (const hour of [0, 6]) expect(liurenFindings(liurenChart(n % 10, n % 12, (k + hour) % 12, hour, S)).some((f) => f.ruleId === 'LR-BF-51')).toBe(false)
  })

  it('第五十 二貴皆空: 丁丑日酉加未 (酉空、亥落空)', () => {
    expect(fires('LR-BF-52', '丁丑', '酉加未')).toBe(true)
    expect(fires('LR-BF-52', '丁丑', '酉加未', true)).toBe(true)
  })

  it('第八十二 不行傳: 甲子日干上巳, 三傳申亥寅', () => {
    expect(chain('甲子', '巳加甲')).toBe('申亥寅')
    expect(fires('LR-BF-53', '甲子', '巳加甲')).toBe(true)
  })
})
