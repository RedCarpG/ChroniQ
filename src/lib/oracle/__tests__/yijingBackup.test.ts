import { describe, expect, it } from 'vitest'
import { CASTS_KIND, CASTS_SCHEMA_VERSION, exportCasts, exportFileName, planCastImport, planChanges, readCastsFile } from '../yijingBackup'
import { LOG_LIMIT, loadLog, replaceLog, type SavedCast } from '../yijingLog'

function memory(): Storage {
  const m = new Map<string, string>()
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, v),
    removeItem: (k) => void m.delete(k),
    clear: () => m.clear(),
    key: (i) => [...m.keys()][i] ?? null,
    get length() {
      return m.size
    },
  }
}

const cast = (i: number, extra: Partial<SavedCast> = {}): SavedCast => ({
  id: `c${i}`,
  at: 1_700_000_000_000 + i * 60_000,
  question: `问 ${i}`,
  method: 'coins',
  values: [7, 8, 9, 6, 7, 8],
  note: '',
  ...extra,
})
const fileOf = (casts: unknown[]) => JSON.stringify(exportCasts(casts as SavedCast[], new Date('2026-12-07T08:00:00Z')))
const entries = (text: string) => {
  const r = readCastsFile(text)
  if ('error' in r) throw new Error(r.error)
  return r.casts
}

describe('export of the saved casts', () => {
  it('says what it is, with a schema version', () => {
    const data = exportCasts([cast(1)], new Date('2026-12-07T08:00:00Z'))
    expect(data).toMatchObject({ kind: CASTS_KIND, schemaVersion: CASTS_SCHEMA_VERSION, exportedAt: '2026-12-07T08:00:00.000Z', source: 'ChroniQ' })
    expect(exportFileName(new Date(2026, 11, 7, 23, 30))).toBe('chroniq-yijing-2026-12-07.json')
  })

  it('round trip: export, then import into an empty browser, gives the same records', () => {
    const log = [cast(1, { note: '成了' }), cast(2, { method: 'yarrow', values: [6, 6, 6, 9, 9, 9] }), cast(3, { method: 'entered', question: '' })]
    const plan = planCastImport([], entries(fileOf(log)))
    expect(plan).toMatchObject({ same: 0, invalid: 0, noted: 0, dropped: [] })
    expect(plan.add).toHaveLength(3)
    const s = memory()
    expect(replaceLog(plan.result, s)).toBe(true)
    expect(loadLog(s)).toEqual(log)
  })
})

describe('import of the saved casts', () => {
  it('skips casts already here, by id or by the same cast under another id', () => {
    const mine = [cast(1), cast(2)]
    const plan = planCastImport(mine, entries(fileOf([cast(1), { ...cast(2), id: 'other' }, cast(3), cast(3)])))
    expect(plan.add.map((c) => c.id)).toEqual(['c3'])
    expect(plan.same).toBe(3)
    expect(plan.result.map((c) => c.id)).toEqual(['c1', 'c2', 'c3'])
    // A second import of the same file changes nothing
    const again = planCastImport(plan.result, entries(fileOf([cast(1), cast(3)])))
    expect(planChanges(again)).toBe(false)
  })

  it('fills in a note only where there is none here', () => {
    const mine = [cast(1), cast(2, { note: '我的' })]
    const plan = planCastImport(mine, entries(fileOf([cast(1, { note: '文件的' }), cast(2, { note: '文件的' })])))
    expect(plan.noted).toBe(1)
    expect(plan.result.map((c) => c.note)).toEqual(['文件的', '我的'])
    expect(planChanges(plan)).toBe(true)
  })

  it('counts entries that are not casts and leaves them out', () => {
    const plan = planCastImport([], entries(fileOf([cast(1), { id: 'x', values: [1, 2] }, null, { ...cast(2), method: 'dice' }, cast(3, { values: [7, 7, 7] })])))
    expect(plan.add.map((c) => c.id)).toEqual(['c1'])
    expect(plan.invalid).toBe(4)
  })

  it('merges by time, oldest first', () => {
    const plan = planCastImport([cast(1), cast(5)], entries(fileOf([cast(3), cast(0)])))
    expect(plan.result.map((c) => c.id)).toEqual(['c0', 'c1', 'c3', 'c5'])
  })

  it(`keeps at most ${LOG_LIMIT}: the oldest are dropped, wherever they came from, and named`, () => {
    const mine = Array.from({ length: 150 }, (_, i) => cast(i + 100))
    const theirs = Array.from({ length: 60 }, (_, i) => cast(i))
    const plan = planCastImport(mine, entries(fileOf(theirs)))
    expect(plan.add).toHaveLength(60)
    expect(plan.result).toHaveLength(LOG_LIMIT)
    expect(plan.dropped.map((c) => c.id)).toEqual(Array.from({ length: 10 }, (_, i) => `c${i}`))
    expect(plan.result[0].id).toBe('c10')
    // Local casts go too when the file's are newer
    const newer = planCastImport(mine, entries(fileOf(Array.from({ length: 60 }, (_, i) => cast(i + 1000)))))
    expect(newer.dropped.map((c) => c.id)).toEqual(Array.from({ length: 10 }, (_, i) => `c${i + 100}`))
  })

  it('rejects a broken or foreign file, and one from a newer version', () => {
    expect(readCastsFile('{not json')).toEqual({ error: 'notJson' })
    expect(readCastsFile('[]')).toEqual({ error: 'foreign' })
    expect(readCastsFile('{"x":1}')).toEqual({ error: 'foreign' })
    // The 命理库 and the saved charts' backups are not this
    expect(readCastsFile(JSON.stringify({ schemaVersion: 1, source: 'ChroniQ', records: [] }))).toEqual({ error: 'foreign' })
    expect(readCastsFile(JSON.stringify({ kind: 'chroniq-charts', version: 1, charts: [] }))).toEqual({ error: 'foreign' })
    expect(readCastsFile(JSON.stringify({ kind: CASTS_KIND, casts: {} }))).toEqual({ error: 'foreign' })
    expect(readCastsFile(JSON.stringify({ kind: CASTS_KIND, schemaVersion: 2, casts: [] }))).toEqual({ error: 'newer' })
  })
})
