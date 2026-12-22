// 问事 records: the casts someone chose to keep, in this browser only (localStorage), each with the
// question, how it was cast, the six numbers and a note written afterwards. Read back with checks:
// a damaged entry is dropped, the rest are kept.

export type CastMethod = 'coins' | 'coinsByHand' | 'yarrow' | 'entered'

export interface SavedCast {
  id: string
  /** When it was cast, ms since 1970 */
  at: number
  question: string
  method: CastMethod
  /** 6–9, 初爻 first */
  values: number[]
  /** Written afterwards: what came of it */
  note: string
}

export const LOG_KEY = 'chroniq.yijingLog.v1'
/** Kept at most; the oldest go first */
export const LOG_LIMIT = 200

const METHODS: CastMethod[] = ['coins', 'coinsByHand', 'yarrow', 'entered']

export function isSavedCast(v: unknown): v is SavedCast {
  if (!v || typeof v !== 'object') return false
  const c = v as Record<string, unknown>
  return (
    typeof c.id === 'string' &&
    typeof c.at === 'number' &&
    Number.isFinite(c.at) &&
    typeof c.question === 'string' &&
    typeof c.note === 'string' &&
    METHODS.includes(c.method as CastMethod) &&
    Array.isArray(c.values) &&
    c.values.length === 6 &&
    c.values.every((x) => x === 6 || x === 7 || x === 8 || x === 9)
  )
}

export function loadLog(storage: Pick<Storage, 'getItem'> = localStorage): SavedCast[] {
  try {
    const raw = JSON.parse(storage.getItem(LOG_KEY) ?? '[]')
    return Array.isArray(raw) ? raw.filter(isSavedCast) : []
  } catch {
    return []
  }
}

/** Stored entries this version does not read (from a newer version in another tab: the 预览 and 正式
 *  sites share storage), kept as they are when writing back */
function unread(storage: Pick<Storage, 'getItem'>): unknown[] {
  try {
    const raw = JSON.parse(storage.getItem(LOG_KEY) ?? '[]')
    return Array.isArray(raw) ? raw.filter((c) => !isSavedCast(c)) : []
  } catch {
    return []
  }
}

function store(log: SavedCast[], storage: Pick<Storage, 'getItem' | 'setItem'>): boolean {
  try {
    // the limit counts only the casts this version knows
    storage.setItem(LOG_KEY, JSON.stringify([...unread(storage), ...log.slice(-LOG_LIMIT)]))
    return true
  } catch {
    return false
  }
}

const newId = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`)

/** Adds a cast; returns the list as saved (or as it was, when storage is unavailable) */
export function addCast(entry: Omit<SavedCast, 'id' | 'note'>, storage: Storage = localStorage): SavedCast[] {
  const log = [...loadLog(storage), { ...entry, id: newId(), note: '' }]
  return store(log, storage) ? log.slice(-LOG_LIMIT) : loadLog(storage)
}

export function setNote(id: string, note: string, storage: Storage = localStorage): SavedCast[] {
  const log = loadLog(storage).map((c) => (c.id === id ? { ...c, note } : c))
  store(log, storage)
  return log
}

export function removeCast(id: string, storage: Storage = localStorage): SavedCast[] {
  const log = loadLog(storage).filter((c) => c.id !== id)
  store(log, storage)
  return log
}

/** Stores a whole list (an import, already planned and capped); false when storage refused it */
export function replaceLog(log: SavedCast[], storage: Pick<Storage, 'getItem' | 'setItem'> = localStorage): boolean {
  return store(log, storage)
}
