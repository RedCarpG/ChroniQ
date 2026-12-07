// 简洁 / 详细 for the charts (八字, 紫微, 星盘): one choice for all three, kept in this browser, as
// those who want the 神煞, the 杂曜 or every aspect usually want them on every chart.
import { useState } from 'react'
import { useT } from '../settingsContext'
import { useStoredFlag } from './useStoredFlag'

const CHART_FULL_KEY = 'chroniq-chart-full'

/** 详细 opened for a while, not kept (the 解读 showing a time on the chart from 简洁): see useChartFull */
export interface TempFull {
  on: boolean
  set: (on: boolean) => void
}

/**
 * Whether the charts show everything (详细), and the switch between that and 简洁. 详细 can also be
 * opened for a while without being kept (`temp`, docs/rfc/RFC-ai-date-sync.md §4.3): the switch then
 * shows 详细, and a press on it is the reader's own choice again, kept as usual.
 */
export function useChartFull(): [boolean, () => void, TempFull] {
  const [stored, toggleStored] = useStoredFlag(CHART_FULL_KEY, false)
  const [temp, setTemp] = useState(false)
  const toggle = () => {
    if (!temp) return toggleStored()
    // 详细 for a while, pressed back to 简洁: what is kept is 简洁 already
    setTemp(false)
    if (stored) toggleStored()
  }
  return [stored || temp, toggle, { on: temp && !stored, set: setTemp }]
}

export function ChartViewSwitch({ full, onToggle, className }: { full: boolean; onToggle: () => void; className?: string }) {
  const t = useT()
  return (
    <div className={['seg small chart-view', className].filter(Boolean).join(' ')} role="group" aria-label={t('显示内容')}>
      <button type="button" className={full ? undefined : 'on'} aria-pressed={!full} onClick={() => full && onToggle()} title={t('一幅图，几条要点')}>
        {/* a chart in a ring: the scene */}
        <svg className="cv-icon" viewBox="0 0 16 16" aria-hidden="true">
          <circle cx="8" cy="8" r="6.2" />
          <circle cx="8" cy="8" r="1.6" />
        </svg>
        {t('简洁')}
      </button>
      <button type="button" className={full ? 'on' : undefined} aria-pressed={full} onClick={() => full || onToggle()} title={t('完整的盘和所有表格')}>
        {/* rows: the tables */}
        <svg className="cv-icon" viewBox="0 0 16 16" aria-hidden="true">
          <path d="M2.5 4h11M2.5 8h11M2.5 12h11" />
        </svg>
        {t('详细')}
      </button>
    </div>
  )
}
