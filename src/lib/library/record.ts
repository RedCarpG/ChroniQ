// A ReadingRecord from a layer of a 分步推演 the AI just wrote
import type { Aspect } from '../aspects'
import { layerSummary, noteOf } from '../reading/requests'
import { READING_RULES_VERSION } from '../reading/rules'
import type { Steps } from '../stepsText'
import { conclusionKey, layerPath, recordKey, schoolsHash } from './keys'
import type { ReadingRecord } from './schema'

export interface RecordContext {
  chart: string
  schools: unknown
  lang: 'zh' | 'en'
  model: string
  question?: string
  now?: Date
}

const partsOf = (s: Steps, i: number, c: RecordContext) => ({
  chart: c.chart,
  schools: schoolsHash(c.schools),
  rulesVersion: READING_RULES_VERSION,
  lang: c.lang,
  aspect: s.aspect,
  path: layerPath(s, i),
})

export const layerKey = (s: Steps, i: number, c: RecordContext) => recordKey(partsOf(s, i, c))
export const stepsConclusionKey = (s: Steps, c: RecordContext) => conclusionKey(layerKey(s, s.layers.length - 1, c), c.question)

function base(s: Steps, c: RecordContext) {
  const now = c.now ?? new Date()
  return { schemaVersion: 1 as const, chart: c.chart, system: s.system, aspect: s.aspect as Aspect, lang: c.lang, model: c.model, createdAt: now.toISOString(), used: now.getTime() }
}

export function layerRecord(s: Steps, i: number, text: string, c: RecordContext): ReadingRecord {
  const l = s.layers[i]
  return {
    ...base(s, c),
    key: layerKey(s, i, c),
    layer: l.kind,
    period: l.period,
    ...(l.range ? { range: l.range } : {}),
    basis: { schools: JSON.stringify(c.schools), rulesVersion: READING_RULES_VERSION, verdict: l.verdict, summary: layerSummary(s, i) },
    text,
    depth: l.depth,
    aiSummary: noteOf(text) ?? '',
  }
}

export function conclusionRecord(s: Steps, text: string, c: RecordContext): ReadingRecord {
  const last = s.layers[s.layers.length - 1]
  return {
    ...base(s, c),
    key: stepsConclusionKey(s, c),
    layer: '结论',
    period: last.period,
    ...(last.range ? { range: last.range } : {}),
    basis: { schools: JSON.stringify(c.schools), rulesVersion: READING_RULES_VERSION, verdict: s.verdict, summary: '' },
    text,
    aiSummary: text.split('\n').find((x) => x.trim())?.trim() ?? '',
    ...(c.question ? { question: c.question } : {}),
  }
}
