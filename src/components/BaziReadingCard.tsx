import { useMemo } from 'react'
import type { BaziChart } from '../lib/bazi'
import { baziYearOf } from '../ai/prompts'
import { DAY_MASTER_IMAGE, GROUP_NOTE, TEN_STAR_CAUTION, TEN_STAR_NOTE, baziReading } from '../lib/baziReading'
import { decadeVerdict } from '../lib/baziSteps'
import type { SchoolSettings } from '../lib/schools'
import { useT, useTerm } from '../settingsContext'
import { InfoTip } from './InfoTip'
import { ReadingSection } from './ReadingSection'

/** 白话解读: the chart read out in plain words, under the chart, how each was reached in its tip */
export function BaziReadingCard({ chart, schools, hours }: { chart: BaziChart; schools: SchoolSettings; /** The chart in each 时辰, when its own is not known */ hours?: BaziChart[] }) {
  const t = useT()
  const term = useTerm()
  const r = useMemo(() => {
    const now = new Date()
    return baziReading(chart, baziYearOf(now), now)
  }, [chart])
  // The decade is worded by the same 方向 the step reading below shows, so the two never disagree
  const decade = r.decade?.ganzhi
  const [against, unsure] = useMemo(() => {
    const all = (hours ?? [chart]).map((c) => !!decade && ['偏阻力', '阻力'].includes(decadeVerdict(c, decade, schools)))
    return [all.every(Boolean), all.some(Boolean) && !all.every(Boolean)]
  }, [chart, hours, decade, schools])
  const list = (items: string[]) => items.join(t('、'))
  // Without the 时辰, 旺衰 is said only where every 时辰 would say the same
  const bands = useMemo(() => [...new Set((hours ?? [chart]).map((c) => baziReading(c, baziYearOf(new Date())).band))], [chart, hours])
  const tendencies = useMemo(() => new Set((hours ?? [chart]).map((c) => baziReading(c, baziYearOf(new Date())).tendency)), [chart, hours])
  const tendency = bands.length === 1 ? t('日主{band}', { band: t(bands[0]) }) : tendencies.size > 1 ? t('旺衰要看时辰') : { strong: t('日主偏旺'), weak: t('日主偏弱'), balanced: t('比较平衡') }[[...tendencies][0]]
  return (
    <ReadingSection id="bazi-reading">
      <dl className="reading-list">
        <dt>{term('日主')}</dt>
        <dd>
          <strong>
            {r.dayMaster.char}
            {t(r.dayMaster.element)}
          </strong>{' '}
          {t(DAY_MASTER_IMAGE[r.dayMaster.char])}
        </dd>
        <dt>{t('五行')}</dt>
        <dd>
          <InfoTip
            label={
              <>
                {r.most.length > 1
                  ? t('{elements}最多（各 {count} 个）', { elements: list(r.most.map((m) => t(m.element))), count: r.most[0].count })
                  : t('{element}最多（{count} 个）', { element: t(r.most[0].element), count: r.most[0].count })}
                {r.missing.length > 0 ? t('，没有{elements}', { elements: list(r.missing.map((e) => t(e))) }) : t('，五行都有')}
              </>
            }
            title={t('五行')}
          >
            <span>{hours ? t('时辰不详，只数三柱的六个字，不算藏干。时柱或藏干里可能有这些五行，「缺」不等于不好。') : t('只数四柱的八个字，不算藏干。藏干里可能有这些五行，「缺」不等于不好。')}</span>
          </InfoTip>
        </dd>
        <dt>{term('根气')}</dt>
        <dd>
          <InfoTip
            label={
              r.roots.length > 0
                ? list(r.roots.map((root) => t('{pillar}{stem}（{qi}）', { pillar: term(root.pillar), stem: root.stem, qi: term(root.qi) })))
                : t('地支藏干里没有同类，日主无根')
            }
            title={term('根气')}
          >
            <span>{t('日主在地支藏干里的同类五行。本气的根最深，中气次之，余气最浅。')}</span>
          </InfoTip>
        </dd>
        <dt>{t('强弱')}</dt>
        <dd>
          <InfoTip
            label={
              <>
                {r.inSeason ? t('生在{element}月，得时令', { element: t(r.monthElement) }) : t('生在{element}月，不得时令', { element: t(r.monthElement) })}
                {t('；')}
                {tendency}
              </>
            }
            title={t('强弱')}
          >
            <span>
              {hours && t('时辰不详，只按三柱算：')}
              {t('生扶 {support}、克泄耗 {drain}，生扶占 {pct}%。', { support: r.support, drain: r.drain, pct: Math.round(r.ratio * 100) })}
            </span>
            <span className="muted">
              {t('算法：年、月、时干各 1 份，月支 3 份，日支 1.5 份，年、时支各 1 份；地支按藏干分，本气 0.6、中气 0.3、余气 0.1。生扶占 55% 以上身强，43% 以上偏强，37% 以上中和，28% 以上偏弱，再低是身弱。这是按规则的算法，没有考虑合化，各派判断不一。')}
            </span>
          </InfoTip>
        </dd>
        {r.groups.length > 0 && (
          <>
            <dt>{term('十神')}</dt>
            <dd>
              {r.groups.map((g) => (
                <span key={g.group} className="reading-line">
                  <InfoTip label={<strong>{term(g.group)}</strong>} title={term(g.group)} className="plain">
                    <span>{t(hours ? '在其余两个天干和三个地支的本气里出现 {count} 次，是分量最重的类别之一。' : '在其余三个天干和四个地支的本气里出现 {count} 次，是分量最重的类别之一。', { count: g.count })}</span>
                  </InfoTip>{' '}
                  {t(GROUP_NOTE[g.group])}
                </span>
              ))}
            </dd>
          </>
        )}
        {r.decade && (
          <>
            <dt>{term('大运')}</dt>
            <dd>
              <strong>{term(r.decade.ganzhi)}</strong> <span className="muted">{t('{from}–{to}', { from: r.decade.from, to: r.decade.to })}</span>
              {r.decade.tenStar && (
                <span className="reading-line">
                  {t('天干是{star}。', { star: term(r.decade.tenStar) })}
                  {t((against ? TEN_STAR_CAUTION : TEN_STAR_NOTE)[r.decade.tenStar])}{unsure && t('。顺不顺手，要看时辰')}
                </span>
              )}
            </dd>
          </>
        )}
      </dl>
    </ReadingSection>
  )
}
