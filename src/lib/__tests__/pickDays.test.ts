import { describe, expect, it } from 'vitest'
import { rangeOf, readQuestion } from '../../ai/focus'
import { pickAskFor } from '../../ai/pick'
import { buildBazi } from '../bazi'
import { DEFAULT_SCHOOLS } from '../schools'
import { baziSteps, baziStepsText, REFERENCE } from '../baziSteps'
import { checkPickedDays, datesIn, MAX_RANGE_DAYS, matterOf, pickDays, pickDaysText, pickLead, pickRequest } from '../pickDays'
import { checkFavor, checkShensha, favoredIn, verifyLayer } from '../reading/verify'

/** 2026-12-05, a Saturday */
const NOW = new Date(2026, 11, 5, 12)
const TODAY = { year: 2026, month: 12, day: 5 }
/** 女 1992-03-08 14:20：壬申 癸卯 癸未 己未，日主癸水偏弱，喜金水，忌木火 */
const A = buildBazi({ year: 1992, month: 3, day: 8, hour: 14, minute: 20, gender: 0 })
const ymd = (y: number, m: number, d: number) => ({ year: y, month: m, day: d })

describe('择日: reading a stretch of days off a question', () => {
  const r = (q: string) => rangeOf(q, NOW)
  it('reads weeks, weekends and months', () => {
    // 这周 on a Saturday runs to the end of next week; 下周 is Monday to Sunday
    expect(r('这周哪天适合签合同')).toEqual({ kind: 'range', from: TODAY, to: ymd(2026, 12, 13), matter: '签约' })
    expect(rangeOf('这周哪天好', new Date(2026, 11, 8))).toMatchObject({ from: ymd(2026, 12, 8), to: ymd(2026, 12, 13) })
    expect(r('下周哪天出差')).toMatchObject({ from: ymd(2026, 12, 7), to: ymd(2026, 12, 13), matter: '出行' })
    expect(r('周末去哪')).toMatchObject({ from: ymd(2026, 12, 5), to: ymd(2026, 12, 6) })
    expect(r('下周末')).toMatchObject({ from: ymd(2026, 12, 12), to: ymd(2026, 12, 13) })
    expect(r('下个月哪天搬家好')).toEqual({ kind: 'range', from: ymd(2027, 1, 1), to: ymd(2027, 1, 31), matter: '搬家' })
    expect(r('这个月还有哪天能表白')).toMatchObject({ from: TODAY, to: ymd(2026, 12, 31), matter: '表白' })
  })
  it('reads counted days and spans', () => {
    expect(r('接下来10天哪天面试好')).toMatchObject({ from: TODAY, to: ymd(2026, 12, 14), matter: '面试' })
    expect(r('未来三天')).toMatchObject({ from: TODAY, to: ymd(2026, 12, 7) })
    expect(r('12月10日到20日哪天出行')).toMatchObject({ from: ymd(2026, 12, 10), to: ymd(2026, 12, 20), matter: '出行' })
    expect(r('12月28日至1月3日')).toMatchObject({ from: ymd(2026, 12, 28), to: ymd(2027, 1, 3) })
    expect(r('10号到20号哪天签约')).toMatchObject({ from: ymd(2026, 12, 10), to: ymd(2026, 12, 20) })
    expect(r('12/10-12/15')).toMatchObject({ from: ymd(2026, 12, 10), to: ymd(2026, 12, 15) })
  })
  it('leaves single days to whenOf', () => {
    expect(r('下周三签合同合适吗')).toBeUndefined()
    expect(r('明天适合出行吗')).toBeUndefined()
  })
  it('on 今日: 哪天 with no stretch named is the next 7 days; a month named is that month', () => {
    expect(readQuestion('哪天比较好？', NOW, 2026, true).when).toEqual({ kind: 'range', from: TODAY, to: ymd(2026, 12, 11) })
    expect(readQuestion('3月哪天结婚好', NOW, 2026, true).when).toMatchObject({ from: ymd(2027, 3, 1), to: ymd(2027, 3, 31), matter: '结婚' })
    // a single day stays a day; a chart page reads no stretch
    expect(readQuestion('下周三（12月9日）签合同合适吗？', NOW, 2026, true).when).toEqual({ kind: 'day', year: 2026, month: 12, day: 9 })
    expect(readQuestion('下个月哪天搬家好', NOW, 2026).when).toEqual({ kind: 'month', year: 2027, month: 1 })
  })
  it('names the matter', () => {
    expect(matterOf('想找个日子签合同')).toBe('签约')
    expect(matterOf('哪天去医院做手术')).toBe('看病')
    expect(matterOf('which day to sign the contract')).toBe('签约')
    expect(matterOf('哪天好')).toBeUndefined()
  })
})

describe('择日: ranking the days', () => {
  const range = { from: TODAY, to: ymd(2026, 12, 13), matter: '签约' as const }
  const r = pickDays(range, { chart: A, today: TODAY })
  it('picks three better days and two to avoid, none of the better ones barred', () => {
    expect(r.days).toHaveLength(9)
    expect(r.best).toHaveLength(3)
    expect(r.avoid).toHaveLength(2)
    for (const d of r.best) expect(d.eligible).toBe(true)
    // 12月9日 is 诸事不宜 and its 流日 阻力: to avoid
    expect(r.avoid.map((d) => d.date.day)).toContain(9)
    // every better day outscores every day to avoid
    expect(Math.min(...r.best.map((d) => d.score))).toBeGreaterThan(Math.max(...r.avoid.map((d) => d.score)))
    // the same days every time (the AI is handed the same picks)
    expect(pickDays(range, { chart: A, today: TODAY }).best.map((d) => d.date.day)).toEqual(r.best.map((d) => d.date.day))
  })
  it('gives each day its reasons: the 流日, the 黄历 for the matter, the 值神', () => {
    const text = pickDaysText(r)
    expect(text).toContain(pickLead(r))
    expect(text).toMatch(/流日\S\S(助力|偏助力|平|偏阻力|阻力)（/)
    expect(text).toMatch(/黄历(宜|忌|诸事不宜)/)
    expect(text).toMatch(/值神\S\S（(黄道|黑道)）/)
    // only the picks go to the AI
    const request = pickRequest(r, '这周哪天适合签合同')
    const others = r.days.filter((d) => !r.best.includes(d) && !r.avoid.includes(d))
    for (const d of others) expect(request).not.toContain(`${d.date.month}月${d.date.day}日（周`)
  })
  it('bars a day that clashes the 日支 from the better ones', () => {
    // 癸未日柱: an 丑 day clashes 未
    const chou = r.days.find((d) => d.ganzhi[1] === '丑')!
    expect(chou.eligible).toBe(false)
    expect(chou.excluded).toMatch(/冲日支未|天克地冲/)
  })
  it('leaves the days already over out, and says so', () => {
    const p = pickDays({ from: ymd(2026, 12, 1), to: ymd(2026, 12, 10) }, { chart: A, today: TODAY })
    expect(p.skipped).toBe(4)
    expect(p.days[0].date).toEqual(TODAY)
    expect(p.days.every((d) => d.date.day >= 5)).toBe(true)
    expect(pickDaysText(p)).toContain('已经过去的 4 天不列')
    const past = pickDays({ from: ymd(2026, 11, 1), to: ymd(2026, 11, 10) }, { today: TODAY })
    expect(past.problem).toBe('past')
    expect(past.days).toEqual([])
  })
  it('will not rank more than a month', () => {
    const long = pickDays({ from: TODAY, to: ymd(2027, 1, 20) }, { today: TODAY })
    expect(long.problem).toBe('long')
    expect(pickDaysText(long)).toContain(`超过 ${MAX_RANGE_DAYS} 天`)
  })
  it('picks by the 黄历 alone with no chart', () => {
    const p = pickDays(range, { today: TODAY })
    expect(p.withChart).toBe(false)
    expect(pickDaysText(p)).toContain('只按黄历挑')
    for (const d of p.best) expect(d.reasons.join()).not.toMatch(/流日/)
  })
})

describe('择日: checking the answer', () => {
  const r = pickDays({ from: TODAY, to: ymd(2026, 12, 13), matter: '签约' }, { chart: A, today: TODAY })
  const [b1, b2] = r.best.map((d) => `${d.date.month}月${d.date.day}日`)
  const a1 = `${r.avoid[0].date.month}月${r.avoid[0].date.day}日`
  const other = r.days.find((d) => !r.best.includes(d) && !r.avoid.includes(d) && d.date.day !== 13 && d.date.day !== 5)!
  const o = `${other.date.month}月${other.date.day}日`
  it('passes the program days, and the range named', () => {
    expect(checkPickedDays(`${pickLead(r)}这周（12月5日到13日）里${b1}最稳。`, r).score).toBe(1)
  })
  it('fails a day the program did not pick, or one to avoid called good', () => {
    expect(checkPickedDays(`结论：较好的是 ${b1}、${o}；要避开 ${a1}。`, r).score).toBe(0)
    expect(checkPickedDays(`结论：较好的是 ${b1}、${a1}；要避开 ${b2}。`, r).score).toBe(0)
    expect(checkPickedDays(`${pickLead(r)}另外 ${o} 也可以。`, r).plain?.text).toContain('不在程序挑出的那几天里')
    expect(checkPickedDays(`${b1}最好。`, r).detail).toContain('结论：')
  })
  it('reads 号, a day alone and English dates', () => {
    expect(datesIn('12月8号和10日，Dec 11').map((d) => d.key)).toEqual(['12-8', '12-10', '12-11'])
  })
  it('the web check adds the usual ones', () => {
    const pa = pickAskFor({ kind: 'range', from: TODAY, to: ymd(2026, 12, 13), matter: '签约' }, TODAY, '整体', '这周哪天适合签合同', { bazi: A, schools: DEFAULT_SCHOOLS })
    expect(pa.check(`${pickLead(pa.result)}喜用神是火。`).passed).toBe(false)
    expect(pa.check(`${pickLead(pa.result)}那几天对你比较稳。`).passed).toBe(true)
  })
})

describe('核对: 喜用 and its plain words', () => {
  const favor = { like: ['金', '水'], avoid: ['木', '火'] }
  it('stops at a time or a turn, not taking the 流年 for the 喜用', () => {
    expect(favoredIn('喜用神金水的你，今年遇丙午火旺').map((x) => x.element)).toEqual(['金', '水'])
    expect(favoredIn('喜用神金水的你今年遇丙午火旺').map((x) => x.element)).toEqual(['金', '水'])
    expect(favoredIn('喜用是金水但流年丙午火旺').map((x) => x.element)).toEqual(['金', '水'])
    expect(favoredIn('你的喜用神为金、水，大运走木火').map((x) => x.element)).toEqual(['金', '水'])
    expect(checkFavor('喜用神金水的你，今年遇丙午火旺，压力偏大。', favor).score).toBe(1)
  })
  it('still catches a 忌 called 喜用, in words a reader follows', () => {
    const c = checkFavor('用神取火，调候为先。', favor)
    expect(c.score).toBe(0)
    expect(c.plain).toEqual({ text: 'AI 的说法和程序算的喜忌对不上（程序算{el}是忌）', vars: { el: '火' }, rerun: true })
  })
})

describe('神煞、空亡: references, never scored', () => {
  it('cites the 方面 its 神煞 in the layer, marked as a reference', () => {
    const career = baziSteps(A, { kind: 'day', year: 2026, month: 12, day: 9 }, '事业')
    const plainDay = baziSteps(A, { kind: 'day', year: 2026, month: 12, day: 9 }, '整体')
    const day = career.layers.at(-1)!
    expect(day.because.map((b) => b.text)).toContain(`${REFERENCE}：流日丁巳逢天乙贵人、驿马`)
    // not scored: the same score with or without them
    expect(day.score).toBe(plainDay.layers.at(-1)!.score)
    expect(plainDay.layers.at(-1)!.because.some((b) => b.text.includes('贵人'))).toBe(false)
  })
  it('cites a branch in the day pillar its 空亡', () => {
    // 癸未日柱 空亡 申酉: a 酉 day
    const s = baziSteps(A, { kind: 'day', year: 2026, month: 12, day: 13 }, '整体')
    expect(baziStepsText(s)).toContain(`${REFERENCE}：流日地支酉落在日柱空亡（申酉）`)
  })
  it('fails an answer that lets a 神煞 turn the 方向', () => {
    const basis = `⑤ 流日 丁巳（12月9日）：阻力。天干丁火财为忌（−）；${REFERENCE}：流日丁巳逢天乙贵人、驿马。`
    expect(checkShensha(basis, '方向：阻力。这天有天乙贵人相助，所以签约会很顺利。', '方向：阻力').score).toBe(0)
    expect(checkShensha(basis, '方向：阻力。虽然逢天乙贵人，但整体仍是阻力。', '方向：阻力').score).toBe(1)
    expect(checkShensha('没有参考', '有贵人，顺利', '方向：阻力').score).toBeNull()
    const v = verifyLayer(basis, '方向：阻力。有天乙贵人相助，这一天会顺利。\n\n小结：小心。', { lead: '方向：阻力' })
    expect(v.problems.map((p) => p.id)).toContain('S')
  })
})
