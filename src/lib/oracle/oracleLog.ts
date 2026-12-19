// 占验记录 (RFC-oracle-lab §4.6): 梅花, 小六壬 and 六壬 casts locked before the event,
// with the asker's own guess, then filled in afterwards with what happened, and counted against chance.
// In this browser only (localStorage), under its own key; the 周易 records (chroniq.yijingLog.v1) are
// apart and unchanged.
//
// What is locked is the input, the settings and the rule versions — enough to work the cast and the
// report out again — plus the candidates as they were shown. A SHA-256 digest of it is kept; if the
// locked part is changed later the digest no longer matches and the page says so.

import type { MeihuaInput } from './meihua'
import type { Move, OracleReport, PlaceCategory, Posture, QuestionType } from './meihuaRules'
import { PLACE_CATEGORIES } from './meihuaRules'
import type { MeihuaSchoolSettings } from './meihuaSchools'
import type { CastTimeSchools } from './castTime'
import type { XiaoliurenInput } from './xiaoliuren'
import type { XiaoliurenReport } from './xiaoliurenRules'
import { BRANCHES, type Branch } from './trigrams'
import type { LiurenSchoolSettings } from './liuren'
import type { LiurenInput, LiurenReport } from './liurenReport'

export const ORACLE_LOG_KEY = 'chroniq.oracleLog.v1'
export const ORACLE_LOG_LIMIT = 500

export type LogSystem = 'meihua' | 'xiaoliuren' | 'liuren'
const SYSTEMS: LogSystem[] = ['meihua', 'xiaoliuren', 'liuren']
export const DIRECTIONS = ['北', '东北', '东', '东南', '南', '西南', '西', '西北'] as const
export type Direction = (typeof DIRECTIONS)[number]

export interface Locked {
  system: LogSystem
  /** When it was locked, ms since 1970 */
  at: number
  question: string
  questionType: QuestionType
  /** The asker's own guess before casting (the common-sense baseline) */
  guess: string
  input: MeihuaInput | XiaoliurenInput | LiurenInput
  /** 梅花's settings; 小六壬 keeps only the time ones; 六壬 its own */
  schools: MeihuaSchoolSettings | CastTimeSchools | LiurenSchoolSettings
  posture?: Posture
  engine: string
  rulesVersion: string
  candidates: OracleReport['candidates'] | XiaoliurenReport['candidates'] | LiurenReport['candidates']
}

export interface Outcome {
  /** Did they go out: true, false, or not known */
  moved: boolean | null
  /** 'HH:MM', or null when not known */
  time: string | null
  direction: Direction | '不确定' | null
  place: PlaceCategory | null
  /** Was the guess right, as the asker judges it */
  guessRight: boolean | null
  note: string
  /** When it was filled in */
  at: number
}

export interface LogEntry {
  id: string
  locked: Locked
  /** SHA-256 of the locked part, hex */
  digest: string
  outcome?: Outcome
}

export interface OracleLog {
  entries: LogEntry[]
  /** How many were deleted: shown with the counts, so the kept ones are not only the hits */
  deleted: number
}

/** JSON with keys sorted, so the digest does not depend on key order */
export function canonical(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>
    return `{${Object.keys(o)
      .filter((k) => o[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonical(o[k])}`)
      .join(',')}}`
  }
  return JSON.stringify(v)
}

export async function digestOf(locked: Locked): Promise<string> {
  const bytes = new TextEncoder().encode(canonical(locked))
  const hash = await crypto.subtle.digest('SHA-256', bytes)
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** Whether the locked part is still what was digested */
export async function intact(entry: LogEntry): Promise<boolean> {
  return (await digestOf(entry.locked)) === entry.digest
}

const isStr = (x: unknown): x is string => typeof x === 'string'

function isOutcome(v: unknown): v is Outcome {
  if (!v || typeof v !== 'object') return false
  const o = v as Record<string, unknown>
  return (
    (o.moved === null || typeof o.moved === 'boolean') &&
    (o.time === null || (isStr(o.time) && /^\d{2}:\d{2}$/.test(o.time))) &&
    (o.direction === null || o.direction === '不确定' || DIRECTIONS.includes(o.direction as Direction)) &&
    (o.place === null || PLACE_CATEGORIES.includes(o.place as PlaceCategory)) &&
    (o.guessRight === null || typeof o.guessRight === 'boolean') &&
    isStr(o.note) &&
    typeof o.at === 'number'
  )
}

export function isLogEntry(v: unknown): v is LogEntry {
  if (!v || typeof v !== 'object') return false
  const e = v as Record<string, unknown>
  const l = e.locked as Record<string, unknown> | undefined
  return (
    isStr(e.id) &&
    isStr(e.digest) &&
    !!l &&
    typeof l === 'object' &&
    SYSTEMS.includes(l.system as LogSystem) &&
    typeof l.at === 'number' &&
    isStr(l.question) &&
    isStr(l.guess) &&
    ['traveler', 'travel', 'general'].includes(l.questionType as string) &&
    !!l.input &&
    typeof l.input === 'object' &&
    !!l.schools &&
    isStr(l.engine) &&
    isStr(l.rulesVersion) &&
    !!l.candidates &&
    Array.isArray((l.candidates as Record<string, unknown>).hours) &&
    (e.outcome === undefined || isOutcome(e.outcome))
  )
}

export function loadOracleLog(storage: Pick<Storage, 'getItem'> = localStorage): OracleLog {
  try {
    const raw = JSON.parse(storage.getItem(ORACLE_LOG_KEY) ?? 'null') as Partial<OracleLog> | null
    if (!raw || typeof raw !== 'object') return { entries: [], deleted: 0 }
    return {
      entries: Array.isArray(raw.entries) ? raw.entries.filter(isLogEntry) : [],
      deleted: typeof raw.deleted === 'number' && raw.deleted >= 0 ? Math.floor(raw.deleted) : 0,
    }
  } catch {
    return { entries: [], deleted: 0 }
  }
}

/** What is stored that this version does not read: entries it does not know (a 占法 added by a newer
 *  version, open in another tab: the 预览 and 正式 sites share storage) or that fail its checks, and
 *  fields it does not know. Kept as they are when writing back, so an older tab does not wipe them. */
function unread(storage: Pick<Storage, 'getItem'>): { entries: unknown[]; rest: Record<string, unknown> } {
  try {
    const raw = JSON.parse(storage.getItem(ORACLE_LOG_KEY) ?? 'null') as Record<string, unknown> | null
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { entries: [], rest: {} }
    const { entries, deleted: _, ...rest } = raw
    return { entries: Array.isArray(entries) ? entries.filter((e) => !isLogEntry(e)) : [], rest }
  } catch {
    return { entries: [], rest: {} }
  }
}

function store(log: OracleLog, storage: Pick<Storage, 'getItem' | 'setItem'>): boolean {
  try {
    const kept = unread(storage)
    // the limit counts only the entries this version knows
    storage.setItem(ORACLE_LOG_KEY, JSON.stringify({ ...kept.rest, entries: [...kept.entries, ...log.entries.slice(-ORACLE_LOG_LIMIT)], deleted: log.deleted }))
    return true
  } catch {
    return false
  }
}

const newId = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`)

/** What to lock for a report */
export function lockOf(report: OracleReport, question: string, guess: string, at = Date.now()): Locked {
  const c = report.cast
  return {
    system: 'meihua',
    at,
    question: question.trim(),
    questionType: report.questionType,
    guess: guess.trim(),
    input: c.input,
    schools: c.schools,
    ...(report.posture ? { posture: report.posture } : {}),
    engine: c.engine,
    rulesVersion: report.rulesVersion,
    candidates: report.candidates,
  }
}

/** What to lock for a 小六壬 count */
export function lockOfXiaoliuren(report: XiaoliurenReport, question: string, guess: string, at = Date.now()): Locked {
  const c = report.cast
  return {
    system: 'xiaoliuren',
    at,
    question: question.trim(),
    questionType: report.questionType,
    guess: guess.trim(),
    input: c.input,
    schools: c.schools,
    engine: c.engine,
    rulesVersion: report.rulesVersion,
    candidates: report.candidates,
  }
}

/** What to lock for a 六壬 課 */
export function lockOfLiuren(report: LiurenReport, question: string, guess: string, at = Date.now()): Locked {
  return {
    system: 'liuren',
    at,
    question: question.trim(),
    questionType: report.questionType,
    guess: guess.trim(),
    input: report.input,
    schools: report.chart.schools,
    engine: report.chart.engine,
    rulesVersion: report.rulesVersion,
    candidates: report.candidates,
  }
}

export async function addEntry(locked: Locked, storage: Storage = localStorage): Promise<{ log: OracleLog; entry: LogEntry }> {
  const entry: LogEntry = { id: newId(), locked, digest: await digestOf(locked) }
  const log = loadOracleLog(storage)
  const next = { ...log, entries: [...log.entries, entry] }
  return { log: store(next, storage) ? { ...next, entries: next.entries.slice(-ORACLE_LOG_LIMIT) } : log, entry }
}

/** Fill in (or change) what happened; the locked part is not touched */
export function setOutcome(id: string, outcome: Outcome, storage: Storage = localStorage): OracleLog {
  const log = loadOracleLog(storage)
  const next = { ...log, entries: log.entries.map((e) => (e.id === id ? { ...e, outcome } : e)) }
  store(next, storage)
  return next
}

export function removeEntry(id: string, storage: Storage = localStorage): OracleLog {
  const log = loadOracleLog(storage)
  if (!log.entries.some((e) => e.id === id)) return log
  const next = { entries: log.entries.filter((e) => e.id !== id), deleted: log.deleted + 1 }
  store(next, storage)
  return next
}

export function replaceOracleLog(log: OracleLog, storage: Pick<Storage, 'getItem' | 'setItem'> = localStorage): boolean {
  return store(log, storage)
}

// ── hits, fixed with the rules version (RFC-oracle-lab §4.6) ───────────────────────────────────

/** The branch of a clock time, 子 from 23:00 */
export function branchOfTime(time: string): Branch {
  const [h] = time.split(':').map(Number)
  return BRANCHES[Math.floor((h + 1) / 2) % 12]
}

export interface Hits {
  hour?: boolean
  direction?: boolean
  place?: boolean
  move?: boolean
}

/** Whether each filled-in item fell on a candidate; an item not filled in (or 动静未定) is left out */
export function hitsOf(entry: LogEntry): Hits {
  const o = entry.outcome
  const c = entry.locked.candidates
  if (!o) return {}
  const h: Hits = {}
  if (o.time && c.hours.length) h.hour = c.hours.some((x) => x.branch === branchOfTime(o.time!))
  if (o.direction && o.direction !== '不确定' && c.directions.length) h.direction = c.directions.some((d) => d.dir === o.direction)
  if (o.place && c.places.length) h.place = c.places.some((p) => p.category === o.place)
  if (o.moved !== null && 'move' in c && c.move && c.move !== 'mixed') h.move = (c.move as Move) === (o.moved ? 'likely' : 'unlikely')
  return h
}

export interface ItemStats {
  /** Filled in and counted */
  filled: number
  hits: number
  /** Hits expected by chance: the candidates' share of all the possibilities, summed */
  chance: number
}

export interface LogStats {
  entries: number
  filledIn: number
  deleted: number
  hour: ItemStats
  direction: ItemStats
  place: ItemStats
  move: ItemStats
  /** The asker's own guesses: judged afterwards */
  guess: { judged: number; right: number }
  /** Fewer than this many filled in: counts only, no rates */
  enough: boolean
}

export const ENOUGH = 30

/** The counts, over one 占法's entries when `system` is given (Q4: counted apart) */
export function statsOf(log: OracleLog, system?: LogSystem): LogStats {
  const item = (): ItemStats => ({ filled: 0, hits: 0, chance: 0 })
  const s: LogStats = { entries: log.entries.length, filledIn: 0, deleted: log.deleted, hour: item(), direction: item(), place: item(), move: item(), guess: { judged: 0, right: 0 }, enough: false }
  const places = PLACE_CATEGORIES.length - 1 // 其他 is not a candidate
  for (const e of log.entries) {
    if (!e.outcome || (system && e.locked.system !== system)) continue
    s.filledIn++
    const h = hitsOf(e)
    const c = e.locked.candidates
    const add = (it: ItemStats, hit: boolean | undefined, share: number) => {
      if (hit === undefined) return
      it.filled++
      if (hit) it.hits++
      it.chance += share
    }
    add(s.hour, h.hour, c.hours.length / 12)
    add(s.direction, h.direction, c.directions.length / 8)
    add(s.place, h.place, c.places.length / places)
    add(s.move, h.move, 1 / 2)
    if (e.outcome.guessRight !== null) {
      s.guess.judged++
      if (e.outcome.guessRight) s.guess.right++
    }
  }
  s.enough = s.filledIn >= ENOUGH
  return s
}

// ── export and import ──────────────────────────────────────────────────────────────────────────

export const ORACLE_LOG_KIND = 'chroniq-oracle-log'
export const ORACLE_LOG_SCHEMA = 1

export function exportOracleLog(log: OracleLog, now = new Date()) {
  return { kind: ORACLE_LOG_KIND, schemaVersion: ORACLE_LOG_SCHEMA, exportedAt: now.toISOString(), source: 'ChroniQ', entries: log.entries, deleted: log.deleted }
}

const pad = (n: number) => String(n).padStart(2, '0')
export const oracleLogFileName = (now = new Date()) => `chroniq-oracle-log-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.json`

export type OracleLogFileError = 'notJson' | 'foreign' | 'newer'

export interface OracleLogImportPlan {
  add: LogEntry[]
  same: number
  invalid: number
  /** Here already without an outcome, which the file has: filled in */
  filled: number
  result: OracleLog
}

/** Reads a file and plans the merge: new entries added, the same id or digest skipped */
export function planOracleImport(text: string, log: OracleLog): OracleLogImportPlan | { error: OracleLogFileError } {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return { error: 'notJson' }
  }
  const x = data && typeof data === 'object' && !Array.isArray(data) ? (data as Record<string, unknown>) : null
  if (!x || x.kind !== ORACLE_LOG_KIND || !Array.isArray(x.entries)) return { error: 'foreign' }
  if (typeof x.schemaVersion !== 'number' || x.schemaVersion > ORACLE_LOG_SCHEMA) return { error: 'newer' }
  const entries = [...log.entries]
  const add: LogEntry[] = []
  let same = 0
  let invalid = 0
  let filled = 0
  for (const v of x.entries) {
    if (!isLogEntry(v)) {
      invalid++
      continue
    }
    const i = entries.findIndex((e) => e.id === v.id || e.digest === v.digest)
    if (i >= 0) {
      same++
      if (!entries[i].outcome && v.outcome) {
        entries[i] = { ...entries[i], outcome: v.outcome }
        filled++
      }
      continue
    }
    add.push(v)
    entries.push(v)
  }
  entries.sort((a, b) => a.locked.at - b.locked.at)
  return { add, same, invalid, filled, result: { entries: entries.slice(-ORACLE_LOG_LIMIT), deleted: log.deleted } }
}
