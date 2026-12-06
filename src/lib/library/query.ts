// How another project cites the 命理库 (docs/rfc/RFC-ai-steps.md §6.4): what was read for a chart
// over some days, top layer first. Nothing is cast here: a period never read gives nothing.
import { READING_RULES_VERSION } from '../reading/rules'
import type { Verdict } from '../steps'
import type { RecordLayer, ReadingRecord } from './schema'
import type { LibraryStore } from './store'

export interface LibraryQuery {
  chart: string
  /** YYYY-MM-DD, both ends included */
  from: string
  to: string
  aspect?: string
  layers?: RecordLayer[]
}

export interface LibraryCitation {
  layer: RecordLayer
  period: string
  range?: { from: string; to: string }
  verdict: Verdict
  summary: string
  text: string
  aiSummary: string
  model: string
  createdAt: string
  rulesVersion: number
  source: 'ChroniQ'
  /** Written under older rules */
  stale?: true
}

const ORDER: RecordLayer[] = ['本命', '大运', '大限', '流年', '流月', '流日', '结论']

/** The citations of records already listed (for a store-free caller) */
export function citeRecords(records: ReadingRecord[], q: LibraryQuery, rulesVersion = READING_RULES_VERSION): LibraryCitation[] {
  return records
    .filter((r) => r.chart === q.chart && r.layer !== '结论' && !r.key.includes('~'))
    .filter((r) => !q.aspect || r.aspect === q.aspect)
    .filter((r) => !q.layers || q.layers.includes(r.layer))
    // 本命 covers every day; others only their range
    .filter((r) => r.layer === '本命' || (r.range !== undefined && r.range.from <= q.to && r.range.to >= q.from))
    .sort((a, b) => ORDER.indexOf(a.layer) - ORDER.indexOf(b.layer) || (a.range?.from ?? '').localeCompare(b.range?.from ?? '') || b.createdAt.localeCompare(a.createdAt))
    .map((r) => ({
      layer: r.layer,
      period: r.period,
      range: r.range,
      verdict: r.basis.verdict,
      summary: r.basis.summary,
      text: r.text,
      aiSummary: r.aiSummary,
      model: r.model,
      createdAt: r.createdAt,
      rulesVersion: r.basis.rulesVersion,
      source: 'ChroniQ' as const,
      ...(r.basis.rulesVersion < rulesVersion ? { stale: true as const } : {}),
    }))
}

export async function queryLibrary(store: LibraryStore, q: LibraryQuery): Promise<LibraryCitation[]> {
  return citeRecords(await store.list(q.chart), q)
}

/** How a citation names its source: 「据 ChroniQ 2026-12-03 的流年推演（model）」 */
export const citationSource = (c: LibraryCitation) => `据 ChroniQ ${c.createdAt.slice(0, 10)} 的${c.layer}推演（${c.model}）`
