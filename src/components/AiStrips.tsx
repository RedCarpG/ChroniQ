// What the program worked out about a stretch of time, drawn before (or beside) what the AI writes:
// the twelve 流月 of a year as a strip in their 方向's tones, and the days of a 择日 as a calendar with
// the better days and those to avoid marked. Tapping a month or a day shows the program's reasons.
import { useState } from 'react'
import type { MonthRank } from '../lib/baziSteps'
import type { DayPick, PickResult, Ymd } from '../lib/pickDays'
import { basisText } from '../i18n'
import { useSettings, useT } from '../settingsContext'
import { ChartLink, Tone, toneClass, type ChartFollow } from './AiSteps'
import { goToOfMonth } from '../lib/chartTime'

/** The month (公历) a 流月 is read as: the one its first day is in (流月 start between the 4th and 8th) */
export function monthOf(year: number, m: MonthRank): { year: number; month: number } {
  const i = Number(m.period.slice(-2))
  const month = Number(/^(\d+)月/.exec(m.start)?.[1])
  // the twelfth 流月 (丑) starts in January of the next year
  return { year: i === 12 ? year + 1 : year, month }
}

/** The chip that reads it again for another time or 方面: a space before a number, as in 「换成 2026 年 12 月看」 */
export function readInstead(what: string, t: ReturnType<typeof useT>): string {
  return /^\d/.test(what) ? t('换成 {what}看', { what }) : t('换成{what}看', { what })
}

/** A 流月's first day, in the page's language */
function startOf(m: MonthRank, t: ReturnType<typeof useT>): string {
  const [, mo, d] = /^(\d+)月(\d+)日/.exec(m.start) ?? []
  return mo ? t('{month}月{day}日', { month: mo, day: d }) : m.start
}

/** A year's twelve 流月 in order: past ones grey, the one today is in outlined; tap one for its reasons */
export function MonthStrip({
  year,
  months,
  onMonth,
  follow,
}: {
  year: number
  months: MonthRank[]
  onMonth?: (m: { year: number; month: number }) => void
  /** The chart page beside: 「左边看这个月」 shows the month there without reading it again */
  follow?: ChartFollow
}) {
  const t = useT()
  const { language } = useSettings()
  const inOrder = [...months].sort((a, b) => a.period.localeCompare(b.period))
  const [open, setOpen] = useState<string | null>(null)
  const m = inOrder.find((x) => x.period === open)
  return (
    <section className="ai-strip" aria-label={t('十二个流月')}>
      <div className="ai-strip-head">
        <span className="ai-strip-title">{t('十二个流月')}</span>
        <span className="muted ai-strip-note">{t('点一个月看程序的理由')}</span>
      </div>
      <div className="ai-months" role="group">
        {inOrder.map((x) => (
          <button
            key={x.period}
            type="button"
            className={`ai-month ${x.when === 'past' ? 'past' : toneClass(x.verdict)}${x.when === 'current' ? ' current' : ''}${open === x.period ? ' on' : ''}`}
            aria-pressed={open === x.period}
            aria-label={`${x.ganzhi} ${t('{month}月', { month: monthOf(year, x).month })} ${t(x.verdict)}${x.when === 'past' ? ` · ${t('已过')}` : x.when === 'current' ? ` · ${t('本月')}` : ''}`}
            onClick={() => setOpen(open === x.period ? null : x.period)}
          >
            <span className="gz">{x.ganzhi}</span>
            <span className="mo">{t('{month}月', { month: monthOf(year, x).month })}</span>
          </button>
        ))}
      </div>
      {m && (
        <div className="ai-strip-detail">
          <div className="ai-strip-detail-head">
            <b>{t('{ganzhi}月', { ganzhi: m.ganzhi })}</b>
            <span className="muted">{t('{start}起', { start: startOf(m, t) })}</span>
            <Tone verdict={m.verdict} />
            {m.when === 'past' && <span className="muted">{t('已过')}</span>}
            {m.when === 'current' && <span className="muted">{t('本月')}</span>}
          </div>
          <p>{basisText(language, m.because)}</p>
          {(follow || (onMonth && m.when !== 'past')) && (
            <div className="ai-strip-actions">
              {onMonth && m.when !== 'past' && (
                <button type="button" className="ai-chip" onClick={() => onMonth(monthOf(year, m))}>
                  {readInstead(t('{year} 年 {month} 月', monthOf(year, m)), t)}
                </button>
              )}
              <ChartLink target={goToOfMonth(year, m)} follow={follow} what="month" />
            </div>
          )}
        </div>
      )}
    </section>
  )
}

const iso = (d: Ymd) => `${d.year}-${String(d.month).padStart(2, '0')}-${String(d.day).padStart(2, '0')}`

/** The days of a 择日 as a calendar: the better days and those to avoid marked, days over greyed;
 *  tap a day for the program's reasons */
export function PickCalendar({ pick, openDay }: { pick: PickResult; /** 「在日历里看这天 →」: the day in the calendar */ openDay?: (day: Ymd) => void }) {
  const t = useT()
  const [open, setOpen] = useState<string | null>(null)
  const best = new Set(pick.best.map((d) => iso(d.date)))
  const avoid = new Set(pick.avoid.map((d) => iso(d.date)))
  const byDate = new Map(pick.days.map((d) => [iso(d.date), d]))
  // every day asked, from the first to the last; those before `from` are over
  const first = new Date(pick.asked.from.year, pick.asked.from.month - 1, pick.asked.from.day)
  const last = new Date(pick.asked.to.year, pick.asked.to.month - 1, pick.asked.to.day)
  const cells: (Ymd | null)[] = Array.from({ length: (first.getDay() + 6) % 7 }, () => null)
  for (let d = new Date(first); d <= last; d.setDate(d.getDate() + 1)) cells.push({ year: d.getFullYear(), month: d.getMonth() + 1, day: d.getDate() })
  const day = open ? byDate.get(open) : undefined
  const mark = (k: string) => (best.has(k) ? 'best' : avoid.has(k) ? 'avoid' : '')
  return (
    <section className="ai-cal" aria-label={t('程序挑的日子')}>
      <div className="ai-strip-head">
        <span className="ai-strip-title">{t('程序挑的日子')}</span>
        <span className="ai-cal-key">
          <span className="ai-cal-dot best" aria-hidden="true">
            ○
          </span>
          {t('较好')}
          <span className="ai-cal-dot avoid" aria-hidden="true">
            ×
          </span>
          {t('要避开')}
        </span>
      </div>
      <div className="ai-cal-grid">
        {t('一 二 三 四 五 六 日')
          .split(' ')
          .map((w, i) => (
            <span key={i} className="wk">
              {w}
            </span>
          ))}
        {cells.map((c, i) => {
          if (!c) return <span key={`b${i}`} />
          const k = iso(c)
          const d = byDate.get(k)
          if (!d)
            return (
              <span key={k} className="ai-day past" title={t('已经过去')}>
                <span className="n">{c.day}</span>
              </span>
            )
          const mk = mark(k)
          return (
            <button
              key={k}
              type="button"
              className={`ai-day${mk ? ` ${mk} ${mk === 'best' ? 't-p2' : 't-n2'}` : ''}${open === k ? ' on' : ''}`}
              aria-pressed={open === k}
              aria-label={`${t('{month}月{day}日', { month: c.month, day: c.day })} ${d.ganzhi}${mk === 'best' ? ` · ${t('较好')}` : mk === 'avoid' ? ` · ${t('要避开')}` : ''}`}
              onClick={() => setOpen(open === k ? null : k)}
            >
              <span className="n">
                {c.day}
                {mk && (
                  <span className="mk" aria-hidden="true">
                    {mk === 'best' ? '○' : '×'}
                  </span>
                )}
              </span>
              <span className="gz">{d.ganzhi}</span>
            </button>
          )
        })}
      </div>
      {day && <DayDetail day={day} mark={mark(iso(day.date))} openDay={openDay} />}
    </section>
  )
}

function DayDetail({ day, mark, openDay }: { day: DayPick; mark: string; openDay?: (day: Ymd) => void }) {
  const t = useT()
  const { language } = useSettings()
  return (
    <div className="ai-strip-detail">
      <div className="ai-strip-detail-head">
        <b>{t('{month}月{day}日', { month: day.date.month, day: day.date.day })}</b>
        <span className="muted">{day.ganzhi}</span>
        {mark === 'best' && <span className="verdict-badge t-p2">{t('较好')}</span>}
        {mark === 'avoid' && <span className="verdict-badge t-n2">{t('要避开')}</span>}
        {day.verdict && <Tone verdict={day.verdict} />}
      </div>
      {day.reasons.length > 0 && (
        <ul>
          {day.reasons.map((r) => (
            <li key={r}>{basisText(language, r)}</li>
          ))}
        </ul>
      )}
      {day.excluded && <p className="muted">{basisText(language, day.excluded)}</p>}
      {/* another page, so only when pressed (docs/rfc/RFC-ai-date-sync.md §2.1) */}
      {openDay && (
        <div className="ai-strip-actions">
          <button type="button" className="ghost ai-chart-link" onClick={() => openDay(day.date)}>
            {t('在日历里看这天 →')}
          </button>
        </div>
      )}
    </div>
  )
}
