// 天书's 八字, the top of the chart. 简洁 is a scene, laid out as an old star plate is: the gold 罗盘
// (BaziDial) in the middle; the 日主 written down the right in columns (who it is, its image and the
// month it was born in, what the five elements come to); down the left, who was born and the moment of
// it (MomentNote); the four pillars at the foot on the left, the 刑冲合会 on the right. Only in 简洁:
// 详细 is the full table, without the scene.
// 起盘 (useCasting): a chart newly shown comes in a layer at a time — the 日主 alone (written stroke by
// stroke), then the month it was born in, then the four pillars, then the 刑冲合会 between them — a line
// under the dial saying each. On the dial, where today stands in the year (此刻).
import { useMemo, type ReactNode } from 'react'
// 站酷小薇, the scene's lettering (tianshu.css): slender and sharp, as 瘦金 is; only for 天书's 八字,
// and, cut by character ranges, only the characters shown are fetched
import '@fontsource/zcool-xiaowei/400.css'
// 马善政, a brush hand, for the scene's ink: the 日主 brushed faintly over the dial and the 《滴天髓》 note in the
// margin (decoration, kept faint, so it is never read as the chart); cut by character ranges as 站酷小薇 is
import '@fontsource/ma-shan-zheng/400.css'
import { SolarDay } from 'tyme4ts'
import type { BaziChart, ElementName } from '../lib/bazi'
import { baziYearOf } from '../ai/prompts'
import { baziReading, DAY_MASTER_IMAGE, GROUP_NOTE, TEN_STAR_CAUTION, TEN_STAR_NOTE } from '../lib/baziReading'
import { decadeVerdict } from '../lib/baziSteps'
import { DITIANSUI } from '../lib/ditiansui'
import { monthBuildOf } from '../lib/dipper'
import { hanNumber } from '../lib/hanNumber'
import type { SchoolSettings } from '../lib/schools'
import { useSettings, useT, useTerm } from '../settingsContext'
import { BaziDial } from './BaziDial'
import { CastLine } from './CastLine'
import { useCasting } from './useCasting'

const EL_VAR: Record<ElementName, string> = { 木: 'var(--wood)', 火: 'var(--fire)', 土: 'var(--earth)', 金: 'var(--metal)', 水: 'var(--water)' }

/** Where today stands in the year, for the dial: the 节 month's branch and how far into it, and the 节气 */
function today() {
  const now = new Date()
  const day = SolarDay.fromYmd(now.getFullYear(), now.getMonth() + 1, now.getDate())
  const month = monthBuildOf(day)
  const span = month.to.day.subtract(month.from.day)
  return { branch: month.name, into: span > 0 ? day.subtract(month.from.day) / span : 0, term: day.getTermDay().getSolarTerm().getName() }
}

export function BaziHero({ chart, schools, onMore, moment, place, cast: castOn = true }: { chart: BaziChart; schools: SchoolSettings; /** Opens the 解读 drawer */ onMore: () => void; moment?: ReactNode; place: string; /** 起盘 when shown (false: back from 详细 for a while, shown at once) */ cast?: boolean }) {
  const t = useT()
  const term = useTerm()
  const { language } = useSettings()
  const en = language === 'en'
  // Set down the page in columns, numbers are written out (an Arabic one would lie on its side)
  const num = (n: number) => (en ? String(n) : hanNumber(n))
  const gap = en ? ' · ' : '　'
  const reading = useMemo(() => baziReading(chart, baziYearOf(new Date())), [chart])
  const dm = chart.dayMaster
  const month = chart.pillars[1].branch.char
  const tendency = { strong: t('日主偏旺'), weak: t('日主偏弱'), balanced: t('比较平衡') }[reading.tendency]
  // In plain words, for a reader new to it: the same sentences as the 白话解读 in the drawer, the decade
  // worded by its 方向 as there
  const decade = reading.decade
  const against = useMemo(() => !!decade && ['偏阻力', '阻力'].includes(decadeVerdict(chart, decade.ganzhi, schools)), [chart, decade, schools])
  const after = (text: string) => t(text).split(/[：:]/)[1].trim()
  const nature = [after(DAY_MASTER_IMAGE[dm.char]), ...reading.groups.slice(0, 1).map((g) => after(GROUP_NOTE[g.group]))]
  const plain: [string, string][] = [[t('性格'), nature.join(t('；'))]]
  if (decade?.tenStar) plain.push([t('这十年（{from}–{to}）', { from: decade.from, to: decade.to }), t((against ? TEN_STAR_CAUTION : TEN_STAR_NOTE)[decade.tenStar])])
  const list = (items: string[]) => items.join(t('、'))
  const now = useMemo(today, [])
  const cast = useCasting(chart.pillars.map((p) => p.stem.char + p.branch.char).join('') + chart.gender, 4, castOn)
  const linked = chart.relations.length
  const captions = [
    t('第一重 · 日主 {stem}{element}', { stem: dm.char, element: t(dm.element) }),
    t('第二重 · 生于{branch}月，{element}当令', { branch: term(month), element: t(chart.pillars[1].branch.element) }),
    t('第三重 · 四柱 {pillars}', { pillars: chart.pillars.map((p) => p.stem.char + p.branch.char).join(' ') }),
    linked ? t('第四重 · 刑冲合会 {count} 道', { count: linked }) : t('第四重 · 原局没有刑冲合会'),
  ]
  const dial = (
    <div className="bazi-hero-dial">
      <BaziDial pillars={chart.pillars} relations={chart.relations} today={now} />
      {/* the 日主 brushed large and faint over the dial's heart, as ink soaked into the paper */}
      <span className="bz-ink" aria-hidden="true">
        {dm.char}
      </span>
    </div>
  )
  const most =
    t('{elements}最多{count}', { elements: list(reading.most.map((m) => t(m.element))), count: num(reading.most[0].count) }) +
    gap +
    (reading.missing.length ? t('无{elements}', { elements: list(reading.missing.map((e) => t(e))) }) : t('五行俱全'))

  return (
    <div className="bazi-hero bazi-scene" data-stage={cast.stageAttr}>
      {/* Down the right: the 日主, its image and month, what the elements come to; the birth, small */}
      <div className="bz-verse">
        <b className="cast-l1">{t('{stem}{element}日主', { stem: dm.char, element: t(dm.element) })}</b>
        <span className="cast-l2">
          {t(DAY_MASTER_IMAGE[dm.char]).split(/[：:]/)[0]}
          {gap}
          {t('生于{branch}月', { branch: term(month) })}
        </span>
        <span className="cast-l4">
          {most}
          {gap}
          {tendency}
        </span>
        <small>
          {term(chart.lunarText)}
          {gap}
          {t(place)}
        </small>
      </div>
      {/* Down the left: who was born, and the moment of it */}
      <div className="bz-margin">
        <span>
          {chart.gender === '男' ? term('乾造') : term('坤造')}
          {gap}
          {t('属{zodiac}', { zodiac: term(chart.zodiac) })}
        </span>
        {moment}
      </div>
      {/* Under it, across the page as ordinary reading is: what the chart comes to in plain words */}
      <div className="bz-plain cast-l4">
        <h3>{t('白话说')}</h3>
        <dl>
          {plain.map(([label, text]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{text}</dd>
            </div>
          ))}
        </dl>
        <button type="button" onClick={onMore}>
          {t('看完整解读')}
        </button>
      </div>
      {dial}
      <CastLine cast={cast} captions={captions} />
      <div className="bz-pillars cast-l3" aria-label={t('四柱')}>
        {chart.pillars.map((p, i) => (
          <div key={p.label} className={i === 2 ? 'dm' : undefined}>
            <small>{term(p.label)}</small>
            <b style={{ color: EL_VAR[p.stem.element] }}>{p.stem.char}</b>
            <b style={{ color: EL_VAR[p.branch.element] }}>{p.branch.char}</b>
          </div>
        ))}
      </div>
      {/* In the margin, as a reader's note: what 《滴天髓》 says of this 日主 (decoration: faint, and not on a phone) */}
      {!en && DITIANSUI[dm.char] && (
        <p className="bz-note" aria-hidden="true">
          <span>滴天髓曰</span>
          <span>{DITIANSUI[dm.char].slice(0, 2).join('　')}</span>
          <span>{DITIANSUI[dm.char].slice(2).join('　')}</span>
        </p>
      )}
      <div className="bz-links cast-l4">
        <span>{linked ? t('刑冲合会{count}道', { count: num(linked) }) : t('原局没有刑冲合会')}</span>
        {linked > 0 && <span>{chart.relations.map((r) => term(r.text)).join(' · ')}</span>}
      </div>
    </div>
  )
}
