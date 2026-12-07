// AI 解读 asked about one 方面 and one time: reading them off a question, and the data that then
// goes with the prompt being that year's, that month's or that day's, with the year counted from 立春
// (八字) or 正月初一 (紫微).
import { describe, expect, it } from 'vitest'
import { aspectOf, readFollow, readQuestion, whenOf, whensOf, type AiFocus } from '../focus'
import { baziPrompt, baziYearOf, dayPrompt, lunarYearOf, ziweiPrompt } from '../prompts'
import { buildBazi } from '../../lib/bazi'
import { buildZiwei } from '../../lib/ziwei'
import { DEFAULT_ZIWEI_SCHOOLS } from '../../lib/ziweiSchools'
import { findPatterns } from '../../lib/ziweiPatterns'
import { aspectGuideText, aspectTableText, ASPECT_GUIDE, ASPECTS } from '../../lib/aspects'

/** Saturday 2026-12-05 */
const NOW = new Date(2026, 11, 5, 12)
const day = (year: number, month: number, d: number) => ({ kind: 'day', year, month, day: d })

describe('the 方面 a question is about', () => {
  it.each([
    ['明年适合换工作吗？', '事业'],
    ['下周三签合同合适吗', '事业'],
    ['我想跳槽，什么时候好', '事业'],
    ['今年能涨薪吗', '财运'],
    ['下个月财运怎么样？', '财运'],
    ['适合投资股票吗', '财运'],
    ['我最近的感情运怎么样？', '感情'],
    ['明年能结婚吗', '感情'],
    ['什么时候脱单', '感情'],
    ['今年身体要注意什么', '健康'],
    ['明年考研能上岸吗', '学业'],
    ['Is next year good for my career?', '事业'],
    ['How is my love life this year?', '感情'],
  ])('%s → %s', (q, aspect) => expect(aspectOf(q)).toBe(aspect))

  it('none when it names none, the one named first when it names two', () => {
    expect(aspectOf('我的喜用神是什么？今年对我整体是助力还是阻力？')).toBeUndefined()
    expect(aspectOf('今年运势如何')).toBeUndefined()
    expect(aspectOf('换工作对感情有影响吗')).toBe('事业')
  })
})

describe('the time a question is about, from 2026-12-05 (a Saturday)', () => {
  it.each([
    ['今年怎么样', { kind: 'year', year: 2026 }],
    ['明年适合换工作吗？', { kind: 'year', year: 2027 }],
    ['后年呢', { kind: 'year', year: 2028 }],
    ['去年为什么不顺', { kind: 'year', year: 2025 }],
    ['2028 年财运', { kind: 'year', year: 2028 }],
    ['2028年能买房吗', { kind: 'year', year: 2028 }],
    ['下个月财运怎么样？', { kind: 'month', year: 2027, month: 1 }],
    ['这个月要注意什么', { kind: 'month', year: 2026, month: 12 }],
    ['下下个月呢', { kind: 'month', year: 2027, month: 2 }],
    ['2027年3月适合搬家吗', { kind: 'month', year: 2027, month: 3 }],
    ['三月份换工作好吗', { kind: 'month', year: 2027, month: 3 }],
    ['12月适合签约吗', { kind: 'month', year: 2026, month: 12 }],
    ['今天适合谈合作吗', day(2026, 12, 5)],
    ['明天适合签约吗', day(2026, 12, 6)],
    ['后天呢', day(2026, 12, 7)],
    ['下周三（12月9日）签合同合适吗？', day(2026, 12, 9)],
    ['下周三签合同合适吗', day(2026, 12, 9)],
    ['下星期一面试', day(2026, 12, 7)],
    ['这周日搬家好吗', day(2026, 12, 6)],
    ['周五呢', day(2026, 12, 11)],
    ['12 月 9 日签合同', day(2026, 12, 9)],
    ['十二月九号怎么样', day(2026, 12, 9)],
    ['1月3日适合出门吗', day(2027, 1, 3)],
    ['2027-02-03 运势', day(2027, 2, 3)],
    ['2027/2/5 呢', day(2027, 2, 5)],
    ['2027年2月5日呢', day(2027, 2, 5)],
    ['next year', { kind: 'year', year: 2027 }],
    ['Is tomorrow good for signing?', day(2026, 12, 6)],
    ['How about next Wednesday?', day(2026, 12, 9)],
    ['What about Dec 9?', day(2026, 12, 9)],
  ])('%s', (q, when) => expect(whenOf(q, NOW)).toEqual(when))

  it('none when it names none', () => {
    expect(whenOf('我最近的感情运怎么样？', NOW)).toBeUndefined()
    expect(whenOf('我的喜用神是什么', NOW)).toBeUndefined()
    // 几个月, 3个月: a length, not a month
    expect(whenOf('这几个月要注意什么', NOW)).toBeUndefined()
    expect(whenOf('未来3个月', NOW)).toBeUndefined()
  })

  it('今年 is the page’s year: the 干支 year before 立春, the lunar year before 正月初一', () => {
    const jan = new Date(2027, 0, 20, 12)
    expect(whenOf('今年', jan, baziYearOf(jan))).toEqual({ kind: 'year', year: 2026 })
    expect(whenOf('明年', jan, lunarYearOf(jan))).toEqual({ kind: 'year', year: 2027 })
    expect(readQuestion('明年事业', NOW, 2026)).toEqual({ aspect: '事业', when: { kind: 'year', year: 2027 } })
  })
})

describe('the year boundaries', () => {
  it('八字 counts the year from 立春 (2027-02-04)', () => {
    expect(baziYearOf(new Date(2027, 1, 3, 12))).toBe(2026)
    expect(baziYearOf(new Date(2027, 1, 4, 23))).toBe(2027)
    expect(baziYearOf(new Date(2027, 1, 5, 12))).toBe(2027)
  })
  it('紫微 counts the year from 正月初一 (2027-02-06)', () => {
    expect(lunarYearOf(new Date(2027, 1, 5, 12))).toBe(2026)
    expect(lunarYearOf(new Date(2027, 1, 6, 12))).toBe(2027)
  })
})

const A = { year: 1992, month: 3, day: 8, hour: 14, minute: 20, gender: 0 as const }
const bazi = buildBazi(A)
const ziweiChart = buildZiwei(A, DEFAULT_ZIWEI_SCHOOLS)
const ziwei = (when: Parameters<typeof ziweiPrompt>[5]) => ziweiPrompt(ziweiChart, findPatterns(ziweiChart), A, DEFAULT_ZIWEI_SCHOOLS, NOW, when)

describe('the data follows the time chosen', () => {
  it('八字, a year: that year’s 流年 and 流月, and none of this year’s', () => {
    const p = baziPrompt(bazi, undefined, NOW, { aspect: '事业', when: { kind: 'year', year: 2028 } })
    expect(p).toContain('岁运（2028年）：')
    expect(p).toMatch(/^ {2}流年 戊申（2028年立春起/m)
    expect(p).not.toContain('岁运（2026年）')
    expect(p).toContain('上面只给了 2028 年（立春到下一个立春）的数据')
  })

  it('八字, a day: that day’s 流月 and 流日, and its 黄历', () => {
    const p = baziPrompt(bazi, undefined, NOW, { aspect: '整体', when: { kind: 'day', year: 2027, month: 6, day: 1 } })
    expect(p).toContain('岁运（2027年6月1日）')
    expect(p).toMatch(/^ {2}流年 丁未/m)
    expect(p).toMatch(/^ {2}流日 /m)
    expect(p).toContain('这一天的黄历')
  })

  it('八字, a day before 立春 is still last year’s 流年, the day after 立春 the new one', () => {
    const before = baziPrompt(bazi, undefined, NOW, { aspect: '整体', when: { kind: 'day', year: 2027, month: 2, day: 3 } })
    expect(before).toMatch(/^ {2}流年 丙午（2026年立春起/m)
    expect(before).toMatch(/^ {2}流月 辛丑/m)
    const after = baziPrompt(bazi, undefined, NOW, { aspect: '整体', when: { kind: 'day', year: 2027, month: 2, day: 5 } })
    expect(after).toMatch(/^ {2}流年 丁未（2027年立春起/m)
    expect(after).toMatch(/^ {2}流月 壬寅/m)
  })

  it('八字, a month across 立春: the 干支 year of its middle, and both 流月', () => {
    const p = baziPrompt(bazi, undefined, NOW, { aspect: '财运', when: { kind: 'month', year: 2027, month: 2 } })
    expect(p).toContain('岁运（2027年）：')
    expect(p).toContain('2月1日在流月辛丑里，2月4日起是流月壬寅')
  })

  it('紫微, a year: that lunar year’s 大限 and 流年', () => {
    const p = ziwei({ aspect: '感情', when: { kind: 'year', year: 2028 } })
    expect(p).toContain('运限（农历 2028 年')
    expect(p).toMatch(/^ {2}流年 戊申：/m)
    expect(p).not.toMatch(/^ {2}流月 /m)
  })

  it('紫微, a day: 大限, 流年, 流月 and 流日, the lunar year counted from 正月初一', () => {
    const before = ziwei({ aspect: '整体', when: { kind: 'day', year: 2027, month: 2, day: 5 } })
    expect(before).toContain('运限（农历 2026 年')
    expect(before).toMatch(/^ {2}流年 丙午：/m)
    expect(before).toMatch(/^ {2}流日 /m)
    const after = ziwei({ aspect: '整体', when: { kind: 'day', year: 2027, month: 2, day: 6 } })
    expect(after).toContain('运限（农历 2027 年')
    expect(after).toMatch(/^ {2}流年 丁未：/m)
  })

  it('紫微, a month: 大限, 流年 and 流月', () => {
    const p = ziwei({ aspect: '事业', when: { kind: 'month', year: 2027, month: 5 } })
    expect(p).toMatch(/^ {2}流月 /m)
    expect(p).not.toMatch(/^ {2}流日 /m)
  })

  it('今日, another day: that day’s 黄历 and 岁运', () => {
    const p = dayPrompt(2027, 1, 3, { name: '小林', bazi, notes: [] }, [], { aspect: '健康', question: '那天身体要注意什么' })
    expect(p).toContain('这是 2027年1月3日 的黄历')
    expect(p).toContain('岁运（2027年1月3日）')
    expect(p).toContain(ASPECT_GUIDE.健康.day[0])
  })

  it('本命 with nothing asked keeps the whole reading of the year now', () => {
    const p = baziPrompt(bazi, undefined, NOW)
    expect(p).toContain('岁运（2026年）：')
    expect(p).toContain('请解读这张盘')
  })
})

describe('the 方面 table', () => {
  it('has lines for every 方面 but 整体, in every system', () => {
    for (const a of ASPECTS) {
      if (a === '整体') expect(aspectGuideText(a, 'bazi')).toBe('')
      else for (const s of ['bazi', 'ziwei', 'day'] as const) expect(aspectGuideText(a, s)).toMatch(/^- /)
    }
  })
  it('prints whole for the skill, or one 方面', () => {
    expect(aspectTableText()).toContain('【学业】')
    expect(aspectTableText('感情')).not.toContain('【事业】')
    expect(aspectTableText('感情')).toContain(ASPECT_GUIDE.感情.ziwei[0])
  })
})

describe('a follow-up question (docs/rfc/RFC-ai-followup.md §1.1)', () => {
  const y2027: AiFocus = { aspect: '事业', when: { kind: 'year', year: 2027 } }
  const read = (q: string, round = y2027) => readFollow(q, round, NOW, 2026)

  it.each([
    ['2028 年呢', { aspect: '事业', when: { kind: 'year', year: 2028 } }],
    ['那感情呢', { aspect: '感情', when: { kind: 'year', year: 2027 } }],
    ['3 月呢', { aspect: '事业', when: { kind: 'month', year: 2027, month: 3 } }],
    ['三月份怎么样', { aspect: '事业', when: { kind: 'month', year: 2027, month: 3 } }],
  ])('%s → a new round', (q, focus) => expect(read(q)).toEqual({ kind: 'round', focus }))

  it.each(['为什么流年是偏阻力？', '哪个月最适合动？', '2027 年要注意什么', '2027年事业要注意什么？'])('%s → the chat', (q) =>
    expect(read(q)).toEqual({ kind: 'chat' }),
  )

  it('two times, or a comparison: the chat, offering the time not read yet', () => {
    expect(read('2028 和 2027 比怎么样')).toEqual({ kind: 'chat', offer: [{ kind: 'year', year: 2028 }] })
    expect(read('和 2029 年比呢')).toEqual({ kind: 'chat', offer: [{ kind: 'year', year: 2029 }] })
    expect(whensOf('2028 和 2027 比怎么样', NOW)).toEqual([{ kind: 'year', year: 2028 }, { kind: 'year', year: 2027 }])
  })

  it('a month alone falls in the round’s year, or for 本命 in the nearest such month', () => {
    const y2029: AiFocus = { aspect: '财运', when: { kind: 'year', year: 2029 } }
    expect(read('3 月呢', y2029)).toEqual({ kind: 'round', focus: { aspect: '财运', when: { kind: 'month', year: 2029, month: 3 } } })
    expect(read('5月呢', { aspect: '财运', when: { kind: 'month', year: 2029, month: 3 } })).toEqual({
      kind: 'round',
      focus: { aspect: '财运', when: { kind: 'month', year: 2029, month: 5 } },
    })
    // 本命: the March after today (2026-12-05)
    expect(read('3 月呢', { aspect: '整体', when: { kind: 'natal' } })).toEqual({
      kind: 'round',
      focus: { aspect: '整体', when: { kind: 'month', year: 2027, month: 3 } },
    })
    // relative times count from today, whatever the round
    expect(read('下个月呢', y2029)).toEqual({ kind: 'round', focus: { aspect: '财运', when: { kind: 'month', year: 2027, month: 1 } } })
  })

  it('命理 words holding an aspect’s word, and questions asking why, start no round', () => {
    expect(read('偏财透出是什么意思？')).toEqual({ kind: 'chat' })
    expect(read('为什么感情这么差？')).toEqual({ kind: 'chat' })
    expect(read('比肩多怎么办')).toEqual({ kind: 'chat' })
    // a time named with it still does
    expect(read('为什么2028年感情会好？')).toEqual({ kind: 'round', focus: { aspect: '感情', when: { kind: 'year', year: 2028 } } })
  })

  it('今日: a day, or a stretch of days to pick from', () => {
    const today: AiFocus = { aspect: '整体', when: day(2026, 12, 5) as AiFocus['when'] }
    const opts = { times: 'day' as const, ranges: true }
    expect(readFollow('明天呢', today, NOW, 2026, opts)).toEqual({ kind: 'round', focus: { aspect: '整体', when: day(2026, 12, 6) } })
    expect(readFollow('下周哪天签约', today, NOW, 2026, opts)).toEqual({
      kind: 'round',
      focus: { aspect: '事业', when: { kind: 'range', from: { year: 2026, month: 12, day: 7 }, to: { year: 2026, month: 12, day: 13 }, matter: '签约' } },
    })
    // a 'day' page takes no year or month from a follow-up
    expect(readFollow('明年呢', today, NOW, 2026, opts)).toEqual({ kind: 'chat' })
    expect(readFollow('今天适合做什么', today, NOW, 2026, opts)).toEqual({ kind: 'chat' })
  })
})
