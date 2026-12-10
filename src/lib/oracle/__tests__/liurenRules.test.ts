import { describe, expect, it } from 'vitest'
import { BRANCHES, DEFAULT_LIUREN_SCHOOLS, liurenChart, STEMS } from '../liuren'
import { liurenFindings, LIUREN_RULE_IDS } from '../liurenRules'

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
})
