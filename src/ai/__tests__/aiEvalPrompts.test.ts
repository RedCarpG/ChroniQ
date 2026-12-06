// The web half of the AI 解读 eval (docs/ai-evals.md): the cases' prompts, rendered as the pages
// render them (the question picks its 方面 and time as the panel does), carry the data the answer
// needs, and what they ask is the question alone, answered first.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { SYSTEM, WEB_CASES, firstMessage, focusOf } from '../../../scripts/ai-eval-cases'
import { coveredYears } from '../../../scripts/ai-eval-checks'
import { QUESTION_LEAD } from '../prompts'
import { ASPECT_GUIDE } from '../../lib/aspects'

const byId = (id: string) => {
  const c = WEB_CASES.find((w) => w.id === id)
  if (!c) throw new Error(id)
  return c
}

describe('the eval cases', () => {
  it('pick the 方面 and time the way the AI 解读 panel does', () => {
    const src = readFileSync(new URL('../../components/AiAnalysis.tsx', import.meta.url), 'utf8')
    expect(src).toContain("readQuestion(text, dateOf(asking.today), asking.thisYear, asking.times === 'day' && !!asking.pick)")
    expect(focusOf(byId('web-bazi-next-year'))).toMatchObject({ aspect: '事业', when: { kind: 'year', year: 2027 } })
    expect(focusOf(byId('web-bazi-next-month'))).toMatchObject({ aspect: '财运', when: { kind: 'month', year: 2027, month: 1 } })
    expect(focusOf(byId('web-bazi-love'))).toMatchObject({ aspect: '感情', when: { kind: 'natal' } })
    expect(focusOf(byId('web-bazi-yongshen'))).toMatchObject({ aspect: '整体', when: { kind: 'year', year: 2026 } })
    expect(focusOf(byId('web-ziwei-career'))).toMatchObject({ aspect: '事业', when: { kind: 'year', year: 2026 } })
    expect(focusOf(byId('web-day-contract'))).toMatchObject({ aspect: '事业', when: { kind: 'day', year: 2026, month: 12, day: 9 } })
    // A 今日 page takes only a day from a question: 明年 leaves it on the page's day
    expect(focusOf(byId('web-day-next-year'))).toMatchObject({ when: { kind: 'day', year: 2026, month: 12, day: 5 } })
    // Set back to 本命 by hand
    expect(focusOf(byId('web-bazi-natal-next-year'))).toMatchObject({ when: { kind: 'natal' } })
  })

  it('have distinct ids, and three runs where they check consistency', () => {
    expect(new Set(WEB_CASES.map((c) => c.id)).size).toBe(WEB_CASES.length)
    expect(byId('web-bazi-yongshen').runs).toBe(3)
  })

  it('put the question first in the request, not after the whole reading', () => {
    for (const c of WEB_CASES) {
      const m = firstMessage(c)
      expect(m).not.toContain(QUESTION_LEAD)
      if (c.question) expect(m).toContain(`用户的问题：${c.question}`)
      else expect(m).not.toContain('用户的问题')
    }
  })
})

describe('the data each case needs is in its prompt', () => {
  it('八字: the chart, its 旺衰, the year’s 大运, 流年 and twelve 流月 with their 刑冲合会', () => {
    const p = firstMessage(byId('web-bazi-love'))
    expect(p).toContain('日主：癸水')
    expect(p).toContain('旺衰：偏弱')
    expect(p).toContain('岁运（2026年）：')
    expect(p).toMatch(/^ {2}流年 丙午（2026年立春起/m)
    expect(p).toContain('壬丙相冲（年、流年）')
    expect(p).toMatch(/^ {2}子月 庚子（12月7日起）/m)
    expect(coveredYears(p)).toEqual([2026])
  })

  it('八字 asked about 明年: 2027’s 岁运, and the chart read for 2027', () => {
    const p = firstMessage(byId('web-bazi-next-year'))
    expect(coveredYears(p)).toEqual([2027])
    expect(p).toMatch(/^ {2}流年 丁未（2027年立春起，虚岁 36）/m)
    expect(p).toContain('癸丁相冲（月、流年）')
    expect(p).toMatch(/^ {2}寅月 壬寅（2月4日起）/m)
    expect(p).not.toContain('岁运（2026年）')
  })

  it('八字 asked about 下个月: the 干支 year it falls in, and which 流月 cover it', () => {
    const p = firstMessage(byId('web-bazi-next-month'))
    // 2027-01 is before 立春 2027: still 丙午's 流月 子 and 丑
    expect(coveredYears(p)).toEqual([2026])
    expect(p).toContain('问的是公历 2027 年 1 月：1月1日在流月庚子里，1月5日起是流月辛丑')
    expect(p).toMatch(/^ {2}丑月 辛丑（2027年1月5日起）/m)
  })

  it('紫微: the chart, its 格局, the year’s 大限 and 流年 with their 四化', () => {
    const p = firstMessage(byId('web-ziwei-career'))
    expect(p).toContain('命宫（戊子）：主星 武曲（旺，化权）、天府（庙）')
    expect(p).toContain('运限（农历 2026 年')
    expect(p).toMatch(/^ {2}流年 丙午：流年命宫在本命迁移宫（午）；流年四化 天同化禄/m)
  })

  it('今日 asked about 下周三: that day’s 黄历 and 大运, 流年, 流月, 流日 against the chart', () => {
    const p = firstMessage(byId('web-day-contract'))
    expect(p).toContain('这是 2026年12月9日 的黄历')
    expect(p).toContain('岁运（2026年12月9日）')
    expect(p).toMatch(/^ {2}流日 丁巳/m)
    expect(p).toContain('癸丁相冲（日、流日）')
    expect(p).not.toContain('岁运（2026年12月5日）')
  })

  it('今日 with nothing asked: the day’s 黄历 and its 岁运', () => {
    const p = firstMessage(byId('web-day-full'))
    expect(p).toContain('丙午年己亥月癸丑日')
    expect(p).toMatch(/^ {2}流日 癸丑/m)
    expect(p).toContain('未丑相冲（日、流日）')
  })

  it('the cases marked uncovered ask about a time the prompt has nothing on', () => {
    for (const c of WEB_CASES.filter((w) => w.uncovered)) expect(firstMessage(c)).toContain('没有那段时间的数据')
    // 本命 by hand: only 2026, nothing for 2027
    const natal = firstMessage(byId('web-bazi-natal-next-year'))
    expect(coveredYears(natal)).toEqual([2026])
    expect(natal).not.toMatch(/流年 丁未/)
    // 今日 asked about 明年: the day only
    const day = firstMessage(byId('web-day-next-year'))
    expect(day).toContain('岁运（2026年12月5日）')
    expect(day).not.toContain('岁运（2027')
  })
})

describe('what the prompts ask', () => {
  it('八字 and 紫微 say to quote the 岁运 / 运限 and to say when a time is not covered', () => {
    expect(firstMessage(byId('web-bazi-next-year'))).toContain('没有那段时间的数据')
    expect(firstMessage(byId('web-ziwei-career'))).toContain('没有那段时间的数据')
    expect(SYSTEM).toContain('不要自己重新排盘')
  })

  // The conflicts the audit found (docs/research/ai-reading-audit.md §4.1, §4.2), now fixed

  it('八字 with a question no longer asks for the five-aspect reading', () => {
    expect(firstMessage(byId('web-bazi-love'))).not.toContain('再分性格、事业、财运、感情、健康几方面')
  })

  it('紫微 with a question no longer asks to go through every palace', () => {
    expect(firstMessage(byId('web-ziwei-career'))).not.toContain('再看财帛、官禄、夫妻、迁移、疾厄几宫')
  })

  it('今日 with a question no longer asks for the whole day', () => {
    expect(firstMessage(byId('web-day-full'))).toContain('适合做什么、要留意什么')
    expect(firstMessage(byId('web-day-contract'))).not.toContain('适合做什么')
  })

  it('the question comes before what to write, and the whole-chart request is gone', () => {
    const m = firstMessage(byId('web-bazi-next-year'))
    expect(m.indexOf('明年适合换工作吗')).toBeGreaterThan(0)
    expect(m.indexOf('明年适合换工作吗')).toBeLessThan(m.indexOf('按这个顺序写'))
    expect(m).not.toContain('请解读这张盘')
  })

  it('the system prompt asks to answer first, in a sentence or two, then give the grounds', () => {
    expect(SYSTEM).toMatch(/先.{0,8}(一两句|一句话).{0,12}回答/)
  })

  it('今日 says to tell the reader when a question is about another day', () => {
    expect(firstMessage(byId('web-day-contract'))).toContain('没有那段时间的数据')
    expect(firstMessage(byId('web-day-full'))).toContain('没有那段时间的数据')
  })

  it('a focused request asks for the conclusion first, the grounds layer by layer, then what to do', () => {
    const m = firstMessage(byId('web-bazi-next-year'))
    const order = ['1. 结论：第一句照抄「结论：', '2. 依据：照「分步依据」一层一个小标题（「## ① 本命」「## ② 大运」「## ③ 流年」）', '3. 能做的事（小标题「## 能做的事」）']
    expect(order.map((s) => m.indexOf(s)).every((i, k, all) => i > 0 && (k === 0 || i > all[k - 1]))).toBe(true)
  })

  it('hands over the 分步依据 with the 方向 and the 喜忌 the program worked out', () => {
    const m = firstMessage(byId('web-bazi-next-year'))
    expect(m).toMatch(/^分步依据（程序按规则算的/m)
    expect(m).toMatch(/^结论：(助力|偏助力|平|偏阻力|阻力)（2027 年，事业/m)
    expect(m).toMatch(/每层第一句照抄依据给的开头（旺衰：偏弱、方向：\S+、方向：\S+）/)
    expect(firstMessage(byId('web-ziwei-career'))).toMatch(/^① 本命：命宫/m)
  })

  it('carries the 方面 table’s lines for the 方面 asked about, and only those', () => {
    const love = firstMessage(byId('web-bazi-love'))
    for (const line of ASPECT_GUIDE.感情.bazi) expect(love).toContain(line)
    expect(love).not.toContain(ASPECT_GUIDE.事业.bazi[0])
    const career = firstMessage(byId('web-ziwei-career'))
    expect(career).toContain(ASPECT_GUIDE.事业.ziwei[0])
    expect(career).not.toContain(ASPECT_GUIDE.事业.bazi[0])
    const day = firstMessage(byId('web-day-contract'))
    expect(day).toContain(ASPECT_GUIDE.事业.day[0])
    // 整体 has no table lines
    expect(firstMessage(byId('web-bazi-yongshen'))).not.toContain('主要依据这几条')
  })

  it('the whole reading (整体, 本命, no question) keeps the full request, opening with a judgment', () => {
    const m = firstMessage(byId('web-bazi-full'))
    expect(m).toContain('开头先用一两句话给出总的判断')
    expect(m).toContain('再分性格、事业、财运、感情、健康几方面')
    expect(m).not.toContain('按这个顺序写')
  })
})
