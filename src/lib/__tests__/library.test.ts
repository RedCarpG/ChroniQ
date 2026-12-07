// The 命理库: keys stay the same for the same input, records reuse only under the same 方向, notes
// survive a re-run and an import, exports leave the birth information out unless asked
import { describe, expect, it } from 'vitest'
import { buildBazi } from '../bazi'
import { baziSteps } from '../baziSteps'
import {
  applyImport,
  chartFingerprint,
  citeRecords,
  citationSource,
  exportLibrary,
  layerRecord,
  conclusionRecord,
  MemoryStore,
  migrate,
  planImport,
  putReplacing,
  queryLibrary,
  reusable,
  shortHash,
  stableJson,
  invalidRecord,
  layerKey,
} from '../library'
import { DEFAULT_SCHOOLS } from '../schools'

// 样例 A（虚构）
const INPUT = { year: 1992, month: 3, day: 8, hour: 14, minute: 20, gender: 0 as const }
const A = buildBazi(INPUT)
const NOW = new Date(2026, 11, 6)
const CHART = chartFingerprint(INPUT)
const ctx = { chart: CHART, schools: DEFAULT_SCHOOLS, lang: 'zh' as const, model: 'test-model', now: NOW }
const TEXT = '方向：阻力。这一年压力多。\n小结：流年阻力，先稳住。'

describe('keys', () => {
  it('a fingerprint ignores key order and the chart name', () => {
    expect(stableJson({ b: 1, a: [2, { d: 3, c: 4 }] })).toBe('{"a":[2,{"c":4,"d":3}],"b":1}')
    expect(chartFingerprint({ ...INPUT, name: '甲' })).toBe(CHART)
    expect(chartFingerprint({ minute: 20, hour: 14, day: 8, month: 3, year: 1992, gender: 0 })).toBe(CHART)
    expect(chartFingerprint({ ...INPUT, minute: 21 })).not.toBe(CHART)
    expect(shortHash('x')).toMatch(/^[0-9a-f]{12}$/)
    // The fingerprint never holds the birth date itself
    expect(CHART).not.toMatch(/1992/)
  })

  it('a layer key holds the layers above it, so 2027 and its months share the top of the path', () => {
    const y = baziSteps(A, { kind: 'year', year: 2027 }, '事业', undefined, NOW)
    const m = baziSteps(A, { kind: 'month', year: 2027, month: 3 }, '事业', undefined, NOW)
    expect(layerKey(y, 2, ctx)).toMatch(/\|natal\/d4\/2027$/)
    expect(layerKey(m, 2, ctx)).toBe(layerKey(y, 2, ctx))
    expect(layerKey(m, 3, ctx).startsWith(layerKey(y, 2, ctx))).toBe(true)
    // another 方面 or language is another record
    const other = baziSteps(A, { kind: 'year', year: 2027 }, '感情', undefined, NOW)
    expect(layerKey(other, 2, ctx)).not.toBe(layerKey(y, 2, ctx))
    expect(layerKey(y, 2, { ...ctx, lang: 'en' })).not.toBe(layerKey(y, 2, ctx))
  })
})

describe('store', () => {
  const s = baziSteps(A, { kind: 'year', year: 2027 }, '事业', undefined, NOW)

  it('reuses a layer only under the same 方向, and marks it read', async () => {
    const store = new MemoryStore()
    const r = layerRecord(s, 2, TEXT, ctx)
    expect(invalidRecord(r)).toBeUndefined()
    expect(r.aiSummary).toBe('小结：流年阻力，先稳住。')
    expect(r.basis.verdict).toBe('阻力')
    await store.put({ ...r, used: 0 })
    expect((await reusable(store, r.key, '阻力'))?.used).toBeGreaterThan(0)
    expect(await reusable(store, r.key, '平')).toBeUndefined()
    // still in the library
    expect(await store.get(r.key)).toBeDefined()
  })

  it('reuses a layer only when it was written at least as long as now needed (RFC-ai-followup §3.3)', async () => {
    const y = baziSteps(A, { kind: 'year', year: 2027 }, '事业', undefined, NOW)
    const m = baziSteps(A, { kind: 'month', year: 2027, month: 3 }, '事业', undefined, NOW)
    // the 流年 is the asked layer of the year, and one line of the month
    expect(y.layers[2].depth).toBe('full')
    expect(m.layers[2].depth).toBe('line')
    const key = layerKey(y, 2, ctx)
    expect(layerKey(m, 2, ctx)).toBe(key)
    const verdict = y.layers[2].verdict

    // One line of 流年 kept (asked about March), then the whole year asked: not reused
    const short = new MemoryStore()
    const line = layerRecord(m, 2, TEXT, ctx)
    expect(line.depth).toBe('line')
    expect(invalidRecord(line)).toBeUndefined()
    await short.put(line)
    expect(await reusable(short, key, verdict, 'full')).toBeUndefined()
    expect(await reusable(short, key, verdict, 'brief')).toBeUndefined()
    expect(await reusable(short, key, verdict, 'line')).toBeDefined()
    // written again at length, it replaces the line
    await putReplacing(short, layerRecord(y, 2, TEXT, ctx))
    expect((await short.get(key))?.depth).toBe('full')
    expect(await short.list()).toHaveLength(1)

    // The year kept at length, then a month asked: reused
    const long = new MemoryStore()
    await long.put(layerRecord(y, 2, TEXT, ctx))
    expect(await reusable(long, key, verdict, m.layers[2].depth)).toBeDefined()
    expect(await reusable(long, key, verdict, 'brief')).toBeDefined()

    // A record from before depth was kept counts as one line
    const legacy = new MemoryStore()
    const { depth: _, ...old } = layerRecord(y, 2, TEXT, ctx)
    expect(invalidRecord(old)).toBeUndefined()
    await legacy.put(old)
    expect(await reusable(legacy, key, verdict, 'full')).toBeUndefined()
    expect(await reusable(legacy, key, verdict, 'line')).toBeDefined()
    // without a depth asked (the 结论), only the 方向 counts
    expect(await reusable(legacy, key, verdict)).toBeDefined()
    // a depth that is not one of the three is not a valid record
    expect(invalidRecord({ ...old, depth: 'long' })).toBe('depth')
  })

  it('a re-run replaces a layer, keeping the old one when it has a note', async () => {
    const store = new MemoryStore()
    const old = { ...layerRecord(s, 2, TEXT, ctx), note: '果然换了岗位', createdAt: '2026-12-01T00:00:00.000Z' }
    await store.put(old)
    await putReplacing(store, layerRecord(s, 2, '方向：阻力。新写法。', ctx))
    const all = await store.list(CHART)
    expect(all).toHaveLength(2)
    expect((await store.get(old.key))?.text).toBe('方向：阻力。新写法。')
    // without a note, replaced outright
    const plain = new MemoryStore()
    await plain.put(layerRecord(s, 2, TEXT, { ...ctx, now: new Date(2026, 11, 1) }))
    await putReplacing(plain, layerRecord(s, 2, TEXT, ctx))
    expect(await plain.list()).toHaveLength(1)
  })

  it('deleting a chart deletes its records and name', async () => {
    const store = new MemoryStore()
    await store.put(layerRecord(s, 0, TEXT, ctx))
    await store.put(layerRecord(s, 0, TEXT, { ...ctx, chart: 'cother' }))
    await store.putChart({ chart: CHART, name: '样例 A' })
    await store.deleteChart(CHART)
    expect(await store.list()).toHaveLength(1)
    expect(await store.charts()).toEqual([])
  })
})

describe('query', () => {
  it('cites the layers covering some days, top layer first, and flags older rules', async () => {
    const store = new MemoryStore()
    const m = baziSteps(A, { kind: 'month', year: 2027, month: 3 }, '事业', undefined, NOW)
    for (let i = 0; i < m.layers.length; i++) await store.put(layerRecord(m, i, TEXT, ctx))
    await store.put(conclusionRecord(m, '结论：平。', ctx))
    const cites = await queryLibrary(store, { chart: CHART, from: '2027-03-10', to: '2027-03-12' })
    expect(cites.map((c) => c.layer)).toEqual(['本命', '大运', '流年', '流月'])
    expect(cites[0].source).toBe('ChroniQ')
    expect(citationSource(cites[2])).toMatch(/^据 ChroniQ \d{4}-\d{2}-\d{2} 的流年推演（test-model）$/)
    // a time not read gives nothing below 本命
    expect((await queryLibrary(store, { chart: CHART, from: '2031-01-01', to: '2031-01-02' })).map((c) => c.layer)).toEqual(['本命', '大运'])
    expect(await queryLibrary(store, { chart: 'cnone', from: '2027-03-10', to: '2027-03-12' })).toEqual([])
    expect(citeRecords(await store.list(), { chart: CHART, from: '2027-03-10', to: '2027-03-10', layers: ['流月'] }, 99)[0].stale).toBe(true)
  })
})

describe('export and import', () => {
  const s = baziSteps(A, { kind: 'year', year: 2027 }, '事业', undefined, NOW)
  const rec = layerRecord(s, 2, TEXT, ctx)
  const charts = [{ chart: CHART, name: '样例 A', input: INPUT }]

  it('leaves the birth information out unless asked', () => {
    const plain = exportLibrary([rec], charts, { now: NOW })
    expect(plain.charts).toEqual([{ chart: CHART, name: '样例 A' }])
    expect(JSON.stringify(plain)).not.toContain('"hour"')
    expect(exportLibrary([rec], charts, { withBirth: true, now: NOW }).charts[0].input).toBeDefined()
    // by time
    expect(exportLibrary([rec], charts, { from: '2030-01-01', to: '2030-12-31' }).records).toEqual([])
  })

  it('plans an import, keeps both notes and the newer text, drops broken records', async () => {
    const store = new MemoryStore()
    await store.put({ ...rec, note: '我的备注', notedAt: '2026-12-02T00:00:00.000Z' })
    const theirs = { ...rec, text: '更新的写法', createdAt: '2027-01-01T00:00:00.000Z', note: '他们的备注', outcome: '应验' as const, notedAt: '2027-01-02T00:00:00.000Z' }
    const file = { ...exportLibrary([theirs], [{ chart: CHART, name: '样例 A' }], { now: NOW }) }
    file.records = [...file.records, { broken: true } as never, { ...rec, key: 'k2' }]
    const plan = planImport(await store.list(), JSON.parse(JSON.stringify(file)))
    expect(plan.dropped).toBe(1)
    expect(plan.add.map((r) => r.key)).toEqual(['k2'])
    expect(plan.change).toHaveLength(1)
    expect(plan.change[0]).toMatchObject({ text: '更新的写法', note: '我的备注\n他们的备注', outcome: '应验' })
    await applyImport(store, plan)
    expect(await store.list()).toHaveLength(2)
    expect((await store.charts())[0].name).toBe('样例 A')
    // the same file again changes nothing
    const again = planImport(await store.list(), JSON.parse(JSON.stringify(file)))
    expect([again.add.length, again.change.length]).toEqual([0, 0])
  })

  it('refuses a version it does not know', () => {
    expect(() => migrate({ schemaVersion: 9, records: [] })).toThrow(/版本/)
  })
})
