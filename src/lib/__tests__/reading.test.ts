import { describe, expect, it } from 'vitest'
import { buildBazi } from '../bazi'
import { baziSteps } from '../baziSteps'
import { conclusionRequest, favorSets, layerRequest, layerSummary, leadOf, noteOf } from '../reading/requests'
import { READING_RULES_VERSION, readingRules, readingRulesMarkdown, STEP_RULES } from '../reading/rules'
import { checkFavor, checkHelpHarm, checkLead, checkSections, checkSplit, favoredIn, helpHarmOf, verifyLayer } from '../reading/verify'
import { layerSources, splitLayer } from '../reading/split'

const A = buildBazi({ year: 1992, month: 3, day: 8, hour: 14, minute: 20, gender: 0 })
const S = baziSteps(A, { kind: 'year', year: 2027 }, '事业', undefined, new Date(2026, 11, 6))

describe('推演规则', () => {
  it('is one text for the web and the skill', () => {
    expect(READING_RULES_VERSION).toBeGreaterThan(0)
    for (const r of STEP_RULES) {
      expect(readingRules('zh')).toContain(r)
      expect(readingRulesMarkdown()).toContain(r)
    }
    expect(readingRules('en')).toMatch(/Write in English/)
  })
})

describe('分层请求', () => {
  it('gives each layer its 依据, the program summaries above it, and the opening to copy', () => {
    expect(leadOf(S, 0)).toBe('旺衰：偏弱')
    expect(leadOf(S, 2)).toBe('方向：阻力')
    const r = layerRequest(S, 2, { question: '明年适合换工作吗？' })
    expect(r).toMatch(/^用户的问题：明年适合换工作吗？（看事业，2027 年）/)
    expect(r).toContain('这一次只写「③ 流年 丁未（2027）」这一层。')
    expect(r).toContain(layerSummary(S, 0))
    expect(r).toContain(layerSummary(S, 1))
    expect(r).toContain('第一句照抄「方向：阻力。」')
    expect(r).toContain('只谈事业')
    // The 本命 layer alone gets the chart
    expect(layerRequest(S, 0, { chartText: '盘面XYZ' })).toContain('盘面XYZ')
    expect(layerRequest(S, 1, { chartText: '盘面XYZ' })).not.toContain('盘面XYZ')
  })

  it('asks the layers above the one asked about for one plain sentence, and no scores anywhere', () => {
    const above = layerRequest(S, 1)
    expect(above).toContain('这一层只写一句白话')
    expect(above).not.toContain('「要留意：」')
    expect(layerRequest(S, 2)).toContain('「要留意：」一句')
    // one sentence passes the check that the 小结 can be cut out
    expect(splitLayer('方向：平。\n小结：有前辈帮忙，也费力气。')).toMatchObject({ reasons: '', leadRest: '', summary: '有前辈帮忙，也费力气。' })
    expect(readingRules('zh')).toContain('正文不写依据里的分数')
  })

  it('says where today is when the year asked is under way, so 能做的 names no time that is over', () => {
    expect(layerRequest(S, 2)).not.toContain('现在已经到了')
    const now = baziSteps(A, { kind: 'year', year: 2026 }, '事业', undefined, new Date(2026, 11, 6))
    expect(layerRequest(now, 2)).toMatch(/现在已经到了\S+月（\S+起）：已经过去的时段/)
  })

  it('summarises a layer by program, so a re-written layer above changes nothing below', () => {
    expect(layerSummary(S, 0)).toBe('① 本命：日主癸水偏弱，食神格；喜 金、水，忌 木、火，看情况 土。')
    expect(layerSummary(S, 2)).toMatch(/^③ 流年 丁未（2027）：阻力。/)
  })

  it('asks the 结论 from the summaries and each layer’s 小结', () => {
    const notes = ['小结：底子偏弱，靠金水。', undefined, '小结：这一年压力为主。']
    const r = conclusionRequest(S, notes, {})
    expect(r).toContain('   小结：这一年压力为主。')
    expect(r).toContain('程序合成的结论：结论：阻力')
    expect(r).toMatch(/^流月较顺：/m)
    expect(r).toContain('第一句照抄「结论：阻力。」')
    expect(noteOf('方向：平。\n这一层……\n\n小结：平稳。')).toBe('小结：平稳。')
  })
})

describe('核对', () => {
  it('reads the opening word, markup aside', () => {
    expect(checkLead('方向：偏阻力。这一年……', '方向：偏阻力').score).toBe(1)
    expect(checkLead('**方向：偏阻力**。这一年……', '方向：偏阻力').score).toBe(1)
    expect(checkLead('方向：阻力。', '方向：偏阻力').detail).toBe('写成了「方向：阻力」，程序给的是「偏阻力」')
    expect(checkLead('这一年偏阻力。', '方向：偏阻力').score).toBe(0)
    expect(checkLead('旺衰：偏弱，日主……', '旺衰：偏弱').score).toBe(1)
  })

  it('takes 喜用 only as the program gave them', () => {
    const favor = favorSets(S)!
    expect(favor).toEqual({ like: ['金', '水'], avoid: ['木', '火'], altLike: [] })
    expect(checkFavor('喜用神是金、水，忌木火。', favor).score).toBe(1)
    expect(checkFavor('用神取火，调候为先。', favor).detail).toBe('把忌的五行说成了喜用：火')
    expect(checkFavor('喜用神为土。', favor).detail).toBe('喜用不在程序给的「喜」里：土')
    expect(checkFavor('丁火财星为忌。', favor).score).toBeNull()
    // an aside in brackets is not called 喜用
    expect(checkFavor('你的喜用神是金和水（金生身、制住过重的木，水帮身）；木和火是忌。', favor).score).toBe(1)
    expect(checkFavor('中和偏强时备选的喜用是木。', { like: ['金'], avoid: ['火'], altLike: ['木'] }).score).toBe(1)
    // A negated element is not taken as 喜用 (and what follows the comma is not read: it errs on not accusing)
    expect(favoredIn('喜用神不是火，而是金')).toEqual([])
  })

  it('catches a relation the 依据 marks 坏 called good', () => {
    const basis = '壬丁合木（年、流年）：合住壬（水为喜），坏；卯酉相冲（月、流月）：冲卯中乙木，冲去忌神，帮'
    expect([...helpHarmOf(basis).harm]).toEqual(['丁壬合'])
    expect([...helpHarmOf(basis).help]).toEqual(['卯酉冲'])
    expect(checkHelpHarm(basis, '壬丁合木对你有利。').score).toBe(0)
    expect(checkHelpHarm(basis, '壬丁合木看似有利，但合住了喜用。').score).toBe(1)
    // said bad in other words: the 助力 is taken away
    expect(checkHelpHarm(basis, '壬丁合木，木是你的忌，这会把一部分助力抵掉。').score).toBe(1)
    expect(checkHelpHarm(basis, '壬丁合木，合住的是喜用，这一条是坏的，等于帮你的那股力被打散。').score).toBe(1)
    expect(checkHelpHarm(basis, '壬丁合木属于坏：年柱的壬水本来是帮身的喜用，等于帮你的那股力受了冲击。').score).toBe(1)
    expect(checkHelpHarm(basis, '卯酉相冲是阻力。').detail).toBe('说反了：卯酉冲（依据：帮）')
  })

  it('passes a layer that keeps to its 依据, and lists what a layer got wrong', () => {
    const request = layerRequest(S, 2)
    const good = verifyLayer(
      request,
      '方向：阻力。丁未年丁火是财，对偏弱的日主是耗；壬丁合木合住了年干的喜用。\n\n要留意：花钱的事多看一眼。\n能做的：上半年先把账理清。\n\n小结：压力为主。',
      { lead: '方向：阻力', favor: favorSets(S) },
    )
    expect(good.passed).toBe(true)
    const bad = verifyLayer(request, '方向：偏助力。喜用神是火，2029 年己酉会更好，一定会升职。', { lead: '方向：阻力', favor: favorSets(S) })
    expect(bad.passed).toBe(false)
    expect(bad.problems.map((p) => p.id)).toEqual(['P11', 'P1', 'P5', 'P12', 'P7', 'P13', 'P15'])
    expect(bad.onlyAbsolutes).toBe(false)
    const abs = verifyLayer(request, '方向：阻力。这一年一定会辛苦。\n\n要留意：别硬扛。\n能做的：早点求助。\n\n小结：辛苦。', { lead: '方向：阻力' })
    expect(abs.onlyAbsolutes).toBe(true)
  })
})

describe('结论和理由分开（7.4）', () => {
  const layer = '方向：偏阻力。今年压力偏多。\n\n- **壬丁合**：合住喜用。\n\n小结：宜守不宜攻。'
  it('cuts at the fixed opening and 小结', () => {
    const p = splitLayer(layer)!
    expect(p.lead).toBe('方向：偏阻力。')
    expect(p.leadRest).toBe('')
    expect(p.reasons).toBe('今年压力偏多。\n\n- **壬丁合**：合住喜用。')
    expect(p.summary).toBe('宜守不宜攻。')
  })
  it('keeps what follows the 方向 word in the first sentence', () => {
    expect(splitLayer('方向：偏助力，这十年亥水帮身。下面细说。')!.leadRest).toBe('这十年亥水帮身')
    expect(splitLayer('**结论：阻力**。今年吃力。\n\n小结：守')!.lead).toBe('**结论：阻力**。')
  })
  it('has no 小结 yet while streaming, and leaves old answers whole', () => {
    expect(splitLayer('方向：平。正在写这一层')!.summary).toBe('')
    // 小结 as the last sentence of a paragraph
    expect(splitLayer('方向：平。理由在这。小结：守住。')!.summary).toBe('守住。')
    expect(splitLayer('方向：平。理由在这。小结：守住。')!.reasons).toBe('理由在这。')
    expect(splitLayer('## 整体\n今年……')).toBeNull()
    expect(splitLayer('')).toBeNull()
  })
  it('takes out the 要留意 and 能做的 lines (rules version 3); an older layer has neither', () => {
    const p = splitLayer('方向：偏阻力。今年压力偏多。\n\n- **壬丁合**：合住喜用。\n\n**要留意**：三月别签长约。\n- 能做的：先把手头的事收尾。\n\n小结：宜守。')!
    expect(p.reasons).toBe('今年压力偏多。\n\n- **壬丁合**：合住喜用。')
    expect(p.watch).toBe('三月别签长约。')
    expect(p.todo).toBe('先把手头的事收尾。')
    expect(p.summary).toBe('宜守。')
    // an English answer may put the labels in English
    expect(splitLayer('方向：平。理由。\nWatch out: March.\nWhat to do: wrap up.\n小结：守。')).toMatchObject({ watch: 'March.', todo: 'wrap up.', reasons: '理由。' })
    const old = splitLayer(layer)!
    expect(old.watch).toBeUndefined()
    expect(old.todo).toBeUndefined()
  })
  it('P15: checks the two lines only where the request asked for them', () => {
    const asked = '怎么写：\n- 小结前面另起两行：「要留意：」一句，「能做的：」一句（什么时候、先做什么）。'
    expect(checkSections(asked, '方向：平。理由。\n要留意：甲。\n能做的：乙。\n小结：守。').score).toBe(1)
    expect(checkSections(asked, '方向：平。理由。\n要留意：甲。\n小结：守。').score).toBe(0.5)
    expect(checkSections(asked, '方向：平。理由。\n小结：守。')).toMatchObject({ score: 0, plain: { text: 'AI 漏了「要留意」和「能做的」两行' } })
    expect(checkSections('怎么写：\n- 最后一句以「小结：」开头', '方向：平。理由。\n小结：守。').score).toBeNull()
  })
  it('names where each layer’s basis comes from', () => {
    expect(layerSources(S, 0).join('\n')).toMatch(/穷通宝鉴/)
    expect(layerSources(S, 1).join('\n')).toMatch(/刑冲合会/)
  })
})

describe('P13 结论能切出来', () => {
  it('needs the opening and a 小结 on a layer, and checks each written section of a whole answer', () => {
    expect(checkSplit('方向：平。理由。\n\n小结：守。').score).toBe(1)
    expect(checkSplit('方向：平。理由，没有小结。').score).toBe(0)
    expect(checkSplit('今年还行。').score).toBe(0)
    const whole = '结论：平。还行。\n\n## ① 本命\n\n旺衰：偏弱。理由。\n\n小结：靠金水。\n\n## ② 大运 己亥\n\n方向：平。理由。'
    expect(checkSplit(whole, false).score).toBe(0.5)
    expect(checkSplit('## 整体\n今年还行。', false).score).toBeNull()
  })
})
