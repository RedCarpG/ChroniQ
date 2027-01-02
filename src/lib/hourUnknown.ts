// A birth whose 时辰 is not known: what holds whatever the hour, found by trying every 时辰 of the day,
// rather than from a made-up noon.
import { buildStarChart, type Aspect, type StarChart, type StarPlace, type StarSettings } from './astrology'
import { ELEMENTS, type BaziChart, type BaziInput, type ElementName } from './bazi'

/** The middle of each 时辰 by the clock, 子 first (the early one: the day's own) */
export const HOUR_BRANCHES = [...'子丑寅卯辰巳午未申酉戌亥']
export const hourInput = (input: BaziInput, i: number): BaziInput => ({ ...input, hour: i * 2, minute: 0, trueSolar: undefined, hourUnknown: undefined, hourGuess: HOUR_BRANCHES[i] })
export const everyHour = (input: BaziInput): BaziInput[] => HOUR_BRANCHES.map((_, i) => hourInput(input, i))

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
    lunarText: chart.lunarText.replace(/ \S+时$/, ''),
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

/** 星盘 without the hour: the bodies at noon, no 上升, 天顶 or houses, only the aspects in force all day, and how far the Moon goes */
export function starChartOfDay(input: BaziInput, place: StarPlace, settings: StarSettings): StarChart {
  const at = (hour: number, minute: number) => buildStarChart({ ...input, hour, minute }, place, settings)
  const [from, noon, to] = [at(0, 0), at(12, 0), at(23, 59)]
  const moon = (c: StarChart) => c.points.find((p) => p.key === 'moon')!.lon
  const angle = (k: string) => k === 'asc' || k === 'mc'
  return {
    ...noon,
    points: noon.points.filter((p) => !angle(p.key)),
    aspects: noon.aspects.filter((a) => !angle(a.a.key) && !angle(a.b.key) && from.aspects.some(sameAspect(a)) && to.aspects.some(sameAspect(a))),
    asc: 0,
    mc: NaN,
    cusps: [],
    moonRange: [moon(from), moon(to)],
  }
}
