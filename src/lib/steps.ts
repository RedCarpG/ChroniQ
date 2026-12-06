// 分步推演: what the 八字 and 紫微 step readings share. Each layer of a reading (本命, 大运 or 大限,
// 流年, 流月, 流日) gets a score from −1 to 1 worked out by rule (baziSteps, ziweiSteps), and the score a
// fixed word, the 方向, that the AI 解读 copies as it stands. See docs/rfc/RFC-ai-steps.md.

/** The five 方向 words, best first */
export const VERDICTS = ['助力', '偏助力', '平', '偏阻力', '阻力'] as const
export type Verdict = (typeof VERDICTS)[number]

export type LayerKind = '本命' | '大运' | '大限' | '流年' | '流月' | '流日'

/** A reason, with how sure its rule is (docs/schools.md: A 已核实, B 通行说法, C 待核实) */
export interface Because {
  text: string
  grade?: 'A' | 'B' | 'C'
}

/** The 方向 of a score: ≥ 0.5 助力, 0.15–0.5 偏助力, ±0.15 平, and so down */
export function verdictOf(score: number): Verdict {
  if (score >= 0.5) return '助力'
  if (score >= 0.15) return '偏助力'
  if (score > -0.15) return '平'
  if (score > -0.5) return '偏阻力'
  return '阻力'
}

/** The 方向 a score is next to, when it lies within 0.05 of a boundary */
export function nearVerdict(score: number): Verdict | undefined {
  for (const edge of [0.5, 0.15, -0.15, -0.5]) {
    if (Math.abs(score - edge) < 0.05) {
      const other = verdictOf(score >= edge ? edge - 0.06 : edge + 0.06)
      return other === verdictOf(score) ? undefined : other
    }
  }
  return undefined
}

export const clamp = (x: number) => Math.max(-1, Math.min(1, x))
export const round2 = (x: number) => Math.round(x * 100) / 100

/** How long a layer is written this time: the one asked about at length, those above it briefly */
export type Depth = 'full' | 'brief' | 'line'

export interface StepLayer {
  kind: LayerKind
  /** 「大运 己亥（2023–2032）」 */
  label: string
  /** The 干支 of the layer, if it has one */
  ganzhi?: string
  /** For the library and the cache: d3, 2027, 2027/m02, 2027-03-15 */
  period: string
  /** The 公历 days the layer covers */
  range?: { from: string; to: string }
  score: number
  verdict: Verdict
  near?: Verdict
  depth: Depth
  because: Because[]
  /** The 方面 asked about, as this layer touches it */
  aspect?: string
}

/** How much each layer above counts in the reading of the time asked about, the asked layer first */
export const BLEND: Record<number, number[]> = {
  1: [1],
  2: [0.65, 0.35],
  3: [0.5, 0.3, 0.2],
  4: [0.5, 0.25, 0.15, 0.1],
}

/** The combined score of layers, the one asked about last */
export function blend(scores: number[]): number {
  const w = BLEND[Math.min(scores.length, 4)]
  const tail = scores.slice(-w.length).reverse()
  return round2(tail.reduce((s, x, i) => s + x * w[i], 0))
}

/** How long each layer is written, by the layer asked about (RFC 3.3) */
export function depthOf(index: number, asked: number, wholeReading: boolean): Depth {
  if (wholeReading) return index <= 1 ? 'full' : 'brief'
  if (index === asked) return 'full'
  if (asked - index === 1 && asked <= 2) return 'brief'
  return asked >= 3 ? 'line' : 'brief'
}

export const DEPTH_WORDS: Record<Depth, string> = { full: '这一层展开写', brief: '这一层写一两句', line: '这一层只写一句' }
