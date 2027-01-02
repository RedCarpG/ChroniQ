import { describe, expect, it } from 'vitest'
import { hant, loadHant } from '../../hant'
import { castFromValues, reading, type LineValue } from '../yijing'
import { YIJING_PLAIN, plainOf } from '../yijingPlain'
import { TEXT_HANS } from '../yijingText'

describe('the 周易 in plain words', () => {
  it('has a quotation and both gists for every passage of the 64 hexagrams', () => {
    expect(YIJING_PLAIN).toHaveLength(64)
    YIJING_PLAIN.forEach((text, i) => {
      const passages = 7 + (TEXT_HANS[i].extra ? 1 : 0)
      for (const list of [text.quote, text.zh, text.en]) {
        expect(list, TEXT_HANS[i].name).toHaveLength(passages)
        for (const line of list) expect(line).toMatch(/[。？.?]$/)
      }
    })
  })

  it('keeps every quotation on its own line of the book', () => {
    // The book opens its sentence on a line with 此一爻 (用九, 用六: 此一节, 此二节), on a 卦辞 never
    for (const { quote } of YIJING_PLAIN) {
      expect(quote[0]).not.toMatch(/^此/)
      for (const line of quote.slice(1, 7)) expect(line).toMatch(/^此一爻/)
      if (quote[7]) expect(quote[7]).toMatch(/^此[一二]节是申明体[乾坤]之道/)
    }
  })

  it('goes with the passage to read', () => {
    const cast = (...values: LineValue[]) => castFromValues(values)
    // 乾 with its second line changing: 九二
    const one = cast(7, 9, 7, 7, 7, 7)
    expect(plainOf(one, reading(one).passages[0]).zh).toBe(YIJING_PLAIN[0].zh[2])
    // 坤 unchanged: its 卦辞
    const still = cast(8, 8, 8, 8, 8, 8)
    expect(plainOf(still, reading(still).passages[0]).en).toBe(YIJING_PLAIN[1].en[0])
    // 乾 with all six changing: 用九
    const all = cast(9, 9, 9, 9, 9, 9)
    expect(plainOf(all, reading(all).passages[0]).quote).toBe(YIJING_PLAIN[0].quote[7])
  })

  it('reads right in 繁體', async () => {
    await loadHant()
    const quote = (number: number, at: number) => hant(YIJING_PLAIN[number - 1].quote[at])
    expect(quote(4, 1)).toContain('發蒙之道')
    expect(quote(18, 6)).toContain('無幹蠱之責')
    expect(quote(24, 2)).toContain('以成復道')
    expect(quote(39, 1)).toContain('才不足者')
  })
})

it('has no wiki markup in the 周易', () => {
  for (const { judgment, lines } of TEXT_HANS) for (const text of [judgment, ...lines]) expect(text).not.toMatch(/[*[\]{}<>]/)
})
