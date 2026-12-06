// 择日 on the web (docs/rfc/RFC-ai-steps.md §13.3): the program picks the days (lib/pickDays), one
// request hands the AI only those days and their reasons, and its answer is checked: the days it names
// are the program's, and the 干支, 十神, 喜用 it cites and its wording pass the usual checks.
import type { BaziChart } from '../lib/bazi'
import type { Aspect } from '../lib/aspects'
import { pickDays, pickRequest, checkPickedDays, type PickResult, type RangeWhen, type Ymd } from '../lib/pickDays'
import { checkFavor, checkGanzhi, checkNoAbsolutes, checkTenGods, type VerifyResult } from '../lib/reading/verify'
import { baziBasis } from '../lib/baziBasis'
import type { SchoolSettings } from '../lib/schools'

/** What a page hands the panel for a 择日 */
export interface PickAsk {
  result: PickResult
  /** The one request */
  request: string
  check: (answer: string) => VerifyResult
}

/** The 择日 of a range: picked by the program, with its request and its check */
export function pickAskFor(
  range: RangeWhen,
  today: Ymd,
  aspect: Aspect,
  question: string | undefined,
  chart?: { bazi: BaziChart; schools: SchoolSettings },
): PickAsk {
  const result = pickDays(range, { chart: chart?.bazi, schools: chart?.schools, aspect, today })
  const request = pickRequest(result, question)
  const favor = chart
    ? (() => {
        const f = baziBasis(chart.bazi, chart.schools).favor
        return { like: f.like.map((x) => x.element), avoid: f.avoid.map((x) => x.element) }
      })()
    : undefined
  const check = (answer: string): VerifyResult => {
    const results = [
      checkPickedDays(answer, result),
      checkGanzhi(request, answer),
      checkTenGods(request, answer),
      checkFavor(answer, favor),
      checkNoAbsolutes(answer),
    ]
    const problems = results.filter((r) => r.score !== null && r.score < 1)
    return { passed: !problems.length, problems, onlyAbsolutes: problems.length > 0 && problems.every((p) => p.id === 'P7') }
  }
  return { result, request, check }
}
