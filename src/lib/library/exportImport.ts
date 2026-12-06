// Export and import of the 命理库 (docs/rfc/RFC-ai-steps.md §6.3): a JSON file the browser downloads,
// birth information left out unless asked for; an import is planned first (how many records are
// added, changed) and written only when the user agrees.
import { stableJson } from './keys'
import { migrate, SCHEMA_VERSION, type LibraryChart, type LibraryExport, type ReadingRecord } from './schema'
import type { LibraryStore } from './store'

export interface ExportOptions {
  chart?: string
  from?: string
  to?: string
  /** Keep the charts' birth information; off by default */
  withBirth?: boolean
  now?: Date
}

const inRange = (r: ReadingRecord, from?: string, to?: string) =>
  (!from && !to) || r.layer === '本命' || (r.range !== undefined && (!to || r.range.from <= to) && (!from || r.range.to >= from))

export function exportLibrary(records: ReadingRecord[], charts: LibraryChart[], o: ExportOptions = {}): LibraryExport {
  const picked = records.filter((r) => (!o.chart || r.chart === o.chart) && inRange(r, o.from, o.to))
  const used = new Set(picked.map((r) => r.chart))
  return {
    schemaVersion: SCHEMA_VERSION,
    exportedAt: (o.now ?? new Date()).toISOString(),
    source: 'ChroniQ',
    charts: charts.filter((c) => used.has(c.chart) || c.chart === o.chart).map((c) => (o.withBirth ? c : { chart: c.chart, name: c.name })),
    records: picked,
  }
}

/** Two notes on one key: both kept, joined when they differ */
const joinNotes = (a?: string, b?: string) => {
  if (!a || !b) return a || b
  const lines = a.split('\n')
  return b.split('\n').every((l) => lines.includes(l)) ? a : `${a}\n${b}`
}

/** One key from both sides: the newer text, both notes */
export function mergeRecord(mine: ReadingRecord, theirs: ReadingRecord): ReadingRecord {
  const newer = theirs.createdAt > mine.createdAt ? theirs : mine
  const noted = [mine, theirs].filter((r) => r.notedAt).sort((a, b) => (b.notedAt ?? '').localeCompare(a.notedAt ?? ''))[0]
  return {
    ...newer,
    used: Math.max(mine.used, theirs.used),
    note: joinNotes(mine.note, theirs.note),
    outcome: noted?.outcome ?? newer.outcome ?? mine.outcome ?? theirs.outcome,
    notedAt: noted?.notedAt,
  }
}

export interface ImportPlan {
  add: ReadingRecord[]
  change: ReadingRecord[]
  same: number
  dropped: number
  charts: LibraryChart[]
}

/** What an import would do, without writing anything */
export function planImport(existing: ReadingRecord[], raw: unknown): ImportPlan {
  const { data, dropped } = migrate(raw)
  const byKey = new Map(existing.map((r) => [r.key, r]))
  const plan: ImportPlan = { add: [], change: [], same: 0, dropped, charts: data.charts }
  for (const r of data.records) {
    const mine = byKey.get(r.key)
    if (!mine) plan.add.push(r)
    else {
      const merged = mergeRecord(mine, r)
      if (stableJson(merged) === stableJson(mine)) plan.same++
      else plan.change.push(merged)
    }
  }
  return plan
}

export async function applyImport(store: LibraryStore, plan: ImportPlan): Promise<void> {
  for (const r of [...plan.add, ...plan.change]) await store.put(r)
  const named = new Map((await store.charts()).map((c) => [c.chart, c]))
  for (const c of plan.charts) {
    const mine = named.get(c.chart)
    await store.putChart({ chart: c.chart, name: mine?.name ?? c.name, ...((c.input ?? mine?.input) ? { input: c.input ?? mine?.input } : {}) })
  }
}
