import { describe, expect, it } from 'vitest'
import { DEFAULT_LIUREN_SCHOOLS } from '../liuren'
import { LIUREN_CANDIDATE_RULE_IDS, liurenReport } from '../liurenReport'
import { LIUREN_RULE_IDS } from '../liurenRules'
import type { QuestionType } from '../meihuaRules'
import { EN } from '../../../i18n/en'

const at = (month: number, day: number, hour: number, year = 2025) => ({ method: 'time' as const, at: { year, month, day, hour, minute: 0 } })
const r = (input: ReturnType<typeof at>, q: QuestionType = 'traveler') => liurenReport(input, DEFAULT_LIUREN_SCHOOLS, q)
const ids = (x: ReturnType<typeof r>) => x.findings.map((f) => f.ruleId)

describe('六壬 动静、何时、何方 (R3)', () => {
  it('庚午日丑時丑將 伏吟自任, 三傳申寅巳: 驛馬申入傳, 可言動; 剛日行人立至', () => {
    const x = r(at(1, 1, 1))
    expect(x.chart.lessonName).toBe('自任')
    expect(x.chart.transmissions.map((s) => s.branch).join('')).toBe('申寅巳')
    expect(x.candidates.move).toBe('likely')
    expect(x.findings.find((f) => f.ruleId === 'LR-CX-01')?.quote).toBe('若有丁馬俱可言動')
    expect(x.findings.find((f) => f.ruleId === 'LR-XR-01')?.says).toMatch(/立至/)
    // 用神申 (金): 墓丑、絕寅; 末傳巳
    expect(x.candidates.hours.map((h) => h.branch)).toEqual(['丑', '寅', '巳'])
    expect(x.candidates.hours[0]).toMatchObject({ from: '01:00', to: '03:00', ruleIds: ['LR-YQ-01'] })
    // 末傳巳 东南; 驛馬申 sits on 申 (伏吟) 西南
    expect(x.candidates.directions).toEqual([
      { dir: '东南', ruleIds: ['LR-FX-01'] },
      { dir: '西南', ruleIds: ['LR-FX-02'] },
    ])
    expect(x.conflicts).toEqual([])
  })

  it('辛未日 伏吟自信, 不見丁馬: 主静; 柔日行人難期', () => {
    const x = r(at(1, 2, 1))
    expect(x.chart.lessonName).toBe('自信')
    expect(x.candidates.move).toBe('unlikely')
    expect(x.findings.find((f) => f.ruleId === 'LR-XR-01')?.says).toMatch(/难定/)
  })

  it('返吟主動', () => {
    const x = r(at(1, 1, 13))
    expect(x.chart.gate).toBe('返吟')
    expect(x.candidates.move).toBe('likely')
    expect(ids(x)).toContain('LR-CX-02')
  })

  it('三傳退逆 (午巳辰) 行人將歸, 順進 (丑寅卯) 未還', () => {
    expect(r(at(1, 1, 3)).findings.find((f) => f.ruleId === 'LR-XR-02')?.says).toMatch(/将归/)
    expect(r(at(1, 2, 23)).findings.find((f) => f.ruleId === 'LR-XR-02')?.says).toMatch(/未还/)
  })

  it('初傳旬空: 過了本旬 (庚午日 → 四天後甲戌)', () => {
    const f = r(at(1, 1, 11)).findings.find((x) => x.ruleId === 'LR-YQ-02')
    expect(f?.evidence.params).toMatchObject({ x: '戌', n: 4, gz: '甲戌' })
  })

  it('末傳和驛馬方位正相對, 並列為矛盾', () => {
    const x = r(at(1, 1, 21))
    expect(x.candidates.directions.map((d) => d.dir)).toEqual(['北', '南'])
    expect(x.conflicts).toEqual([{ a: 'LR-FX-01', b: 'LR-FX-02', note: '末传方位和驿马所临方位正相对' }])
  })

  it('出行 leaves out the 行人 lines; 通用 gives no candidates', () => {
    expect(ids(r(at(1, 1, 1), 'travel'))).not.toContain('LR-XR-01')
    const g = r(at(1, 1, 1), 'general')
    expect(g.candidates).toEqual({ hours: [], directions: [], places: [] })
    expect(ids(g).every((id) => id.startsWith('LR-BF-'))).toBe(true)
  })

  it('every rule id is a known one, and the borrowed ones say so (a year of hours)', () => {
    const known = new Set<string>([...LIUREN_RULE_IDS, ...LIUREN_CANDIDATE_RULE_IDS])
    const seen = new Set<string>()
    for (let d = 0; d < 365; d += 3)
      for (let h = 1; h < 24; h += 2) {
        const day = new Date(2025, 0, 1 + d)
        const x = r(at(day.getMonth() + 1, day.getDate(), h))
        for (const f of x.findings) {
          expect(known.has(f.ruleId), f.ruleId).toBe(true)
          seen.add(f.ruleId)
          if (f.kind === '借用') expect(f.source).toMatch(/^借用/)
          else expect(f.quote, f.ruleId).toBeTruthy()
        }
        for (const c of [...x.candidates.hours, ...x.candidates.directions]) for (const id of c.ruleIds) expect(known.has(id)).toBe(true)
      }
    for (const id of LIUREN_CANDIDATE_RULE_IDS) expect(seen.has(id), id).toBe(true)
  })

  it('every text the page shows has its English', () => {
    const missing = new Set<string>()
    for (let d = 0; d < 365; d += 2)
      for (let h = 1; h < 24; h += 2) {
        const day = new Date(2025, 0, 1 + d)
        const x = r(at(day.getMonth() + 1, day.getDate(), h))
        const texts = [...x.findings.flatMap((f) => [f.says, f.evidence.text, ...(f.kind === '借用' ? [f.source] : [])]), ...x.conflicts.map((c) => c.note), ...x.notes]
        for (const s of texts) if (!(s in EN)) missing.add(s)
      }
    expect([...missing]).toEqual([])
  })
})
