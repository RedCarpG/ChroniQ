import type { ReactNode } from 'react'
import { useT } from '../settingsContext'
import { InfoTip } from './InfoTip'
import { useDrawerLead } from './RightDrawer'

/**
 * 白话解读's card: its title and what it says. In the 解读 drawer it folds to its title (by hand, or
 * by the AI card once a reading starts); elsewhere it is always open.
 */
export function ReadingSection({ id, children }: { id: string; children: ReactNode }) {
  const t = useT()
  const lead = useDrawerLead()
  const open = lead?.open ?? true
  return (
    <section className={`card chart-reading${open ? '' : ' folded'}`} id={id}>
      <div className="chart-reading-head">
        <h3 className="section-title" id={`${id}-title`}>
          <InfoTip label={t('白话解读')} title={t('白话解读')}>
            <span>{t('按固定规则从命盘生成，是常见的传统说法，不是预测，仅供参考。')}</span>
          </InfoTip>
        </h3>
        {lead && (
          <button type="button" className="ghost ai-fold" aria-expanded={open} aria-controls={`${id}-body`} onClick={() => lead.setOpen(!open)}>
            {open ? t('收起') : t('展开')}
          </button>
        )}
      </div>
      <div className="chart-reading-body" id={`${id}-body`} hidden={!open}>
        {children}
      </div>
    </section>
  )
}
