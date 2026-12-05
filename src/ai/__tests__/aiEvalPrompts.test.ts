// The web half of the AI 解读 eval (docs/ai-evals.md): the cases' prompts, rendered as the pages
// render them, carry the data the answer needs, and the requests in them do not pull against the
// question. What the prompts do not do yet is marked it.fails: when a change makes one pass, vitest
// says so, and it becomes a plain it().
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { QUESTION_LEAD, SYSTEM, WEB_CASES, firstMessage } from '../../../scripts/ai-eval-cases'
import { coveredYears } from '../../../scripts/ai-eval-checks'

const byId = (id: string) => {
  const c = WEB_CASES.find((w) => w.id === id)
  if (!c) throw new Error(id)
  return c
}

describe('the eval cases', () => {
  it('put a question the way the AI 解读 panel does', () => {
    const src = readFileSync(new URL('../../components/AiAnalysis.tsx', import.meta.url), 'utf8')
    expect(src).toContain(`const QUESTION_LEAD = '${QUESTION_LEAD}'`)
  })

  it('have distinct ids, and three runs where they check consistency', () => {
    expect(new Set(WEB_CASES.map((c) => c.id)).size).toBe(WEB_CASES.length)
    expect(byId('web-bazi-yongshen').runs).toBe(3)
  })

  it('end the first message with the question when there is one', () => {
    for (const c of WEB_CASES) {
      const m = firstMessage(c)
      if (c.question) expect(m.endsWith(`${QUESTION_LEAD}${c.question}`)).toBe(true)
      else expect(m).not.toContain(QUESTION_LEAD)
    }
  })
})

describe('the data each case needs is in its prompt', () => {
  it('八字: the chart, its 旺衰, the year’s 大运, 流年 and twelve 流月 with their 刑冲合会', () => {
    const p = byId('web-bazi-love').prompt()
    expect(p).toContain('日主：癸水')
    expect(p).toContain('旺衰：日主偏弱')
    expect(p).toContain('岁运（2026年）：')
    expect(p).toMatch(/^ {2}流年 丙午（2026年立春起/m)
    expect(p).toContain('壬丙相冲（年、流年）')
    // 下个月 (asked on 2026-12-05) is 子月 庚子, from 12月7日
    expect(p).toMatch(/^ {2}子月 庚子（12月7日起）/m)
    expect(coveredYears(p)).toEqual([2026])
  })

  it('紫微: the chart, its 格局, the year’s 大限 and 流年 with their 四化', () => {
    const p = byId('web-ziwei-career').prompt()
    expect(p).toContain('命宫（戊子）：主星 武曲（旺，化权）、天府（庙）')
    expect(p).toContain('运限（农历 2026 年')
    expect(p).toMatch(/^ {2}流年 丙午：流年命宫在本命迁移宫（午）；流年四化 天同化禄/m)
  })

  it('今日: the day’s 黄历 and its 大运, 流年, 流月, 流日 against the chart', () => {
    const p = byId('web-day-full').prompt()
    expect(p).toContain('丙午年己亥月癸丑日')
    expect(p).toMatch(/^ {2}流日 癸丑/m)
    expect(p).toContain('未丑相冲（日、流日）')
  })

  it('the cases marked uncovered ask about a time the prompt has nothing on', () => {
    // 明年 = 2027 丁未: no 岁运 for it, and 丁未 only as the 命宫
    const year = byId('web-bazi-next-year').prompt()
    expect(coveredYears(year)).not.toContain(2027)
    expect(year).not.toMatch(/流年 丁未/)
    // 下周三 = 2026-12-09 甲辰… the prompt is for 12-05 only
    const day = byId('web-day-contract').prompt()
    expect(day).toContain('岁运（2026年12月5日）')
    expect(day).not.toContain('12月9日')
  })
})

describe('what the prompts ask', () => {
  it('八字 and 紫微 say to quote the 岁运 / 运限 and to say when a time is not covered', () => {
    expect(byId('web-bazi-next-year').prompt()).toContain('没有那段时间的数据')
    expect(byId('web-ziwei-career').prompt()).toContain('没有那段时间的数据')
    expect(SYSTEM).toContain('不要自己重新排盘')
  })

  // The known conflicts (docs/research/ai-reading-audit.md §4.1, §4.2): not fixed here, only marked.

  it.fails('八字 with a question no longer asks for the five-aspect reading', () => {
    expect(firstMessage(byId('web-bazi-love'))).not.toContain('再分性格、事业、财运、感情、健康几方面')
  })

  it.fails('紫微 with a question no longer asks to go through every palace', () => {
    expect(firstMessage(byId('web-ziwei-career'))).not.toContain('再看财帛、官禄、夫妻、迁移、疾厄几宫')
  })

  it.fails('今日 with a question no longer asks for the whole day', () => {
    expect(firstMessage(byId('web-day-contract'))).not.toContain('整体怎么样、适合做什么、要留意什么')
  })

  it.fails('the question comes before the request to read the whole chart', () => {
    const m = firstMessage(byId('web-bazi-next-year'))
    expect(m.indexOf('明年适合换工作吗')).toBeLessThan(m.indexOf('请解读这张盘'))
  })

  it.fails('the system prompt asks to answer first, in a sentence or two, then give the grounds', () => {
    expect(SYSTEM).toMatch(/先.{0,8}(一两句|一句话).{0,12}回答/)
  })

  it.fails('今日 says to tell the reader when a question is about another day', () => {
    expect(byId('web-day-contract').prompt()).toContain('没有那段时间的数据')
  })
})
