import type { SolarDay } from 'tyme4ts'
import { buildDayDetail } from '../lib/calendar'
import { useT, useTerm } from '../settingsContext'

/** How many of the 宜 and 忌 are shown before the count of the rest */
const SHOWN = 3

/**
 * The day just picked in a few words, at the foot of the window: on a phone the day panel is below the
 * grid, off the screen, and a tap would seem to do nothing. The words go to the panel; ✕ puts it away.
 */
export function DayPeek({ day, onMore, onClose }: { day: SolarDay; onMore: () => void; onClose: () => void }) {
  const t = useT()
  const term = useTerm()
  const d = buildDayDetail(day)
  const line = (title: string, kind: string, items: string[]) => (
    <span className="day-peek-line">
      <b className={kind}>{term(title)}</b>
      <span className="day-peek-items"> {items.slice(0, SHOWN).map(term).join(' ') || '—'}</span>
      {items.length > SHOWN && <span className="muted"> +{items.length - SHOWN}</span>}
    </span>
  )
  return (
    <div className="day-peek">
      <button type="button" className="day-peek-more" onClick={onMore}>
        <span className="day-peek-num">{day.getDay()}</span>
        <span className="day-peek-lines" role="status">
          {line('宜', 'good', d.recommends)}
          {line('忌', 'bad', d.avoids)}
        </span>
        <span className="day-peek-go">{t('详情 ↓')}</span>
      </button>
      <button type="button" className="ghost day-peek-close" aria-label={t('关闭')} onClick={onClose}>
        ✕
      </button>
    </div>
  )
}
