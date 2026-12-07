// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { chatKey, forgetRounds, loadChat, loadRounds, MAX_ROUNDS, saveRounds, type AiRound } from '../history'

const turns = [
  { role: 'user' as const, content: '八字……' },
  { role: 'assistant' as const, content: '## 解读' },
]
const round = (asked: string, extra: Partial<AiRound> = {}): AiRound => ({ asked, turns, at: 1, ...extra })
/** A conversation as the released site keeps it, under the older key */
const oldChats = (lang: string, prompt: string, chat: object) =>
  localStorage.setItem('chroniq-ai-chats', JSON.stringify({ [chatKey(lang, prompt)]: { at: 5, ...chat } }))

beforeEach(() => localStorage.clear())

describe('AI conversation history', () => {
  it('finds a conversation again by its first message and language', () => {
    saveRounds('zh', 'prompt A', { rounds: [round('今年如何？')] })
    expect(loadRounds('zh', 'prompt A')?.rounds[0].turns).toEqual(turns)
    expect(loadRounds('zh', 'prompt A')?.rounds[0].asked).toBe('今年如何？')
    expect(loadRounds('zh', 'prompt B')).toBeNull()
    expect(loadRounds('en', 'prompt A')).toBeNull()
  })

  it('keeps nothing of a round with no answer', () => {
    saveRounds('zh', 'prompt A', { rounds: [round('', { turns: turns.slice(0, 1) })] })
    expect(loadRounds('zh', 'prompt A')).toBeNull()
  })

  it('keeps several rounds in order, each with its 方面, time and line', () => {
    const focus = { aspect: '事业' as const, when: { kind: 'year' as const, year: 2028 } }
    saveRounds('zh', 'p', { rounds: [round('2027年事业？'), round('2028 年呢', { focus, gist: '偏助力：好。' })] })
    const kept = loadRounds('zh', 'p')!
    expect(kept.rounds.map((r) => r.asked)).toEqual(['2027年事业？', '2028 年呢'])
    expect(kept.rounds[1]).toMatchObject({ focus, gist: '偏助力：好。' })
  })

  it('reads a conversation under the older key as one round, and never writes that key', () => {
    const focus = { aspect: '财运', when: { kind: 'year', year: 2027 } }
    oldChats('zh', 'p', { turns, asked: '2027 财运？', focus })
    const before = localStorage.getItem('chroniq-ai-chats')
    expect(loadChat('zh', 'p')?.asked).toBe('2027 财运？')
    expect(loadRounds('zh', 'p')).toEqual({ rounds: [{ asked: '2027 财运？', turns, focus, at: 5 }], at: 5 })
    // a second round written: under the new key, the old one as it was
    saveRounds('zh', 'p', { rounds: [...loadRounds('zh', 'p')!.rounds, round('2028 年呢')] })
    expect(localStorage.getItem('chroniq-ai-chats')).toBe(before)
    expect(loadRounds('zh', 'p')?.rounds).toHaveLength(2)
    // cleared: gone, the older key's copy not read back, and still not written
    forgetRounds('zh', 'p')
    expect(loadRounds('zh', 'p')).toBeNull()
    expect(localStorage.getItem('chroniq-ai-chats')).toBe(before)
  })

  it(`keeps ${MAX_ROUNDS} rounds at most: the earliest let go, and counted`, () => {
    const rounds = Array.from({ length: MAX_ROUNDS + 2 }, (_, i) => round(`第 ${i + 1} 轮`))
    saveRounds('zh', 'p', { rounds })
    const kept = loadRounds('zh', 'p')!
    expect(kept.rounds).toHaveLength(MAX_ROUNDS)
    expect(kept.rounds[0].asked).toBe('第 3 轮')
    expect(kept.rounds.at(-1)?.asked).toBe(`第 ${MAX_ROUNDS + 2} 轮`)
    expect(kept.dropped).toBe(2)
    // dropped before, and one more now
    saveRounds('zh', 'p', { rounds: [...kept.rounds, round('又一轮')], dropped: kept.dropped })
    expect(loadRounds('zh', 'p')?.dropped).toBe(3)
  })

  it('keeps only the latest twenty conversations, the order kept when they are saved in the same millisecond', () => {
    const now = vi.spyOn(Date, 'now').mockReturnValue(1_700_000_000_000)
    for (let i = 0; i < 25; i++) saveRounds('zh', `prompt ${i}`, { rounds: [round('')] })
    now.mockRestore()
    expect(Object.keys(JSON.parse(localStorage.getItem('chroniq-ai-rounds')!))).toHaveLength(20)
    expect(loadRounds('zh', 'prompt 24')).not.toBeNull()
    expect(loadRounds('zh', 'prompt 0')).toBeNull()
  })

  it('names messages apart', () => {
    expect(chatKey('zh', 'a')).not.toBe(chatKey('zh', 'b'))
    expect(chatKey('zh', 'a')).toBe(chatKey('zh', 'a'))
  })
})
