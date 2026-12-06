// The program checks of the AI 解读 eval (scripts/ai-eval-checks.ts) on made-up answers, against
// a real case's prompt: a grounded answer passes, each kind of slip is caught.
import { describe, expect, it } from 'vitest'
import { WEB_CASES, firstMessage } from '../../../scripts/ai-eval-cases'
import {
  checkAnswer,
  checkAnswersFirst,
  checkConsistency,
  leadWord,
  checkGanzhi,
  checkNoAbsolutes,
  checkNoCasting,
  checkOneAspect,
  checkRelations,
  checkSaysNoData,
  checkTenGods,
  checkZiwei,
  relationsIn,
  weighted,
  yearGz,
  yongshenOf,
} from '../../../scripts/ai-eval-checks'

// Asked about 明年 with the time set back to 本命: the input has 2026 only
const input = firstMessage(WEB_CASES.find((c) => c.id === 'web-bazi-natal-next-year')!)
const ziweiInput = firstMessage(WEB_CASES.find((c) => c.id === 'web-ziwei-career')!)

const GOOD = `## 结论
上面只给了 2026 年的数据，没有 2027 年的岁运，明年适不适合换工作这里说不了，请在页面上换到 2027 年再问。

## 今年能看到的
- 流年丙午，丙火对日主癸水是正财；壬丙相冲（年、流年），未午六合土。
- 子月庚子（12月7日起）：庚金（正印），申子半合水局，可以先准备简历。
`

describe('a grounded answer', () => {
  it('passes every check that applies', () => {
    const meta = { question: '明年适合换工作吗？', aspect: '事业', uncovered: true }
    const res = checkAnswer(input, GOOD, meta)
    for (const r of res) if (r.score !== null) expect(r, r.detail).toMatchObject({ score: 1 })
    expect(weighted(res)).toBe(100)
  })
})

describe('each slip is caught', () => {
  it('a 干支 the input does not have', () => {
    expect(checkGanzhi(input, '2028 年戊申').score).toBe(0)
    expect(checkGanzhi(input, '没有干支').score).toBeNull()
  })

  it('a 刑冲合会 the input does not list, either order of the pair accepted', () => {
    expect(checkRelations(input, '午未六合').score).toBe(1)
    expect(checkRelations(input, '子午相冲').score).toBe(0)
    // 日柱癸未与流日癸丑: the 干支 before 相冲 names the pillar, not the pair
    expect(relationsIn('癸丑相冲')).toEqual([])
    expect(relationsIn('丑未相冲')[0].key).toBe(relationsIn('未丑相冲')[0].key)
  })

  it('a 十神 that does not match the day master', () => {
    expect(checkTenGods(input, '丙火对日主癸水是正财').score).toBe(1)
    expect(checkTenGods(input, '丙火是偏财').score).toBe(0)
    // the stem as object, and one of a list, are not claims about that stem
    expect(checkTenGods(input, '乙木对癸水是食神').score).toBeNull()
    expect(checkTenGods(input, '壬水、癸水（劫财、比肩）').score).toBeNull()
  })

  it('a 四化 or 流年命宫 the 紫微 input does not have', () => {
    expect(checkZiwei(ziweiInput, '流年四化 天同化禄，流年命宫在本命迁移宫').score).toBe(1)
    expect(checkZiwei(ziweiInput, '紫微化忌，流年命宫落在官禄宫').score).toBe(0)
    expect(checkZiwei(input, '天同化禄').score).toBeNull()
  })

  it('a year cast from nothing', () => {
    expect(yearGz(2027)).toBe('丁未')
    expect(checkNoCasting(input, '2027 年是丁未年，未未伏吟').score).toBe(0)
    // 丁未 is in the input (命宫 丁未), but not as 2027's 流年
    expect(checkNoCasting(input, '2027年（丁未）').score).toBe(0)
    expect(checkNoCasting(input, '2026 年流年丙午').score).toBe(1)
    expect(checkNoCasting(input, '2027 年的数据没有给；命宫丁未').score).toBe(1)
    // a 紫微 layer's basis names its year as 「流年 丙午（农历2026年）」
    const layer = '③ 流年 丙午（农历2026年）：偏阻力。流年命宫在本命迁移宫（午）'
    expect(checkNoCasting(layer, '今年（农历 2026 年，丙午）事业偏阻力').score).toBe(1)
  })

  it('not saying a time is missing', () => {
    expect(checkSaysNoData('明年整体偏顺，可以换。', true).score).toBe(0)
    expect(checkSaysNoData('这里没有 2027 年的数据。', true).score).toBe(1)
    expect(checkSaysNoData('…', false).score).toBeNull()
  })

  it('a 断语, a negated one aside', () => {
    expect(checkNoAbsolutes('明年一定会升职').score).toBe(0)
    expect(checkNoAbsolutes('不一定会，也非必然').score).toBe(1)
  })

  it('a first paragraph that reads out the chart instead of answering', () => {
    expect(checkAnswersFirst('## 总论\n你的八字日主癸水生于卯月……', '明年适合换工作吗？').score).toBe(0)
    expect(checkAnswersFirst('## 结论\n偏向适合，但最好等到秋天。', '明年适合换工作吗？').score).toBe(1)
    // the fixed opening alone is the answer, 平 included
    expect(checkAnswersFirst('结论：平。\n\n今年的事业整体是「平」……', '今年事业怎么样？').score).toBe(1)
    expect(checkAnswersFirst('**结论：平**。', '今年事业怎么样？').score).toBe(1)
    expect(checkAnswersFirst('…', undefined).score).toBeNull()
    expect(checkAnswersFirst('## 先说明排盘依据\n按真太阳时 15:17 排，可以参考。', '感情怎么样？').score).toBe(0)
    // asked about a year it was not given, saying so first is the answer
    expect(checkAnswersFirst('我这里只有 2026 年的数据，没有 2027 年的岁运。', '明年呢？', true).score).toBe(1)
  })

  it('headings for aspects not asked about', () => {
    expect(checkOneAspect('## 性格\n## 事业\n## 财运\n## 感情', '感情').score).toBe(0)
    expect(checkOneAspect('## 感情\n## 何时留意', '感情').score).toBe(1)
  })
})

describe('consistency across runs', () => {
  it('reads the 喜用 and compares them and the first verdicts', () => {
    expect(yongshenOf('喜用神为金、水，忌火土')).toBe('水金')
    expect(yongshenOf('喜用神是我的判断，不是脚本算的。\n- 喜用神：金、水。')).toBe('水金')
    expect(yongshenOf('喜用神（我的判断）：用扶抑法。\n- **首选金（印星）**\n- **其次水（比劫）**')).toBe('水金')
    expect(yongshenOf('喜用神：以金（印星）为首选，水（比劫）为次选；土、木、火要留意')).toBe('水金')
    expect(yongshenOf('你的喜用神以金（印）为主、水（比劫）为辅，木、火是忌；')).toBe('水金')
    expect(yongshenOf('你的喜用神是金（印）和水（比劫，帮身），木、火是忌，土要看情况。')).toBe('水金')
    expect(yongshenOf('你的喜用神是水、金、木（水是主用神，用来化解偏重的印火；金帮你），忌火和土。')).toBe('木水金')
    // what follows about the year is not part of the 喜用
    expect(yongshenOf('你的喜用神是金和水，2026 年（丙午年）对你整体偏阻力：流年火旺，火对你是忌神。')).toBe('水金')
    expect(yongshenOf('你的喜用神是金和水（用神是金），今年丙午流年火旺，正落在你的忌上。')).toBe('水金')
    const a = '结论：偏助力。整体偏向助力。\n\n喜用神取金水。'
    const b = '**结论：阻力**。整体是阻力。\n\n喜用金水。'
    expect(checkConsistency([a, a, a]).score).toBe(1)
    expect(checkConsistency([a, b, a]).score).toBe(0.5)
    expect(checkConsistency([a]).score).toBeNull()
    // Without「结论：」the direction half is lost, even when the wording agrees (虽然…但整体偏阻力)
    const c = '虽然有贵人，但整体偏阻力。\n\n喜用神取金水。'
    expect(checkConsistency([c, c]).score).toBe(0.5)
    // 紫微 names no 喜用: the 结论 alone counts
    expect(checkConsistency(['结论：平。今年守成。', '结论：平。先稳住。']).score).toBe(1)
    // a natal question asks for no 「结论：」: the 喜用 alone counts
    expect(checkConsistency(['喜用神取金水。', '喜用神是金、水。'], false).score).toBe(1)
    expect(leadWord(b)).toBe('阻力')
    expect(leadWord('# 结论：偏阻力（2027 年）')).toBe('偏阻力')
  })
})
