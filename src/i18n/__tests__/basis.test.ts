import { describe, expect, it } from 'vitest'
import { ACTIVITY_INFO } from '../../lib/almanacInfo'
import { ASPECTS } from '../../lib/aspects'
import { buildBazi } from '../../lib/bazi'
import { baziSteps, baziStepsText, type StepWhen } from '../../lib/baziSteps'
import { CONCEPTS, SOUND_INFO, TERRAIN_INFO } from '../../lib/glossary'
import { MATTERS, pickDays, type Matter } from '../../lib/pickDays'
import { DEFAULT_SCHOOLS } from '../../lib/schools'
import { SHENSHA_INFO } from '../../lib/shenshaInfo'
import { buildHoroscope, buildZiwei } from '../../lib/ziwei'
import { findPatterns } from '../../lib/ziweiPatterns'
import { DEFAULT_ZIWEI_SCHOOLS } from '../../lib/ziweiSchools'
import { ziweiSteps, ziweiStepsText, type ZiweiStepWhen } from '../../lib/ziweiSteps'
import { EN } from '../en'
import { basisEnglish } from '../en/basis'
import { patternEnglish } from '../en/patterns'

// What may stay Chinese in the English basis: names. Everything else has to be English.
const NAMES = new RegExp(
  [
    '《[^》]+》',
    '三方四正|三合|三方',
    '化[禄权科忌]|四化|三方四正|忌叠|[禄忌](?=[ ),])',
    '[\\u4e00-\\u9fff]{2}宫|命宫|身宫',
    '[正偏][财印官]格|七杀格|食神格|伤官格|建禄格|羊刃格|月劫格|格局|从弱|专旺|扶抑|调候|通关',
    '比肩|劫财|食神|伤官|偏财|正财|七杀|正官|偏印|正印|比劫|食伤|官杀|用神|十神|印|财|官',
    '值神|黄道|黑道|青龙|明堂|金匮|天德|玉堂|司命|天刑|朱雀|白虎|天牢|玄武|勾陈',
    '大运|大限|流年|流月|流日|本命年|冲太岁|岁运并临|童限|干支',
    '本气|中气|余气|空亡|六合|半合|三合|三会|自刑|[无恃][恩势礼]之刑',
    '天乙贵人|驿马|将星|禄神|桃花|红鸾|天喜|文昌贵人|华盖|羊刃',
    '[甲乙丙丁戊己庚辛壬癸子丑寅卯辰巳午未申酉戌亥]+',
  ].join('|'),
  'g',
)
const leftover = (text: string, more: string[] = []) => {
  let s = text
  for (const name of more) s = s.replaceAll(name, '')
  return s.replace(NAMES, '').match(/[\u4e00-\u9fff，。；：、（）「」]+/g) ?? []
}

const births = Array.from({ length: 48 }, (_, i) => ({
  year: 1950 + ((i * 7) % 60),
  month: 1 + (i % 12),
  day: 1 + ((i * 5) % 28),
  hour: (i * 5) % 24,
  minute: 20,
  gender: (i % 2) as 0 | 1,
}))
const NOW = new Date(2027, 5, 6)

describe('the program’s basis in English', () => {
  it('leaves only names in Chinese for 八字', () => {
    const whens: StepWhen[] = [{ kind: 'natal' }, { kind: 'year', year: 2027 }, { kind: 'year', year: 2031 }, { kind: 'month', year: 2027, month: 8 }, { kind: 'day', year: 2027, month: 1, day: 2 }]
    const bad = new Set<string>()
    births.forEach((b, i) => {
      const chart = buildBazi(i % 4 ? b : { ...b, hourUnknown: true })
      whens.forEach((when, j) => {
        const schools = { ...DEFAULT_SCHOOLS, yongshen: (i % 3 === 0 ? 'tiaohou' : DEFAULT_SCHOOLS.yongshen) as typeof DEFAULT_SCHOOLS.yongshen }
        const s = baziSteps(chart, when, ASPECTS[(i + j) % ASPECTS.length], schools, NOW)
        for (const text of [baziStepsText(s), ...(s.months ?? []).map((m) => m.because)]) for (const x of leftover(basisEnglish(text))) bad.add(x)
      })
    })
    expect([...bad]).toEqual([])
  })

  it('leaves only names in Chinese for 紫微', () => {
    const whens: ZiweiStepWhen[] = [{ kind: 'natal' }, { kind: 'year', year: 2027 }, { kind: 'month', year: 2027, month: 8 }, { kind: 'day', year: 2027, month: 3, day: 9 }]
    const bad = new Set<string>()
    births.slice(0, 24).forEach((b, i) => {
      const chart = buildZiwei(b, DEFAULT_ZIWEI_SCHOOLS)
      const patterns = findPatterns(chart)
      const layers = buildHoroscope(b, DEFAULT_ZIWEI_SCHOOLS, { year: 2027, month: 3, day: 9, hour: 7 })
      const names = [...patterns.map((p) => p.name), ...Object.values(chart.palaces).flatMap((p) => [...p.major, ...p.minor].flatMap((x) => [`${x.name}${x.brightness ?? ''}`, x.name]))]
      whens.forEach((when, j) => {
        const text = ziweiStepsText(ziweiSteps(chart, patterns, layers, when, ASPECTS[(i + j) % ASPECTS.length]))
        for (const x of leftover(basisEnglish(text), names)) bad.add(x)
      })
    })
    expect([...bad]).toEqual([])
  })

  it('leaves only names in Chinese for the days of a 择日', () => {
    const range = { from: { year: 2027, month: 3, day: 1 }, to: { year: 2027, month: 3, day: 30 } }
    const bad = new Set<string>()
    const all = [undefined, ...(Object.keys(MATTERS) as Matter[])]
    all.forEach((matter, i) => {
      for (const chart of [undefined, buildBazi(births[i])])
        for (const d of pickDays({ ...range, matter }, { chart, today: range.from }).days)
          for (const text of [...d.reasons, d.excluded ?? '']) for (const x of leftover(basisEnglish(text), Object.keys(ACTIVITY_INFO))) bad.add(x)
    })
    expect([...bad]).toEqual([])
  })

  it('leaves only names in Chinese for the 紫微 格局', () => {
    const bad = new Set<string>()
    const met = new Set<string>()
    for (let i = 0; i < 160; i++) {
      const b = { year: 1940 + (i % 70), month: 1 + ((i * 7) % 12), day: 1 + ((i * 11) % 28), hour: (i * 5) % 24, minute: 20, gender: (i % 2) as 0 | 1 }
      const chart = buildZiwei(b, DEFAULT_ZIWEI_SCHOOLS)
      const names = [...new Set(Object.values(chart.palaces).flatMap((p) => [p.name, ...[...p.major, ...p.minor, ...p.adjective].map((x) => x.name)]))]
      for (const p of findPatterns(chart)) {
        met.add(p.name)
        for (const text of [p.rule, p.verse ?? '', p.meaning, p.plus.join('；'), p.minus.join('；')])
          for (const x of leftover(patternEnglish(text), names)) if (!/^[马庙旺陷煞刑科权禄忌]$/.test(x)) bad.add(`${x}: ${text}`)
      }
    }
    expect([...bad]).toEqual([])
    expect(met.size).toBeGreaterThan(20)
  })

  it('keeps every number and 干支', () => {
    const text = baziStepsText(baziSteps(buildBazi(births[3]), { kind: 'day', year: 2027, month: 1, day: 2 }, '事业', undefined, NOW))
    const en = basisEnglish(text)
    const decimals = (s: string) => [...s.matchAll(/\d+\.\d+/g)].map((m) => m[0])
    const gz = (s: string) => [...s.matchAll(/[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]/g)].map((m) => m[0]).sort()
    expect(decimals(en)).toEqual(decimals(text))
    expect(gz(en)).toEqual(gz(text))
  })
})

describe('八字 bubbles in English', () => {
  it('has every concept, 纳音, 十二长生 and 神煞 note', () => {
    const texts = [
      ...Object.values(CONCEPTS).flatMap((c) => [c.what, ...(c.read ? [c.read] : [])]),
      ...Object.values(SOUND_INFO),
      ...Object.values(TERRAIN_INFO),
      ...Object.values(SHENSHA_INFO).flatMap((s) => [s.rule, s.meaning]),
    ]
    expect(texts.filter((x) => EN[x] === undefined)).toEqual([])
  })
})
