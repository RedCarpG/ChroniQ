import { expect, it } from 'vitest'
import { baziPrompt, qizhengPrompt, starPrompt } from '../../ai/prompts'
import { composite, synastry, transits } from '../astrology'
import { buildBazi, type BaziInput } from '../bazi'
import { hourPillarsOf } from '../baziBasis'
import { baziSteps, baziStepsText } from '../baziSteps'
import { birthNotes, jieTurn } from '../birth'
import { starReading } from '../chartReadings'
import { computeWesternYear } from '../chartWestern'
import { everyHour, natalChart, skyHour } from '../hourUnknown'
import { buildLifeTimeline } from '../lifeTimeline'
import { DEFAULT_PLACE } from '../place'
import { buildQizheng } from '../qizheng'
import { DEFAULT_QIZHENG_SCHOOLS } from '../qizhengSchools'
import { chartsBackup, mergeCharts, readBackup, sameInput, toBaziInput } from '../savedCharts'
import { DEFAULT_SCHOOLS } from '../schools'
import { parseShareHash, shareHash } from '../shareLink'
import { DEFAULT_STAR_SETTINGS } from '../starPrefs'
import { DEFAULT_ZIWEI_SCHOOLS } from '../ziweiSchools'

const birth: BaziInput = { year: 1990, month: 5, day: 17, hour: 12, minute: 0, gender: 1, place: DEFAULT_PLACE, hourUnknown: true }
const star = (input: BaziInput) => natalChart(input, DEFAULT_PLACE, DEFAULT_STAR_SETTINGS)

it('casts three pillars, and nothing that goes by the hour', () => {
  const c = buildBazi(birth)
  const noon = buildBazi({ ...birth, hourUnknown: undefined })
  expect(c.pillars.map((p) => p.label)).toEqual(['年柱', '月柱', '日柱'])
  expect(c.pillars).toEqual(noon.pillars.slice(0, 3))
  expect(Object.values(c.elementCount).reduce((a, b) => a + b)).toBe(6)
  expect(c.relations.some((r) => r.members.includes('时'))).toBe(false)
  expect(c.solarText).toBe('1990年5月17日 时辰不详')
  expect(c.lunarText).not.toMatch(/时/)
})

it('supposes each stretch of the day, the 晚子时 too, as known births', () => {
  const all = everyHour(birth)
  expect(all.map((i) => i.hour)).toEqual([0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 23])
  expect(all.every((i) => !i.hourUnknown)).toBe(true)
  // the twelve 时柱 by rule are those the calendar gives
  expect(hourPillarsOf(buildBazi(birth).dayMaster.char)).toEqual(all.slice(0, 12).map((i) => buildBazi(i)).map((c) => c.pillars[3].stem.char + c.pillars[3].branch.char))
})

it('finds the 节 a birth may be on either side of', () => {
  expect(jieTurn(birth)).toBeNull()
  // 立夏 1990: 5 May or 6 May in Beijing
  const turn = [5, 6].map((day) => jieTurn({ ...birth, day })).find(Boolean)!
  expect(turn.name).toBe('立夏')
  expect([turn.before, turn.after].map((ps) => ps.map((p) => p.ganzhi))).toEqual([['庚辰'], ['辛巳']])
  expect(jieTurn({ ...birth, month: 2, day: 4 })!.before.map((p) => p.label)).toEqual(['年柱', '月柱'])
  expect(birthNotes(birth).map((n) => n.kind)).toEqual(['noHour'])
})

it('draws a 星盘 without angles or houses, and says how far the Moon goes', () => {
  const c = star(birth)
  expect(c.points.some((p) => p.key === 'asc' || p.key === 'mc' || p.house > 0)).toBe(false)
  expect(c.cusps).toEqual([])
  const travel = (c.moonRange![1] - c.moonRange![0] + 360) % 360
  expect(travel).toBeGreaterThan(11)
  expect(travel).toBeLessThan(16)
  // Every aspect listed holds at any hour
  for (const i of everyHour(birth)) {
    const then = star(i).aspects.map((a) => `${a.a.key} ${a.type.key} ${a.b.key}`)
    expect(then).toEqual(expect.arrayContaining(c.aspects.map((a) => `${a.a.key} ${a.type.key} ${a.b.key}`)))
  }
})

it('lays nothing over the Moon or the angles it does not know', () => {
  const c = star(birth)
  const known = star({ ...birth, year: 1992, hourUnknown: undefined })
  expect(transits(c, new Date('2027-01-02T00:00:00Z'), DEFAULT_STAR_SETTINGS).aspects.some((a) => ['moon', 'asc', 'mc'].includes(a.b.key))).toBe(false)
  const syn = synastry(known, c)
  expect(syn.aspects.some((a) => ['moon', 'asc', 'mc'].includes(a.a.key))).toBe(false)
  expect(syn.points.every((p) => p.house > 0)).toBe(true)
  expect(syn.inPartnerHouses).toEqual([])
  expect(composite(known, known, DEFAULT_STAR_SETTINGS).cusps).toHaveLength(12)
  const days = [...computeWesternYear({ id: 'a', name: 'a', input: birth }, 2027).values()].flat()
  expect(days.some((d) => d.kind === 'solarReturn')).toBe(true)
  expect(days.every((d) => d.kind !== 'transit' || d.point === 'sun')).toBe(true)
})

it('leaves a Moon that changes sign out of the count', () => {
  const r = starReading(star({ ...birth, day: 16 }))
  expect(r.moonSigns).toEqual([9, 10])
  expect(r.crowded).toEqual([])
  expect(starReading(star({ ...birth, hourUnknown: undefined })).moonSigns).toEqual([])
})

it('has no 大限 on the timeline', () => {
  const line = buildLifeTimeline(birth, DEFAULT_SCHOOLS, DEFAULT_ZIWEI_SCHOOLS)
  expect(line.ziwei).toEqual([])
  expect(line.bazi.length).toBeGreaterThan(5)
})

it('keeps the birth unknown through storage, a backup and a link, and older readers still get a birth', () => {
  expect(toBaziInput({ ...birth, hour: 9, trueSolar: true })).toEqual(birth)
  const text = chartsBackup([{ id: '1', name: '甲', input: birth }])
  expect(readBackup(text)).toEqual([{ name: '甲', input: birth }])
  // what a version that knows nothing of it reads: a plain birth at noon
  expect(JSON.parse(text).charts[0].input).toMatchObject({ year: 1990, hour: 12, minute: 0, gender: 1 })
  expect(JSON.parse(text).version).toBe(1)
  // a birth really at noon is another chart
  const noon = { ...birth, hourUnknown: undefined }
  expect(sameInput(birth, noon)).toBe(false)
  expect(mergeCharts([{ id: '1', name: '甲', input: birth }], [{ name: '乙', input: noon }]).added).toBe(1)
  expect(parseShareHash(shareHash({ tab: 'ziwei', input: birth }))).toEqual({ tab: 'ziwei', input: birth })
  expect(shareHash({ tab: 'ziwei', input: birth })).toContain('T12%3A00')
  expect(parseShareHash('#t=bazi&d=1990-05-17T12:00&g=m')!.input.hourUnknown).toBeUndefined()
})

it('draws keepsakes of the sky at nine that evening', () => {
  expect(skyHour(birth).hour).toBe(21)
  expect(skyHour({ ...birth, hour: 3, hourUnknown: undefined }).hour).toBe(3)
})

it('tells the AI what is not known, and gives it nothing that goes by the hour', () => {
  const now = new Date(2027, 0, 2)
  const bazi = baziPrompt(buildBazi(birth), DEFAULT_SCHOOLS, now)
  expect(bazi).toContain('三柱（出生时辰不详')
  expect(bazi).not.toMatch(/时柱 [甲-癸]|12:00|四柱：/)
  const steps = baziSteps(buildBazi(birth), { kind: 'natal' }, '整体', DEFAULT_SCHOOLS, now)
  expect(steps.hourUnknown!.sameSide).toBeGreaterThan(0)
  expect(steps.hourUnknown!.sameSide).toBeLessThan(12)
  expect(baziStepsText(steps)).toMatch(/十二个时辰里有 \d+ 个落在同一边/)
  expect(baziSteps(buildBazi({ ...birth, hourUnknown: undefined }), { kind: 'natal' }).hourUnknown).toBeUndefined()
  const chart = starPrompt(star(birth), DEFAULT_STAR_SETTINGS)
  expect(chart).not.toMatch(/第\d+宫|宫头|上升 |NaN|12:00/)
  const qz = qizhengPrompt(buildQizheng(birth, DEFAULT_QIZHENG_SCHOOLS), DEFAULT_QIZHENG_SCHOOLS, now)
  expect(qz).not.toMatch(/落(?:命宫|..宫)|守命|当前大限|12:00/)
})
