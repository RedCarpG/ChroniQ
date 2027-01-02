import { SolarTime } from 'tyme4ts'
import { describe, expect, it } from 'vitest'
import { DEFAULT_MEIHUA_SCHOOLS } from '../meihuaSchools'
import { castXiaoliuren, PALACE_INFO, PALACES } from '../xiaoliuren'
import { xiaoliurenReport, XIAOLIUREN_RULE_IDS } from '../xiaoliurenRules'

const S = DEFAULT_MEIHUA_SCHOOLS
const at = (year: number, month: number, day: number, hour: number) => ({ year, month, day, hour, minute: 0 })

describe('小六壬起法', () => {
  it('正月初一子時 is 大安; each step moves one palace on', () => {
    expect(castXiaoliuren({ method: 'numbers', at: at(2025, 6, 1, 12), numbers: [1, 1, 1] }, S).palace).toBe('大安')
    expect(castXiaoliuren({ method: 'numbers', at: at(2025, 6, 1, 12), numbers: [1, 1, 2] }, S).palace).toBe('留连')
    expect(castXiaoliuren({ method: 'numbers', at: at(2025, 6, 1, 12), numbers: [1, 2, 1] }, S).palace).toBe('留连')
    expect(castXiaoliuren({ method: 'numbers', at: at(2025, 6, 1, 12), numbers: [2, 1, 1] }, S).palace).toBe('留连')
    expect(castXiaoliuren({ method: 'numbers', at: at(2025, 6, 1, 12), numbers: [3, 5, 7] }, S).landings).toEqual([2, 0, 0])
  })

  it('12 months × 30 days × 12 hours against an independent count', () => {
    for (let m = 1; m <= 12; m++)
      for (let d = 1; d <= 30; d++)
        for (let h = 1; h <= 12; h++) {
          let i = 0
          for (const n of [m, d, h]) for (let k = 1; k < n; k++) i = (i + 1) % 6
          expect(castXiaoliuren({ method: 'numbers', at: at(2025, 6, 1, 12), numbers: [m, d, h] }, S).palace).toBe(PALACES[i])
        }
  })

  it('by the time, the same palace as tyme4ts’s LunarHour.getMinorRen() (hours before 23:00)', () => {
    for (let k = 0; k < 400; k++) {
      const date = new Date(Date.UTC(2020, 0, 1) + k * 2.3 * 86400000)
      const hour = (k * 5) % 23
      const c = at(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate(), hour)
      const ours = castXiaoliuren({ method: 'time', at: c }, S).palace
      const theirs = SolarTime.fromYmdHms(c.year, c.month, c.day, hour, 0, 0).getLunarHour().getMinorRen().getName()
      expect(ours).toBe(theirs)
    }
  })

  it('element and luck agree with tyme4ts', async () => {
    const { MinorRen } = await import('tyme4ts')
    for (const p of PALACES) {
      const t = MinorRen.fromName(p)
      expect(PALACE_INFO[p].element).toBe(t.getElement().getName())
      expect(PALACE_INFO[p].luck).toBe(t.getLuck().getName())
    }
  })

  it('refuses anything but three whole numbers', () => {
    for (const numbers of [[1, 2], [1, 2, 0], [1, 2, 3, 4], [1.5, 2, 3]]) expect(() => castXiaoliuren({ method: 'numbers', at: at(2025, 6, 1, 12), numbers }, S)).toThrow()
  })
})

describe('小六壬断语', () => {
  it('every finding is known and sourced; a direction only when asked about someone or a journey', () => {
    for (let h = 1; h <= 6; h++)
      for (const q of ['traveler', 'travel', 'general'] as const) {
        const r = xiaoliurenReport(castXiaoliuren({ method: 'numbers', at: at(2025, 6, 1, 12), numbers: [1, 1, h] }, S), q)
        for (const f of r.findings) {
          expect(XIAOLIUREN_RULE_IDS).toContain(f.ruleId)
          expect(f.source).toBeTruthy()
          for (const k of Object.keys(f.evidence.params)) expect(f.evidence.text).toContain(`{${k}}`)
        }
        expect(r.findings.some((f) => f.ruleId === 'XL-XR-01')).toBe(q === 'traveler')
        if (q === 'general' || r.cast.palace === '空亡') expect(r.candidates.directions).toEqual([])
        else expect(r.candidates.directions).toEqual([{ dir: PALACE_INFO[r.cast.palace].direction, ruleIds: ['XL-FX-01'] }])
      }
  })

  it('is deterministic', () => {
    const a = xiaoliurenReport(castXiaoliuren({ method: 'time', at: at(2025, 1, 16, 16) }, S), 'traveler')
    expect(xiaoliurenReport(castXiaoliuren({ method: 'time', at: at(2025, 1, 16, 16) }, S), 'traveler')).toEqual(a)
  })
})
