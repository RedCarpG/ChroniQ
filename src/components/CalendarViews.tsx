import type { SolarDay } from 'tyme4ts'
import { WEEKDAYS_EN, enMonth, sameDay, weekTitles, type DayCell, type MiniMonth, type WeekDay, type WeekStart } from '../lib/calendar'
import type { ChartDay } from '../lib/chartDays'
import type { SkyEvent } from '../lib/skyEvents'
import { moonOf, type MoonDay } from '../lib/moon'
import { MoonGlyph } from './MoonGlyph'
import { offTags, type RegionDay, type TaggedRegionDay } from '../lib/regionHolidays'
import { useSettings, useT, useTerm } from '../settingsContext'

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'] // tyme4ts index: 0 = Sunday

/**
 * The class for a day's background, by what kind of day it is, strongest
 * first: China's 休, another country's day off, China's 班, a Chinese
 * festival, a saved chart's date (other than the every-twelve-days 冲).
 */
export function dayTone(d: DayCell, region: TaggedRegionDay[], mine: ChartDay[]): string | false {
  if (d.holiday === '休') return 'tone-off'
  if (region.some((x) => x.kind === 'public')) return 'tone-region'
  if (d.holiday === '班') return 'tone-work'
  if (d.festival) return 'tone-festival'
  if (mine.some((x) => x.kind !== 'pillar')) return 'tone-mine'
  return false
}
const PREVIEW = 4 // 宜忌 items shown per day

/** How many 宜忌 items the preview leaves out, so that a cut list does not read as the whole one */
const More = ({ n }: { n: number }) => (n > 0 ? <span className="wd-more"> +{n}</span> : null)

/** Seven day cards with 建除 and a short 宜忌 preview. */
export function WeekView({
  days,
  selected,
  onSelect,
  showGanzhi,
  moonText,
  regionOf,
  chartDaysOf,
  chartText,
  skyOf,
  skyName,
}: {
  days: WeekDay[]
  selected: SolarDay
  onSelect: (day: SolarDay) => void
  showGanzhi: boolean
  /** With 月相 shown: a day's Moon in words */
  moonText?: (m: MoonDay) => string
  /** The chosen countries' days on a date */
  regionOf: (day: SolarDay) => TaggedRegionDay[]
  /** The saved charts' dates on a day, and their wording */
  chartDaysOf: (day: SolarDay, ganzhi: string) => ChartDay[]
  chartText: (d: ChartDay) => string
  /** 天象预告: the events on a day, and their names */
  skyOf: (day: SolarDay) => SkyEvent[]
  skyName: (e: SkyEvent) => string
}) {
  const term = useTerm()
  const t = useT()
  const en = useSettings().language === 'en'
  return (
    <div className="week-view">
      {days.map((d) => {
        const rd = regionOf(d.solar)
        const mine = chartDaysOf(d.solar, d.ganzhi)
        return (
        <button
          key={d.key}
          type="button"
          className={[
            'week-day',
            dayTone(d, rd, mine),
            d.isToday && 'today',
            d.isWeekend && 'weekend',
            sameDay(d.solar, selected) && 'selected',
          ]
            .filter(Boolean)
            .join(' ')}
          data-sound="shang"
          onClick={() => onSelect(d.solar)}
        >
          <span className="wd-head">
            {moonText && <MoonGlyph moon={moonOf(d.solar)} title={moonText(moonOf(d.solar))} />}
            <span className="wd-name">
              {en ? WEEKDAYS_EN[d.solar.getWeek().getIndex()] : `周${WEEKDAYS[d.solar.getWeek().getIndex()]}`}
            </span>
            {d.holiday && <span className={`badge ${d.holiday === '休' ? 'off' : 'work'}`}>{t(d.holiday)}</span>}
            {offTags(rd).length > 0 && (
              <span className={`badge region${offTags(rd).every((x) => x.partial) ? ' partial' : ''}`}>
                {offTags(rd).map((x) => x.tag).join(' ')}
              </span>
            )}
          </span>
          <span className="num">{d.day}</span>
          <span className={`sub ${d.subKind}`}>{term(d.sub)}</span>
          {rd.length > 0 && <span className="sub region">{rd.map((x) => (en ? x.en : x.name)).join(' · ')}</span>}
          {skyOf(d.solar).map((e) => (
            <span key={e.id} className="sky-line">
              ✦ {skyName(e)}
            </span>
          ))}
          {mine.map((x, i) => (
            <span key={i} className="mine-line">
              {chartText(x)}
            </span>
          ))}
          {showGanzhi && <span className="gz">{d.ganzhi}</span>}
          <span className="wd-duty">{term(d.duty)}日</span>
          <span className="wd-list">
            <b className="good">{term('宜')}</b>
            {d.recommends.slice(0, PREVIEW).map(term).join(' ') || '—'}
            <More n={d.recommends.length - PREVIEW} />
          </span>
          <span className="wd-list">
            <b className="bad">{term('忌')}</b>
            {d.avoids.slice(0, PREVIEW).map(term).join(' ') || '—'}
            <More n={d.avoids.length - PREVIEW} />
          </span>
        </button>
        )
      })}
    </div>
  )
}

/** Twelve mini months; 节气 and festivals are coloured and listed per month. */
export function YearView({
  months,
  weekStart,
  selected,
  onSelect,
  regionOf,
  chartDaysOf,
  chartText,
  skyOf,
  skyName,
  onOpenMonth,
}: {
  months: MiniMonth[]
  weekStart: WeekStart
  selected: SolarDay
  onSelect: (day: SolarDay) => void
  regionOf: (day: SolarDay) => TaggedRegionDay[]
  chartDaysOf: (day: SolarDay, ganzhi: string) => ChartDay[]
  chartText: (d: ChartDay) => string
  skyOf: (day: SolarDay) => SkyEvent[]
  skyName: (e: SkyEvent) => string
  onOpenMonth: (month: number) => void
}) {
  const term = useTerm()
  const t = useT()
  const en = useSettings().language === 'en'
  const regionName = (x: RegionDay) => (en ? x.en : x.name)
  const titles = weekTitles(weekStart)
  return (
    <div className="year-view">
      {months.map((m) => {
        // 冲 days come every twelve days per chart: outlined in the grid, but left out of the list
        const listed = (d: (typeof m.days)[number]) => chartDaysOf(d.solar, d.ganzhi).filter((x) => x.kind !== 'pillar')
        const marks = m.days.filter((d) => d.termName || d.festival || regionOf(d.solar).length > 0 || listed(d).length > 0 || skyOf(d.solar).length > 0)
        return (
          <section key={m.month} className="mini-month">
            <button type="button" className="mini-title" onClick={() => onOpenMonth(m.month)}>
              {en ? enMonth(m.month) : `${m.month}月`}
            </button>
            <div className="mini-grid mini-head">
              {titles.map((w) => (
                <span key={w.index} className={w.weekend ? 'weekend' : undefined}>
                  {en ? WEEKDAYS_EN[w.index].slice(0, 2) : w.name}
                </span>
              ))}
            </div>
            <div className="mini-grid">
              {Array.from({ length: m.lead }, (_, i) => (
                <span key={`lead-${i}`} />
              ))}
              {m.days.map((d) => (
                <button
                  key={d.key}
                  type="button"
                  title={[term(d.sub), d.ganzhi, ...regionOf(d.solar).map(regionName)].join(' ')}
                  className={[
                    'mini-day',
                    d.isWeekend && 'weekend',
                    d.holiday === '休' && 'off',
                    d.holiday === '班' && 'work',
                    d.termName && 'term',
                    d.festival && 'festival',
                    regionOf(d.solar).some((x) => x.kind === 'public') && 'region-off',
                    chartDaysOf(d.solar, d.ganzhi).length > 0 && 'mine',
                    skyOf(d.solar).length > 0 && 'sky',
                    d.isToday && 'today',
                    sameDay(d.solar, selected) && 'selected',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  data-sound="shang"
                  onClick={() => onSelect(d.solar)}
                >
                  {d.day}
                </button>
              ))}
            </div>
            {marks.length > 0 && (
              <ul className="mini-marks">
                {marks.map((d) => {
                  // 清明 + 清明节, 冬至 + 冬至节: show the festival only
                  const showTerm = d.termName && !d.festival?.startsWith(d.termName)
                  const rd = regionOf(d.solar)
                  const mine = listed(d)
                  const stars = skyOf(d.solar)
                  return (
                    <li key={d.key}>
                      <span className="muted">{t('{day}日', { day: d.day })}</span>{' '}
                      {showTerm && <span className="term">{term(d.termName!)}</span>}
                      {showTerm && d.festival && ' · '}
                      {d.festival && <span className="festival">{term(d.festival)}</span>}
                      {(showTerm || d.festival) && rd.length > 0 && ' · '}
                      {rd.length > 0 && <span className="region">{rd.map(regionName).join(' · ')}</span>}
                      {(showTerm || d.festival || rd.length > 0) && mine.length > 0 && ' · '}
                      {mine.length > 0 && <span className="mine">{mine.map(chartText).join(' · ')}</span>}
                      {(showTerm || d.festival || rd.length > 0 || mine.length > 0) && stars.length > 0 && ' · '}
                      {stars.length > 0 && <span className="sky">{stars.map(skyName).join(' · ')}</span>}
                    </li>
                  )
                })}
              </ul>
            )}
          </section>
        )
      })}
    </div>
  )
}
