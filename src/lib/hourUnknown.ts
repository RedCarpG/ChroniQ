// A birth whose 时辰 is not known: what holds whatever the hour, found by trying every 时辰 of the day,
// rather than from a made-up noon.
import { buildStarChart, type Aspect, type StarChart, type StarPlace, type StarSettings } from './astrology'
import { ELEMENTS, type BaziChart, type BaziInput, type ElementName } from './bazi'

/** The 时辰 by their branches; a day by the clock has 子 at both its ends */
export const HOUR_BRANCHES = [...'子丑寅卯辰巳午未申酉戌亥']
/** The birth supposed in a 时辰, 0–11 at its middle (子 the early one, from midnight), 12 the 晚子时 from 23:00 */
export const hourInput = (input: BaziInput, i: number): BaziInput => ({
  ...input,
  hour: i === 12 ? 23 : i * 2,
  minute: i === 12 ? 30 : 0,
  trueSolar: undefined,
  hourUnknown: undefined,
  hourGuess: HOUR_BRANCHES[i % 12],
})
/** The thirteen stretches of a day by the clock: 早子时, 丑 … 亥, 晚子时 */
export const everyHour = (input: BaziInput): BaziInput[] => Array.from({ length: 13 }, (_, i) => hourInput(input, i))

/** A chart cast at noon, cut to the three pillars it has without its hour */
export function threePillars(chart: BaziChart): BaziChart {
  const pillars = chart.pillars.slice(0, 3)
  const elementCount = Object.fromEntries(ELEMENTS.map((e) => [e, 0])) as Record<ElementName, number>
  for (const p of pillars) {
    elementCount[p.stem.element]++
    elementCount[p.branch.element]++
  }
  return {
    ...chart,
    solarText: chart.solarText.replace(/ \d+:\d+$/, ' 时辰不详'),
    lunarText: chart.lunarText.replace(/ \S+时$/, ''),
    startText: `${chart.startText}（按中午估算）`,
    pillars,
    elementCount,
    relations: chart.relations.filter((r) => !r.members.includes('时')),
    ownSign: '',
    bodySign: '',
    lateZiHour: false,
    trueSolar: undefined,
    hourUnknown: true,
  }
}

const sameAspect = (a: Aspect) => (b: Aspect) => a.a.key === b.a.key && a.b.key === b.b.key && a.type.key === b.type.key

/** The moment a keepsake of the birth's sky (a poster, 观月) is drawn at: the birth's, or that evening when its hour is unknown */
export const skyHour = <T extends { hour: number; minute: number; hourUnknown?: boolean }>(input: T): T => (input.hourUnknown ? { ...input, hour: 21, minute: 0 } : input)

/** The 星盘 of a birth, whether its hour is known or not */
export const natalChart = (input: Wall, place: StarPlace, settings: StarSettings): StarChart =>
  input.hourUnknown ? starChartOfDay(input, place, settings) : buildStarChart(input, place, settings)
type Wall = Parameters<typeof buildStarChart>[0] & { hourUnknown?: boolean }

/** 星盘 without the hour: the bodies at noon, no 上升, 天顶 or houses, only the aspects in force all day, and how far the Moon goes */
export function starChartOfDay(input: Wall, place: StarPlace, settings: StarSettings): StarChart {
  const at = (hour: number, minute: number) => buildStarChart({ ...input, hour, minute }, place, settings)
  const [from, noon, to] = [at(0, 0), at(12, 0), at(23, 59)]
  const moon = (c: StarChart) => c.points.find((p) => p.key === 'moon')!.lon
  const angle = (k: string) => k === 'asc' || k === 'mc'
  return {
    ...noon,
    points: noon.points.filter((p) => !angle(p.key)).map((p) => ({ ...p, house: 0 })),
    aspects: noon.aspects.filter((a) => !angle(a.a.key) && !angle(a.b.key) && from.aspects.some(sameAspect(a)) && to.aspects.some(sameAspect(a))),
    asc: 0,
    mc: NaN,
    cusps: [],
    moonRange: [moon(from), moon(to)],
  }
}
