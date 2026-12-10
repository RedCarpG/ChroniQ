import { describe, expect, it } from 'vitest'
import { castMeihua } from '../meihua'
import { meihuaReport } from '../meihuaRules'
import { DEFAULT_MEIHUA_SCHOOLS } from '../meihuaSchools'
import {
  addEntry,
  branchOfTime,
  canonical,
  exportOracleLog,
  hitsOf,
  intact,
  loadOracleLog,
  lockOf,
  lockOfLiuren,
  ORACLE_LOG_KEY,
  planOracleImport,
  removeEntry,
  replaceOracleLog,
  setOutcome,
  statsOf,
  type Outcome,
} from '../oracleLog'
import { LOG_KEY } from '../yijingLog'
import { DEFAULT_LIUREN_SCHOOLS } from '../liuren'
import { liurenReport } from '../liurenReport'

function memory(): Storage {
  const m = new Map<string, string>()
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, String(v)),
    removeItem: (k) => void m.delete(k),
    clear: () => m.clear(),
    key: (i) => [...m.keys()][i] ?? null,
    get length() {
      return m.size
    },
  }
}

// 觀梅: 用离 (午), 變艮 (丑寅), 方位 南 / 东北
const report = meihuaReport(castMeihua({ method: 'time', at: { year: 2025, month: 1, day: 16, hour: 16, minute: 0 } }, DEFAULT_MEIHUA_SCHOOLS), 'traveler')
const outcome = (o: Partial<Outcome>): Outcome => ({ moved: null, time: null, direction: null, place: null, guessRight: null, note: '', at: 1, ...o })

describe('占验记录 (O-08)', () => {
  it('locks the input and candidates under a new key, apart from the 周易 records', async () => {
    const s = memory()
    s.setItem(LOG_KEY, '[]')
    const { log, entry } = await addEntry(lockOf(report, ' 小林明天去哪 ', '下午去公司', 1000), s)
    expect(log.entries).toHaveLength(1)
    expect(entry.locked).toMatchObject({ system: 'meihua', question: '小林明天去哪', guess: '下午去公司', questionType: 'traveler', rulesVersion: 'meihua-rules@1' })
    expect(entry.digest).toMatch(/^[0-9a-f]{64}$/)
    expect(s.getItem(LOG_KEY)).toBe('[]')
    expect(JSON.parse(s.getItem(ORACLE_LOG_KEY)!).entries).toHaveLength(1)
    expect(await intact(entry)).toBe(true)
  })

  it('a changed prediction no longer matches its digest; an outcome does not touch it', async () => {
    const s = memory()
    const { entry } = await addEntry(lockOf(report, 'q', 'g', 1000), s)
    const filled = setOutcome(entry.id, outcome({ time: '11:30' }), s).entries[0]
    expect(await intact(filled)).toBe(true)
    const tampered = { ...filled, locked: { ...filled.locked, candidates: { ...filled.locked.candidates, directions: [{ dir: '北', ruleIds: ['MH-FX-01'] }] } } }
    expect(await intact(tampered)).toBe(false)
  })

  it('canonical JSON does not depend on key order', () => {
    expect(canonical({ b: 1, a: [{ d: 2, c: 3 }] })).toBe(canonical({ a: [{ c: 3, d: 2 }], b: 1 }))
  })

  it('a damaged entry is dropped, the rest kept', async () => {
    const s = memory()
    await addEntry(lockOf(report, 'q', 'g', 1000), s)
    const raw = JSON.parse(s.getItem(ORACLE_LOG_KEY)!)
    raw.entries.push({ id: 'x', locked: { system: 'meihua' } }, null, 3)
    s.setItem(ORACLE_LOG_KEY, JSON.stringify(raw))
    expect(loadOracleLog(s).entries).toHaveLength(1)
    s.setItem(ORACLE_LOG_KEY, '{not json')
    expect(loadOracleLog(s)).toEqual({ entries: [], deleted: 0 })
  })

  it('deleting counts the deleted', async () => {
    const s = memory()
    const { entry } = await addEntry(lockOf(report, 'q', 'g', 1000), s)
    expect(removeEntry(entry.id, s)).toEqual({ entries: [], deleted: 1 })
    expect(removeEntry('nope', s).deleted).toBe(1)
  })
})

describe('命中和统计', () => {
  it('time by branch, direction, place, 动静; 不确定 and unfilled are left out', async () => {
    const s = memory()
    const { entry } = await addEntry(lockOf(report, 'q', 'g', 1000), s)
    expect(branchOfTime('23:10')).toBe('子')
    expect(branchOfTime('11:59')).toBe('午')
    expect(hitsOf(entry)).toEqual({})
    const hit = { ...entry, outcome: outcome({ time: '12:10', direction: '东北', place: '道路 / 车站' }) }
    expect(hitsOf(hit)).toMatchObject({ hour: true, direction: true, place: true })
    const miss = { ...entry, outcome: outcome({ time: '09:00', direction: '不确定', place: '医院' }) }
    expect(hitsOf(miss)).toEqual({ hour: false, place: false })
  })

  it('counts against chance and the guesses; rates only from 30 filled in', async () => {
    const s = memory()
    for (let i = 0; i < 3; i++) {
      const { entry } = await addEntry(lockOf(report, `q${i}`, 'g', 1000 + i), s)
      setOutcome(entry.id, outcome({ time: i === 0 ? '12:00' : '09:00', guessRight: i === 1 }), s)
    }
    const st = statsOf(loadOracleLog(s))
    expect(st.filledIn).toBe(3)
    expect(st.hour.filled).toBe(3)
    expect(st.hour.hits).toBe(1)
    expect(st.hour.chance).toBeCloseTo((3 * report.candidates.hours.length) / 12)
    expect(st.guess).toEqual({ judged: 3, right: 1 })
    expect(st.enough).toBe(false)
  })
})

describe('导出导入', () => {
  it('adds the new, skips the same id or digest, fills an empty outcome, refuses others', async () => {
    const a = memory()
    const { entry } = await addEntry(lockOf(report, 'q', 'g', 1000), a)
    const filled = setOutcome(entry.id, outcome({ time: '12:00' }), a)
    const b = memory()
    await addEntry(lockOf(report, 'other', 'g', 500), b)
    b.setItem(ORACLE_LOG_KEY, JSON.stringify({ entries: [...loadOracleLog(b).entries, entry], deleted: 2 }))
    const file = JSON.stringify(exportOracleLog({ entries: [...filled.entries, { bad: 1 } as never], deleted: 0 }))
    const plan = planOracleImport(file, loadOracleLog(b))
    if ('error' in plan) throw new Error(plan.error)
    expect([plan.add.length, plan.same, plan.invalid, plan.filled]).toEqual([0, 1, 1, 1])
    expect(plan.result.entries.map((e) => e.locked.question)).toEqual(['other', 'q'])
    expect(plan.result.deleted).toBe(2)
    expect(planOracleImport('nope', loadOracleLog(b))).toEqual({ error: 'notJson' })
    expect(planOracleImport('{"kind":"chroniq-yijing","casts":[]}', loadOracleLog(b))).toEqual({ error: 'foreign' })
    expect(planOracleImport('{"kind":"chroniq-oracle-log","schemaVersion":9,"entries":[]}', loadOracleLog(b))).toEqual({ error: 'newer' })
  })
})

describe('六壬 in 占验记录', () => {
  it('locks a 六壬 課 with its candidates, and counts it apart', async () => {
    const s = memory()
    const lr = liurenReport({ method: 'time', at: { year: 2025, month: 1, day: 1, hour: 1, minute: 0 } }, DEFAULT_LIUREN_SCHOOLS, 'traveler')
    const { entry } = await addEntry(lockOfLiuren(lr, 'q', 'g', 1000), s)
    expect(entry.locked).toMatchObject({ system: 'liuren', engine: 'liuren@1', rulesVersion: 'liuren-rules@1', input: { method: 'time' } })
    expect(loadOracleLog(s).entries).toHaveLength(1)
    setOutcome(entry.id, outcome({ time: '02:00', direction: '西南' }), s)
    const m = await addEntry(lockOf(report, 'q', 'g', 2000), s)
    setOutcome(m.entry.id, outcome({ time: '02:00' }), s)
    const log = loadOracleLog(s)
    expect(hitsOf(log.entries[0])).toEqual({ hour: true, direction: true })
    expect(statsOf(log, 'liuren')).toMatchObject({ filledIn: 1, hour: { filled: 1, hits: 1 } })
    expect(statsOf(log, 'meihua').filledIn).toBe(1)
    expect(statsOf(log).filledIn).toBe(2)
  })
})

describe('another version in another tab (预览 and 正式 share storage)', () => {
  it('keeps a 占法 it does not know (system qimen) and unknown fields when adding, filling in, deleting, importing', async () => {
    const s = memory()
    const qimen = { id: 'q', digest: 'x', locked: { system: 'qimen', at: 1 } }
    s.setItem(ORACLE_LOG_KEY, JSON.stringify({ entries: [qimen], deleted: 0, future: { a: 1 } }))
    const { entry } = await addEntry(lockOf(report, 'q', 'g', 1000), s)
    expect(loadOracleLog(s).entries).toHaveLength(1)
    let raw = JSON.parse(s.getItem(ORACLE_LOG_KEY)!)
    expect(raw.entries).toEqual([qimen, expect.objectContaining({ id: entry.id })])
    expect(raw.future).toEqual({ a: 1 })
    setOutcome(entry.id, outcome({ time: '12:00' }), s)
    removeEntry(entry.id, s)
    replaceOracleLog({ entries: [], deleted: 3 }, s)
    raw = JSON.parse(s.getItem(ORACLE_LOG_KEY)!)
    expect(raw).toEqual({ entries: [qimen], deleted: 3, future: { a: 1 } })
  })
})
