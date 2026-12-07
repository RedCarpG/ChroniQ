// The follow-up reading's eval (docs/ai-evals.md §5.10, RFC-ai-followup step 3): follow-up questions as
// readers type them, each labelled with what it should do, run through readFollow. Two counts: rounds
// missed (该推没推) and rounds begun that should not be (不该推却推了: tokens spent for nothing), which
// must stay 0.
import { describe, expect, it } from 'vitest'
import { readFollow, type AiFocus } from '../focus'

/** Saturday 2026-12-05 */
const NOW = new Date(2026, 11, 5, 12)
const Y2027: AiFocus = { aspect: '事业', when: { kind: 'year', year: 2027 } }
const TODAY: AiFocus = { aspect: '整体', when: { kind: 'day', year: 2026, month: 12, day: 5 } }

type Case = [question: string, round: AiFocus, should: 'round' | 'chat', page?: 'day']
export const FOLLOW_CASES: Case[] = [
  // the user's own: a chart showing 2027, then 「2028 年呢」
  ['2028 年呢', Y2027, 'round'],
  ['那感情呢？', Y2027, 'round'],
  ['三月份怎么样', Y2027, 'round'],
  ['下个月呢', Y2027, 'round'],
  ['这一年感情会不会受影响？', Y2027, 'round'],
  ['为什么流年丁未是阻力？', Y2027, 'chat'],
  ['哪个月最适合动？', Y2027, 'chat'],
  ['和 2026 年比呢', Y2027, 'chat'],
  ['2027年下半年要注意什么', Y2027, 'chat'],
  ['那我该跳槽还是留下？', Y2027, 'chat'],
  ['偏财透出是什么意思？', Y2027, 'chat'],
  ['比肩夺财怎么化解', Y2027, 'chat'],
  ['明天适合出门吗', TODAY, 'round', 'day'],
  ['下周哪天适合签约', TODAY, 'round', 'day'],
  ['今天下午适合谈事吗', TODAY, 'chat', 'day'],
]

export function followEval() {
  const rows = FOLLOW_CASES.map(([q, round, should, page]) => {
    const got = readFollow(q, round, NOW, 2026, page ? { times: 'day', ranges: true } : {}).kind
    return { q, should, got }
  })
  return {
    rows,
    missed: rows.filter((r) => r.should === 'round' && r.got === 'chat').map((r) => r.q),
    wrongRounds: rows.filter((r) => r.should === 'chat' && r.got === 'round').map((r) => r.q),
  }
}

describe('follow-up eval (docs/ai-evals.md §5.10)', () => {
  it('begins no round it should not, and misses none on these', () => {
    const { missed, wrongRounds } = followEval()
    expect(wrongRounds).toEqual([])
    expect(missed).toEqual([])
  })
})
