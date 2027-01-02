import { describe, expect, it } from 'vitest'
import { castMeihua, type MeihuaCast } from '../meihua'
import { meihuaReport, MEIHUA_RULE_IDS, PLACE_CATEGORIES, TRIGRAM_PLACES, type Posture, type QuestionType } from '../meihuaRules'
import { DEFAULT_MEIHUA_SCHOOLS } from '../meihuaSchools'
import { TRIGRAMS, type Trigram } from '../trigrams'

const S = DEFAULT_MEIHUA_SCHOOLS
const NAMES = Object.keys(TRIGRAMS) as Trigram[]

/** A cast with this upper, lower and moving line, in a month of the given branch's season */
function cast(upper: Trigram, lower: Trigram, moving: number, month: { year: number; month: number; day: number } = { year: 2025, month: 6, day: 1 }): MeihuaCast {
  return castMeihua({ method: 'numbers', at: { ...month, hour: 12, minute: 0 }, numbers: [TRIGRAMS[upper].number, TRIGRAMS[lower].number, moving] }, S)
}

function* allCasts() {
  for (const u of NAMES) for (const l of NAMES) for (let m = 1; m <= 6; m++) yield cast(u, l, m)
}

const ids = (r: ReturnType<typeof meihuaReport>) => r.findings.map((f) => f.ruleId)

describe('every finding is a known rule with a source (O-06)', () => {
  it('64 × 6 casts × three question types × postures', () => {
    const postures: (Posture | undefined)[] = [undefined, 'walk', 'stand', 'sit', 'lie']
    let n = 0
    for (const c of allCasts()) {
      for (const q of ['traveler', 'travel', 'general'] as QuestionType[]) {
        const r = meihuaReport(c, q, postures[n++ % postures.length])
        expect(new Set(ids(r)).size).toBe(r.findings.length)
        for (const f of r.findings) {
          expect(MEIHUA_RULE_IDS).toContain(f.ruleId)
          expect(f.says).toBeTruthy()
          expect(f.kind).toBeTruthy()
          expect(f.grade).toMatch(/^[ABC]$/)
          expect(f.source).toBeTruthy()
          for (const [k, v] of Object.entries(f.evidence.params)) expect(f.evidence.text).toContain(`{${k}}`), expect(String(v)).not.toBe('')
        }
        for (const x of r.conflicts) {
          expect(ids(r)).toContain(x.a)
          expect(ids(r)).toContain(x.b)
        }
        for (const h of r.candidates.hours) for (const id of h.ruleIds) expect(ids(r)).toContain(id)
        for (const d of r.candidates.directions) for (const id of d.ruleIds) expect(ids(r)).toContain(id)
        for (const p of r.candidates.places) expect(PLACE_CATEGORIES).toContain(p.category)
      }
    }
  })

  it('every rule number shows up in some report', () => {
    const seen = new Set<string>()
    let n = 0
    for (const c of allCasts()) for (const q of ['traveler', 'travel', 'general'] as QuestionType[]) for (const f of meihuaReport(c, q, (['walk', 'sit'] as Posture[])[n++ % 2]).findings) seen.add(f.ruleId)
    expect([...MEIHUA_RULE_IDS].filter((id) => !seen.has(id))).toEqual([])
  })
})

describe('体用 (MH-TY, 行人 MH-XR, 出行 MH-CX-03…07, 谒见 MH-YJ)', () => {
  // 體 兑 (金) with a 用 of each element: 用 lower, moving line in the lower trigram
  const cases: [Trigram, string, string, string, string][] = [
    ['震', 'MH-TY-01', 'MH-XR-01', 'MH-CX-03', 'MH-YJ-01'], // 金克木
    ['离', 'MH-TY-02', 'MH-XR-02', 'MH-CX-04', 'MH-YJ-02'], // 火克金
    ['坎', 'MH-TY-03', 'MH-XR-03', 'MH-CX-05', 'MH-YJ-03'], // 金生水
    ['坤', 'MH-TY-04', 'MH-XR-04', 'MH-CX-06', 'MH-YJ-04'], // 土生金
    ['乾', 'MH-TY-05', 'MH-XR-05', 'MH-CX-07', 'MH-YJ-05'], // 比和
  ]
  for (const [yong, ty, xr, cx, yj] of cases) {
    it(`體兑、用${yong} → ${ty}, ${xr}, ${cx}, ${yj}`, () => {
      const c = cast('兑', yong, 2)
      expect([c.ti, c.yong]).toEqual(['兑', yong])
      const traveler = ids(meihuaReport(c, 'traveler'))
      expect(traveler).toContain(ty)
      expect(traveler).toContain(xr)
      expect(traveler).toContain(yj)
      expect(ids(meihuaReport(c, 'travel'))).toContain(cx)
      const general = ids(meihuaReport(c, 'general'))
      expect(general).toContain(ty)
      expect(general.some((id) => id.startsWith('MH-XR') || id.startsWith('MH-YJ') || id.startsWith('MH-CX'))).toBe(false)
    })
  }

  it('觀梅占 reads as the book does: 兌金為體，離火克之 → 用克体; 變艮 生体', () => {
    const c = castMeihua({ method: 'time', at: { year: 2025, month: 1, day: 16, hour: 16, minute: 0 } }, S)
    const r = meihuaReport(c, 'general')
    expect(ids(r)).toContain('MH-TY-02')
    const ws = r.findings.find((f) => f.ruleId === 'MH-WS-01')!
    expect(ws.evidence.params.helps).toBe('变艮')
    expect(ws.evidence.params.hurts).toBe('用离')
  })
})

describe('旺衰 (MH-WS-01) and 体党 (MH-DS-01)', () => {
  const months = { 卯: { year: 2025, month: 3, day: 20 }, 酉: { year: 2025, month: 9, day: 20 } }
  it('体震 in 卯月 is 旺, in 酉月 衰; 衰 with a 克体 卦 is 凶上加凶', () => {
    // 體 震, 用 兑 (金克木), moving in the lower
    const spring = meihuaReport(cast('震', '兑', 1, months.卯), 'general').findings.find((f) => f.ruleId === 'MH-WS-01')!
    const autumn = meihuaReport(cast('震', '兑', 1, months.酉), 'general').findings.find((f) => f.ruleId === 'MH-WS-01')!
    expect(spring.evidence.params.vigor).toBe('旺')
    expect(autumn.evidence.params.vigor).toBe('衰')
    expect(autumn.says).toBe('体衰又逢克，凶上加凶')
  })

  it('体党 counts the 互 and 變 trigrams of the 體’s element', () => {
    for (const c of allCasts()) {
      const r = meihuaReport(c, 'general')
      const ds = r.findings.find((f) => f.ruleId === 'MH-DS-01')
      const bianT = c.tiPlace === 'upper' ? c.bian.lower : c.bian.upper
      const mates = [c.hu.upper, c.hu.lower, bianT]
      const ti = mates.filter((t) => TRIGRAMS[t].element === TRIGRAMS[c.ti].element).length
      const yong = mates.filter((t) => TRIGRAMS[t].element === TRIGRAMS[c.yong].element).length
      if (TRIGRAMS[c.ti].element === TRIGRAMS[c.yong].element || ti === yong) expect(ds).toBeUndefined()
      else expect(ds?.says).toBe(ti > yong ? '体党多，体势盛' : '用党多，体势衰')
    }
  })
})

describe('动静 (MH-CX-01, MH-CX-02)', () => {
  it('乾震多 → likely, 坤艮多 → unlikely, else mixed', () => {
    for (const c of allCasts()) {
      const r = meihuaReport(c, 'traveler')
      const bianT = c.tiPlace === 'upper' ? c.bian.lower : c.bian.upper
      const five = [c.ben.upper, c.ben.lower, c.hu.upper, c.hu.lower, bianT]
      const a = five.filter((t) => t === '乾' || t === '震').length
      const s = five.filter((t) => t === '坤' || t === '艮').length
      expect(r.candidates.move).toBe(a >= 2 && a > s ? 'likely' : s >= 2 && s > a ? 'unlikely' : 'mixed')
    }
    expect(meihuaReport(cast('乾', '乾', 1), 'general').candidates.move).toBeUndefined()
  })

  it('巽 means by boat, 离 by land', () => {
    const r = meihuaReport(cast('巽', '离', 6), 'travel')
    expect(r.findings.find((f) => f.ruleId === 'MH-CX-02')?.extra).toEqual(expect.arrayContaining(['巽宜舟行', '离宜陆行']))
  })
})

describe('何时、何方、何处', () => {
  it('hours come from the 用 and the 變 trigram (MH-YQ-01/02), with clock times', () => {
    const c = cast('兑', '离', 2) // 用离 午, 變: 离 with line 2 flipped → 乾 戌亥
    expect(c.bian.lower).toBe('乾')
    const r = meihuaReport(c, 'traveler')
    expect(r.candidates.hours).toEqual([
      { branch: '午', from: '11:00', to: '13:00', ruleIds: ['MH-YQ-01'] },
      { branch: '戌', from: '19:00', to: '21:00', ruleIds: ['MH-YQ-02'] },
      { branch: '亥', from: '21:00', to: '23:00', ruleIds: ['MH-YQ-02'] },
    ])
    expect(r.candidates.directions).toEqual([{ dir: '南', ruleIds: ['MH-FX-01'] }, { dir: '西北', ruleIds: ['MH-FX-02'] }])
    expect(r.candidates.places.map((p) => p.category)).toEqual(TRIGRAM_PLACES.乾)
  })

  it('posture gives MH-YQ-04 only when asked', () => {
    expect(ids(meihuaReport(cast('兑', '离', 2), 'traveler'))).not.toContain('MH-YQ-04')
    expect(meihuaReport(cast('兑', '离', 2), 'traveler', 'walk').findings.find((f) => f.ruleId === 'MH-YQ-04')?.quote).toBe('行則事應速')
  })

  it('directions and places only for 行人; 出行 still gets 何时', () => {
    const r = meihuaReport(cast('兑', '离', 2), 'travel')
    expect(r.candidates.directions).toEqual([])
    expect(r.candidates.places).toEqual([])
    expect(r.candidates.hours.length).toBeGreaterThan(0)
    const g = meihuaReport(cast('兑', '离', 2), 'general')
    expect(g.candidates.hours).toEqual([])
  })
})

describe('矛盾', () => {
  it('opposite directions of 用 and 變 are listed', () => {
    for (const c of allCasts()) {
      const r = meihuaReport(c, 'traveler')
      const bianT = c.tiPlace === 'upper' ? c.bian.lower : c.bian.upper
      const d1 = TRIGRAMS[c.yong].direction
      const d2 = TRIGRAMS[bianT].direction
      const opposite = { 北: '南', 南: '北', 东: '西', 西: '东', 东北: '西南', 西南: '东北', 东南: '西北', 西北: '东南' }[d1] === d2
      expect(r.conflicts.some((x) => x.a === 'MH-FX-01' && x.b === 'MH-FX-02')).toBe(opposite)
    }
  })

  it('不动 against 即归 is listed', () => {
    let found = 0
    for (const c of allCasts()) {
      const r = meihuaReport(c, 'traveler')
      const xr = ids(r).find((id) => id.startsWith('MH-XR-0') && id !== 'MH-XR-06')
      const expected = r.candidates.move === 'unlikely' && (xr === 'MH-XR-04' || xr === 'MH-XR-05')
      expect(r.conflicts.some((x) => x.a === 'MH-CX-01' && x.b === xr)).toBe(expected || (r.candidates.move === 'likely' && xr === 'MH-XR-02'))
      if (expected) found++
    }
    expect(found).toBeGreaterThan(0)
  })

  it('a good 体用 with a weak, beset 體 is listed', () => {
    let found = 0
    for (const month of [{ year: 2025, month: 3, day: 20 }, { year: 2025, month: 9, day: 20 }, { year: 2025, month: 6, day: 25 }, { year: 2025, month: 12, day: 20 }]) {
      for (const u of NAMES) for (const l of NAMES) for (let m = 1; m <= 6; m++) {
        const r = meihuaReport(cast(u, l, m, month), 'general')
        if (r.conflicts.some((x) => x.b === 'MH-WS-01')) found++
      }
    }
    expect(found).toBeGreaterThan(0)
  })
})

describe('确定性 (O-07)', () => {
  it('two reports from the same input are deep-equal', () => {
    const at = { year: 2025, month: 1, day: 16, hour: 16, minute: 0 }
    const a = meihuaReport(castMeihua({ method: 'time', at }, S), 'traveler', 'sit')
    const b = meihuaReport(castMeihua({ method: 'time', at }, S), 'traveler', 'sit')
    expect(a).toEqual(b)
    expect(a.notes).toContain('静室占卜：未计外应')
  })
})
