import { describe, expect, it } from 'vitest'
import { meihuaPrompt } from '../../../ai/meihuaPrompt'
import { castMeihua } from '../meihua'
import { meihuaReport } from '../meihuaRules'
import { DEFAULT_MEIHUA_SCHOOLS } from '../meihuaSchools'
import { meihuaReportText, unknownRuleIds } from '../meihuaText'

const report = meihuaReport(castMeihua({ method: 'time', at: { year: 2025, month: 1, day: 16, hour: 16, minute: 0 } }, DEFAULT_MEIHUA_SCHOOLS), 'traveler', 'sit')

describe('meihuaText (O-09)', () => {
  it('writes the reckoning, the hexagrams, every finding with its number, the candidates and settings', () => {
    const text = meihuaReportText('小林明天去哪', report)
    expect(text).toContain('问题：小林明天去哪')
    expect(text).toContain('上卦：年5+月12+日17=34，除8余2 → 兑')
    expect(text).toContain('本卦：泽火革')
    for (const f of report.findings) expect(text).toContain(`[${f.ruleId}]`)
    expect(text).toContain('何时：')
    expect(text).toContain('流派设置：')
    expect(text).not.toMatch(/\{\w+\}/)
  })

  it('the prompt asks to cite numbers, not to add rules, and to respect others', () => {
    const p = meihuaPrompt('', report)
    expect(p).toContain('问题：（未写）')
    expect(p).toContain('不要编造规则编号')
    expect(p).toContain('隐私')
  })

  it('finds numbers the answer made up or that this report does not have', () => {
    const given = report.findings[0].ruleId
    expect(unknownRuleIds(`据 ${given} 和 MH-ZZ-99，又见 MH-YJ-01`, report).sort()).toEqual(
      ['MH-ZZ-99', ...(report.findings.some((f) => f.ruleId === 'MH-YJ-01') ? [] : ['MH-YJ-01'])].sort(),
    )
    expect(unknownRuleIds('没有编号', report)).toEqual([])
  })
})
