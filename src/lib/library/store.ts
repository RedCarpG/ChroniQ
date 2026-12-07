// Where the 命理库 is kept: an interface any storage can meet (IndexedDB in the browser, idb.ts; a
// folder for a later command-line version), and an in-memory one for tests and for browsers that
// give no IndexedDB.
import type { Depth } from '../steps'
import type { LibraryChart, ReadingRecord } from './schema'

export interface LibraryStore {
  get(key: string): Promise<ReadingRecord | undefined>
  put(record: ReadingRecord): Promise<void>
  /** All records, or one chart's */
  list(chart?: string): Promise<ReadingRecord[]>
  delete(key: string): Promise<void>
  charts(): Promise<LibraryChart[]>
  putChart(chart: LibraryChart): Promise<void>
  /** A chart's name and every record of it */
  deleteChart(chart: string): Promise<void>
}

export class MemoryStore implements LibraryStore {
  private records = new Map<string, ReadingRecord>()
  private named = new Map<string, LibraryChart>()
  async get(key: string) {
    return this.records.get(key)
  }
  async put(record: ReadingRecord) {
    this.records.set(record.key, record)
  }
  async list(chart?: string) {
    return [...this.records.values()].filter((r) => chart === undefined || r.chart === chart)
  }
  async delete(key: string) {
    this.records.delete(key)
  }
  async charts() {
    return [...this.named.values()]
  }
  async putChart(chart: LibraryChart) {
    this.named.set(chart.chart, chart)
  }
  async deleteChart(chart: string) {
    this.named.delete(chart)
    for (const [k, r] of this.records) if (r.chart === chart) this.records.delete(k)
  }
}

/**
 * Keeps a new writing of a key: the old one is replaced, unless the user wrote a note on it, which
 * then stays as history under its key and its date (§4.2).
 */
export async function putReplacing(store: LibraryStore, record: ReadingRecord): Promise<void> {
  const old = await store.get(record.key)
  if (old && old.note && old.createdAt !== record.createdAt) await store.put({ ...old, key: `${old.key}~${old.createdAt}` })
  await store.put(record)
}

const LONG: Record<Depth, number> = { line: 0, brief: 1, full: 2 }

/**
 * A record that can stand for a layer now: same key, and written when the program gave the same
 * 方向. When the 方向 has changed since (a fix without a rules version bump), the record is kept but
 * not reused, so the AI's words never sit under a badge they disagree with.
 * `depth`: how long the layer is needed this time. A record written shorter is not reused (asked
 * about March first, 流年 got one line; asked about the year next, it is written again at length).
 * A record without a depth was written before it was kept and counts as one line (RFC-ai-followup §3.3).
 */
export async function reusable(store: LibraryStore, key: string, verdict: string, depth?: Depth): Promise<ReadingRecord | undefined> {
  const r = await store.get(key)
  if (!r || r.basis.verdict !== verdict) return undefined
  if (depth && LONG[r.depth ?? 'line'] < LONG[depth]) return undefined
  const touched = { ...r, used: Date.now() }
  await store.put(touched)
  return touched
}
