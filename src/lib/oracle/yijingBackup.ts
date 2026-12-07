// Export and import of the saved 周易 casts (docs/rfc/RFC-oracle-lab.md §0.4 Y5): a JSON file for
// backup or for moving to another browser, nothing sent anywhere. An import is read and planned first
// (how many are new, already here, unreadable, and what the 200 cap would push out) and written only
// when the user agrees.
import { isSavedCast, LOG_LIMIT, type SavedCast } from './yijingLog'

/** What an export file says it is */
export const CASTS_KIND = 'chroniq-yijing'
export const CASTS_SCHEMA_VERSION = 1

export interface CastsExport {
  kind: typeof CASTS_KIND
  schemaVersion: number
  exportedAt: string
  source: 'ChroniQ'
  casts: SavedCast[]
}

export function exportCasts(log: SavedCast[], now = new Date()): CastsExport {
  return { kind: CASTS_KIND, schemaVersion: CASTS_SCHEMA_VERSION, exportedAt: now.toISOString(), source: 'ChroniQ', casts: log }
}

const pad = (n: number) => String(n).padStart(2, '0')
/** chroniq-yijing-2026-12-07.json, by the local date */
export const exportFileName = (now = new Date()) => `chroniq-yijing-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.json`

/** Why a file cannot be imported at all */
export type CastsFileError = 'notJson' | 'foreign' | 'newer'

/** The entries of an export file, unchecked; or why it is not one */
export function readCastsFile(text: string): { casts: unknown[] } | { error: CastsFileError } {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return { error: 'notJson' }
  }
  const x = data && typeof data === 'object' && !Array.isArray(data) ? (data as Record<string, unknown>) : null
  if (!x || x.kind !== CASTS_KIND || !Array.isArray(x.casts)) return { error: 'foreign' }
  if (typeof x.schemaVersion !== 'number' || x.schemaVersion > CASTS_SCHEMA_VERSION) return { error: 'newer' }
  return { casts: x.casts }
}

/** Two entries are the same cast: the same id, or the same moment, question, method and lines */
const sameCast = (a: SavedCast, b: SavedCast) =>
  a.id === b.id || (a.at === b.at && a.question === b.question && a.method === b.method && a.values.join() === b.values.join())

export interface CastImportPlan {
  /** New casts the file brings */
  add: SavedCast[]
  /** Already here (or twice in the file): skipped */
  same: number
  /** Already here without a note; the file's note is filled in */
  noted: number
  /** Entries that are not a cast */
  invalid: number
  /** Pushed out by the cap, oldest first: may be casts already here */
  dropped: SavedCast[]
  /** The list as it will be stored */
  result: SavedCast[]
}

/** What importing these entries into the log would do, without writing anything */
export function planCastImport(existing: SavedCast[], entries: unknown[], limit = LOG_LIMIT): CastImportPlan {
  const valid = entries.filter(isSavedCast)
  let list = [...existing]
  const add: SavedCast[] = []
  let same = 0
  let noted = 0
  for (const c of valid) {
    const i = list.findIndex((m) => sameCast(m, c))
    if (i < 0) {
      const cast = { ...c, values: [...c.values] }
      add.push(cast)
      list.push(cast)
    } else {
      same++
      if (!list[i].note && c.note && !add.includes(list[i])) {
        list[i] = { ...list[i], note: c.note }
        noted++
      }
    }
  }
  // Oldest first, so the cap pushes out the oldest casts, wherever they came from
  list = list.map((c, i) => [c, i] as const).sort((a, b) => a[0].at - b[0].at || a[1] - b[1]).map(([c]) => c)
  const over = Math.max(0, list.length - limit)
  return { add, same, noted, invalid: entries.length - valid.length, dropped: list.slice(0, over), result: list.slice(over) }
}

/** Whether a plan changes anything */
export const planChanges = (p: CastImportPlan) => p.add.length > 0 || p.noted > 0
