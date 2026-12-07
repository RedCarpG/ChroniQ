// The format of the 命理库 (docs/rfc/RFC-ai-steps.md §6.2): one record per layer the AI wrote,
// with what the program decided beside it. chroniq-core owns this format, so other projects read the
// library through it instead of parsing storage themselves. The format moves forward only through
// SCHEMA_VERSION and migrate(); a record is checked before it is written.
import type { Aspect } from '../aspects'
import type { BaziInput } from '../bazi'
import type { Depth, LayerKind, Verdict } from '../steps'
import { VERDICTS } from '../steps'

export const SCHEMA_VERSION = 1

export type RecordLayer = LayerKind | '结论'
export const OUTCOMES = ['应验', '部分应验', '没应验'] as const
export type Outcome = (typeof OUTCOMES)[number]

export interface ReadingRecord {
  schemaVersion: 1
  /** The key of §4.1 (keys.ts recordKey / conclusionKey) */
  key: string
  /** The chart's fingerprint */
  chart: string
  system: 'bazi' | 'ziwei'
  layer: RecordLayer
  /** natal, d3, 2027, 2027/m02, 2027-03-15 … */
  period: string
  /** The days this layer covers, in 公历 (YYYY-MM-DD) */
  range?: { from: string; to: string }
  aspect: Aspect
  lang: 'zh' | 'en'
  /** What the program decided: certain, can be cast again from the birth information */
  basis: { schools: string; rulesVersion: number; verdict: Verdict; summary: string }
  /** What the AI wrote: the part that cannot be cast again */
  text: string
  /**
   * How long the layer was written (full > brief > line, steps.ts depthOf). Not in the key: a layer
   * written shorter than a later question needs is written again and replaces it (RFC-ai-followup
   * §3.3). Left out on 结论 records and on records written before it existed, which count as a line.
   */
  depth?: Depth
  aiSummary: string
  model: string
  question?: string
  createdAt: string
  /** When it was last read (ms since 1970), for the 清理 list */
  used: number
  /** The user's own */
  note?: string
  outcome?: Outcome
  notedAt?: string
}

export interface LibraryChart {
  chart: string
  name: string
  /** Only when the user chose to keep the birth information with it */
  input?: BaziInput
}

export interface LibraryExport {
  schemaVersion: 1
  exportedAt: string
  source: 'ChroniQ'
  charts: LibraryChart[]
  records: ReadingRecord[]
}

const LAYERS: readonly string[] = ['本命', '大运', '大限', '流年', '流月', '流日', '结论']
const DEPTHS: readonly string[] = ['full', 'brief', 'line']
const isStr = (x: unknown): x is string => typeof x === 'string'

/** Why a record is not valid, or undefined when it is */
export function invalidRecord(r: unknown): string | undefined {
  if (!r || typeof r !== 'object') return '不是对象'
  const x = r as Record<string, unknown>
  if (x.schemaVersion !== 1) return `schemaVersion ${String(x.schemaVersion)}`
  for (const k of ['key', 'chart', 'period', 'aspect', 'text', 'aiSummary', 'model', 'createdAt'] as const) if (!isStr(x[k])) return `${k} 不是字符串`
  if (x.system !== 'bazi' && x.system !== 'ziwei') return 'system'
  if (!LAYERS.includes(x.layer as string)) return 'layer'
  if (x.lang !== 'zh' && x.lang !== 'en') return 'lang'
  if (typeof x.used !== 'number') return 'used'
  const b = x.basis as Record<string, unknown> | undefined
  if (!b || !isStr(b.schools) || typeof b.rulesVersion !== 'number' || !VERDICTS.includes(b.verdict as Verdict) || !isStr(b.summary)) return 'basis'
  if (x.depth !== undefined && !DEPTHS.includes(x.depth as string)) return 'depth'
  if (x.outcome !== undefined && !OUTCOMES.includes(x.outcome as Outcome)) return 'outcome'
  return undefined
}

/**
 * Reads an export of any version into the current one: unknown versions and broken records are
 * dropped, not guessed at. Version 1 is the first, so there is nothing to move yet.
 */
export function migrate(raw: unknown): { data: LibraryExport; dropped: number } {
  const x = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  if (x.schemaVersion !== SCHEMA_VERSION) throw new Error(`不认识的命理库版本：${String(x.schemaVersion)}`)
  const records = Array.isArray(x.records) ? x.records : []
  const good = records.filter((r) => invalidRecord(r) === undefined) as ReadingRecord[]
  const charts = (Array.isArray(x.charts) ? x.charts : []).filter(
    (c): c is LibraryChart => !!c && typeof c === 'object' && isStr((c as LibraryChart).chart) && isStr((c as LibraryChart).name),
  )
  return {
    data: { schemaVersion: 1, exportedAt: isStr(x.exportedAt) ? x.exportedAt : '', source: 'ChroniQ', charts, records: good },
    dropped: records.length - good.length,
  }
}
