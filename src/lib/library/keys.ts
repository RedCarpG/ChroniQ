// The keys of the 命理库 (docs/rfc/RFC-ai-steps.md §4.1): a chart's fingerprint, the schools' hash,
// a layer's path and a record's key. Any project computing these from the same input gets the same
// strings, so a record written by ChroniQ is found again by whoever reads the library.
import type { Steps } from '../stepsText'

/** JSON with object keys sorted, so the same value always gives the same text */
export function stableJson(value: unknown): string {
  if (value === undefined) return 'null'
  if (value === null || typeof value !== 'object') return JSON.stringify(value)
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`
  const obj = value as Record<string, unknown>
  return `{${Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort()
    .map((k) => `${JSON.stringify(k)}:${stableJson(obj[k])}`)
    .join(',')}}`
}

/** A short hash (two 32-bit FNV-1a runs, 12 hex digits): stable across browsers and Node, not secret */
export function shortHash(text: string): string {
  let a = 0x811c9dc5
  let b = 0x01000193 ^ 0x5bd1e995
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i)
    a = Math.imul(a ^ c, 0x01000193)
    b = Math.imul(b ^ c, 0x01000193 + 0x9e)
  }
  return ((a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0')).slice(0, 12)
}

/**
 * The fingerprint of a chart: a hash of what the 排盘 depends on (date and time, gender, place,
 * 真太阳时, 交节). The birth information itself is never part of a key, only this hash.
 */
export function chartFingerprint(input: object): string {
  const { name: _name, id: _id, ...rest } = input as Record<string, unknown>
  void _name
  void _id
  return `c${shortHash(stableJson(rest))}`
}

/** The hash of the 流派 settings a reading was written under */
export const schoolsHash = (schools: unknown) => `s${shortHash(stableJson(schools))}`

/** A layer's path, from 本命 down to it: natal, natal/d3, natal/d3/2027, natal/d3/2027/2027/m02 … */
export const layerPath = (s: Steps, i: number) =>
  s.layers
    .slice(0, i + 1)
    .map((l) => l.period)
    .join('/')

export interface KeyParts {
  chart: string
  schools: string
  rulesVersion: number
  lang: 'zh' | 'en'
  aspect: string
  path: string
}

/** A record's key: chart | schools | rules version | language | 方面 | layer path */
export const recordKey = (p: KeyParts) => [p.chart, p.schools, `r${p.rulesVersion}`, p.lang, p.aspect, p.path].join('|')

/** The 结论's key: the asked layer's key and the question's hash */
export const conclusionKey = (layerKey: string, question: string | undefined) => `${layerKey}|q${shortHash((question ?? '').trim())}`
