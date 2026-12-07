// The 解读 drawer's first card on both 问事 pages: which words to read and why, by 朱熹's rule, offline
import { KAOBIANZHAN_SOURCE, reading, type Cast } from '../../lib/oracle/yijing'
import { useT } from '../../settingsContext'
import { useRuleSays } from './readingWords'

/** In the 解读 drawer, above AI 解读: which words to read and why, by the rule, offline */
export function ReadingCard({ cast }: { cast: Cast }) {
  const t = useT()
  const r = reading(cast)
  const says = useRuleSays()
  return (
    <section className="card chart-reading">
      <h3 className="section-title">{t('读卦规则')}</h3>
      <p>{says(cast)}</p>
      <blockquote className="oracle-quote" data-no-hant>
        {r.quote}
      </blockquote>
      <p className="muted">
        {t('出处：{source}', { source: KAOBIANZHAN_SOURCE })}
        {r.grade === 'B' && ` ${t('原文只说「前十卦主贞，后十卦主悔」；按朱熹卦变图，前十卦正是变爻含初爻的那十个。')}`}
      </p>
    </section>
  )
}
