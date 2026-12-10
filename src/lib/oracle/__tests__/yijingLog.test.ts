import { describe, expect, it } from 'vitest'
import { castFromValues } from '../yijing'
import { addCast, LOG_KEY, LOG_LIMIT, loadLog, removeCast, setNote } from '../yijingLog'
import { yijingCastText } from '../yijingReport'

function memory(): Storage {
  const m = new Map<string, string>()
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, v),
    removeItem: (k) => void m.delete(k),
    clear: () => m.clear(),
    key: (i) => [...m.keys()][i] ?? null,
    get length() {
      return m.size
    },
  }
}

describe('saved casts', () => {
  it('adds, notes and removes', () => {
    const s = memory()
    const [a] = addCast({ at: 1, question: '问', method: 'coins', values: [7, 8, 9, 6, 7, 8] }, s)
    expect(a.note).toBe('')
    expect(setNote(a.id, '后来成了', s)[0].note).toBe('后来成了')
    expect(loadLog(s)[0].note).toBe('后来成了')
    expect(removeCast(a.id, s)).toEqual([])
  })

  it('drops damaged entries and keeps the rest', () => {
    const s = memory()
    const good = { id: 'a', at: 1, question: '', method: 'yarrow', values: [7, 7, 7, 7, 7, 7], note: '' }
    s.setItem(LOG_KEY, JSON.stringify([good, { id: 'b', values: [1, 2] }, null, { ...good, id: 'c', method: 'dice' }]))
    expect(loadLog(s).map((c) => c.id)).toEqual(['a'])
    s.setItem(LOG_KEY, '{not json')
    expect(loadLog(s)).toEqual([])
  })

  it(`keeps at most ${LOG_LIMIT}, the newest`, () => {
    const s = memory()
    for (let i = 0; i < LOG_LIMIT + 5; i++) addCast({ at: i, question: '', method: 'coins', values: [7, 7, 7, 7, 7, 7] }, s)
    const log = loadLog(s)
    expect(log).toHaveLength(LOG_LIMIT)
    expect(log[0].at).toBe(5)
  })
})

describe('the cast as text (for AI 解读)', () => {
  it('writes the lines, both hexagrams, the rule and the words to read', () => {
    const text = yijingCastText('这周找他谈合作合不合适', castFromValues([9, 8, 8, 8, 7, 8]), 'coins')
    expect(text).toContain('问题：这周找他谈合作合不合适')
    expect(text).toContain('初九：9，老阳（变）')
    expect(text).toContain('本卦：第3卦 水雷屯（震下坎上）')
    expect(text).toContain('之卦：第8卦 水地比')
    expect(text).toContain('ZX-1')
    expect(text).toContain('1. 本卦屯·初九：磐桓，利居贞，利建侯。')
    expect(text).toContain('之卦比全文：')
  })
})

describe('another version in another tab (预览 and 正式 share storage)', () => {
  it('keeps casts it cannot read when writing back, and caps only its own', () => {
    const s = memory()
    const future = { id: 'f', at: 1, question: '', method: 'someNewWay', values: [1] }
    s.setItem(LOG_KEY, JSON.stringify([future]))
    const [a] = addCast({ at: 2, question: '问', method: 'coins', values: [7, 8, 9, 6, 7, 8] }, s)
    setNote(a.id, 'n', s)
    removeCast('nope', s)
    expect(loadLog(s)).toHaveLength(1)
    expect(JSON.parse(s.getItem(LOG_KEY)!)).toEqual([future, expect.objectContaining({ id: a.id, note: 'n' })])
    for (let i = 0; i < LOG_LIMIT + 5; i++) addCast({ at: 3 + i, question: '', method: 'coins', values: [7, 7, 7, 7, 7, 7] }, s)
    const raw = JSON.parse(s.getItem(LOG_KEY)!)
    expect(raw[0]).toEqual(future)
    expect(raw).toHaveLength(LOG_LIMIT + 1)
  })
})
