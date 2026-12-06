// The 命理库 in the browser's IndexedDB (docs/rfc/RFC-ai-steps.md §4.2). The production site and the
// preview share an origin and so this database: when its structure changes, the name changes
// (-v2), never the IndexedDB version, which only goes up and would lock the older build out.
// Where IndexedDB is refused (some private modes), the library lives in memory for this visit.
import type { LibraryChart, ReadingRecord } from './schema'
import { MemoryStore, type LibraryStore } from './store'

export const LIBRARY_DB = 'chroniq-library-v1'
const RECORDS = 'records'
const CHARTS = 'charts'

const done = <T>(req: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })

export class IdbStore implements LibraryStore {
  constructor(private db: IDBDatabase) {}
  private store(name: string, mode: IDBTransactionMode) {
    return this.db.transaction(name, mode).objectStore(name)
  }
  get(key: string) {
    return done(this.store(RECORDS, 'readonly').get(key) as IDBRequest<ReadingRecord | undefined>)
  }
  async put(record: ReadingRecord) {
    await done(this.store(RECORDS, 'readwrite').put(record))
  }
  list(chart?: string) {
    const s = this.store(RECORDS, 'readonly')
    return done((chart === undefined ? s.getAll() : s.index('chart').getAll(chart)) as IDBRequest<ReadingRecord[]>)
  }
  async delete(key: string) {
    await done(this.store(RECORDS, 'readwrite').delete(key))
  }
  charts() {
    return done(this.store(CHARTS, 'readonly').getAll() as IDBRequest<LibraryChart[]>)
  }
  async putChart(chart: LibraryChart) {
    await done(this.store(CHARTS, 'readwrite').put(chart))
  }
  async deleteChart(chart: string) {
    const keys = (await this.list(chart)).map((r) => r.key)
    const tx = this.db.transaction([RECORDS, CHARTS], 'readwrite')
    for (const k of keys) tx.objectStore(RECORDS).delete(k)
    tx.objectStore(CHARTS).delete(chart)
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
  }
}

let opened: Promise<LibraryStore> | undefined

/** The library, opened once per page; memory when IndexedDB is not there or will not open */
export function openLibrary(): Promise<LibraryStore> {
  opened ??= (async () => {
    try {
      if (typeof indexedDB === 'undefined') return new MemoryStore()
      const req = indexedDB.open(LIBRARY_DB, 1)
      req.onupgradeneeded = () => {
        const db = req.result
        const records = db.createObjectStore(RECORDS, { keyPath: 'key' })
        records.createIndex('chart', 'chart')
        records.createIndex('period', 'period')
        records.createIndex('used', 'used')
        db.createObjectStore(CHARTS, { keyPath: 'chart' })
      }
      const db = await done(req)
      // Ask the browser not to clear the library when space runs short
      void navigator.storage?.persist?.().catch(() => undefined)
      return new IdbStore(db)
    } catch {
      return new MemoryStore()
    }
  })()
  return opened
}

/** Bytes the origin uses, when the browser says; the panel warns once above 50 MB */
export async function libraryUsage(): Promise<number | undefined> {
  try {
    return (await navigator.storage?.estimate?.())?.usage
  } catch {
    return undefined
  }
}

export const LIBRARY_WARN_BYTES = 50 * 1024 * 1024
