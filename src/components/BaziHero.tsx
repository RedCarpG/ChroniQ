// 天书's 八字, the top of the chart. 简洁 is a scene, laid out as an old star plate is: the 罗盘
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
// 马善政, a brush hand: the 日主 at the dial's heart and the scene's title; cut by character ranges as 站酷小薇 is
import '@fontsource/ma-shan-zheng/400.css'
import { SolarDay } from 'tyme4ts'
import type { BaziChart, ElementName } from '../lib/bazi'
import { baziYearOf } from '../ai/prompts'
import type { JieTurn } from '../lib/birth'
import { baziReading, DAY_MASTER_IMAGE, GROUP_NOTE, TEN_STAR_CAUTION, TEN_STAR_NOTE } from '../lib/baziReading'
import { decadeVerdict } from '../lib/baziSteps'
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

const pillarNames = (t: ReturnType<typeof useT>, term: ReturnType<typeof useTerm>, ps: JieTurn['before']) => ps.map((p) => `${term(p.label)}${p.ganzhi}`).join(t('、'))
/** Whether the chart shown is the one before the 节 */
const castBefore = (turn: JieTurn, chart: BaziChart) => turn.before.every((p) => chart.pillars.some((q) => q.label === p.label && q.stem.char + q.branch.char === p.ganzhi))

/** A birth on the day of a 节, its hour unknown: what its pillars are on either side, and which side is shown */
export function turnText(t: ReturnType<typeof useT>, term: ReturnType<typeof useTerm>, turn: JieTurn, chart: BaziChart): string {
  const before = castBefore(turn, chart)
  const names = (ps: JieTurn['before']) => pillarNames(t, term, ps)
  return t(before ? '这天 {time}（北京时间）交{term}，之前出生是{before}，之后是{after}，这里先按之前排。' : '这天 {time}（北京时间）交{term}，之前出生是{before}，之后是{after}，这里先按之后排。', {
    time: turn.time,
    term: term(turn.name),
    before: names(turn.before),
    after: names(turn.after),
  })
}

export function BaziHero({ chart, schools, onMore, moment, place, hours, turn, cast: castOn = true }: { /** The 节 that day, which the birth may be on either side of */ turn?: JieTurn | null; /** The chart in each of the twelve 时辰, when the hour is not known */ hours?: BaziChart[]; chart: BaziChart; schools: SchoolSettings; /** Opens the 解读 drawer */ onMore: () => void; moment?: ReactNode; place: string; /** 起盘 when shown (false: back from 详细 for a while, shown at once) */ cast?: boolean }) {
  const t = useT()
  const term = useTerm()
  const { language } = useSettings()
  const en = language === 'en'
  // Set down the page in columns, numbers are written out (an Arabic one would lie on its side)
  const num = (n: number) => (en ? String(n) : hanNumber(n))
  const gap = en ? ' · ' : '　'
  const reading = useMemo(() => {
    const now = new Date()
    return baziReading(chart, baziYearOf(now), now)
  }, [chart])
  const dm = chart.dayMaster
  const month = chart.pillars[1].branch.char
  // Without the 时辰, 旺衰 is said only where all twelve would say the same
  const sides = new Set(hours?.map((c) => baziReading(c, baziYearOf(new Date())).tendency))
  const tendency = hours && sides.size > 1 ? t('旺衰看时辰') : { strong: t('日主偏旺'), weak: t('日主偏弱'), balanced: t('比较平衡') }[hours ? [...sides][0] : reading.tendency]
  // In plain words, for a reader new to it: the same sentences as the 白话解读 in the drawer, the decade
  // worded by its 方向 as there
  const decade = reading.decade
  const [against, unsure] = useMemo(() => {
    const all = (hours ?? [chart]).map((c) => !!decade && ['偏阻力', '阻力'].includes(decadeVerdict(c, decade.ganzhi, schools)))
    return [all.every(Boolean), all.some(Boolean) && !all.every(Boolean)]
  }, [chart, hours, decade, schools])
  const after = (text: string) => t(text).split(/[：:]/)[1].trim()
  const nature = [after(DAY_MASTER_IMAGE[dm.char]), ...reading.groups.slice(0, 1).map((g) => after(GROUP_NOTE[g.group]))]
  const plain: [string, string][] = [[t('性格'), nature.join(t('；'))]]
  if (decade?.tenStar) plain.push([t('这十年（{from}–{to}）', { from: decade.from, to: decade.to }), t((against ? TEN_STAR_CAUTION : TEN_STAR_NOTE)[decade.tenStar]) + (unsure ? t('。顺不顺手，要看时辰') : '')])
  // What goes without the 时辰, in a line (详细 has the whole of it, turnText)
  let without: string | undefined
  if (turn) {
    const before = castBefore(turn, chart)
    without = t(before ? '北京时间 {time} 交{term}，在那之后出生，就是{other}。换大运的年份也会变' : '北京时间 {time} 交{term}，在那之前出生，就是{other}。换大运的年份也会变', { time: turn.time, term: term(turn.name), other: pillarNames(t, term, before ? turn.after : turn.before) })
  } else if (hours) without = t('子女、晚年要看时柱，先不说；换大运的日子可能差两个月')
  const list = (items: string[]) => items.join(t('、'))
  const now = useMemo(today, [])
  const cast = useCasting(chart.pillars.map((p) => p.stem.char + p.branch.char).join('') + chart.gender, 4, castOn)
  const linked = chart.relations.length
  const captions = [
    t('第一重 · 日主 {stem}{element}', { stem: dm.char, element: t(dm.element) }),
    t('第二重 · 生于{branch}月，{element}当令', { branch: term(month), element: t(chart.pillars[1].branch.element) }),
    t(hours ? '第三重 · 三柱 {pillars}' : '第三重 · 四柱 {pillars}', { pillars: chart.pillars.map((p) => p.stem.char + p.branch.char).join(' ') }),
    linked ? t('第四重 · 刑冲合会 {count} 道', { count: linked }) : t('第四重 · 原局没有刑冲合会'),
  ]
  const dial = (
    <div className="bazi-hero-dial">
      <BaziDial pillars={chart.pillars} relations={chart.relations} today={now} />
    </div>
  )
  const most =
    t('{elements}最多{count}', { elements: list(reading.most.map((m) => t(m.element))), count: num(reading.most[0].count) }) +
    gap +
    (reading.missing.length ? t(hours ? '三柱无{elements}' : '无{elements}', { elements: list(reading.missing.map((e) => t(e))) }) : t('五行俱全'))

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
        {hours && (
          <div className="none">
            <small>{term('时柱')}</small>
            <em>{t('不详')}</em>
          </div>
        )}
      </div>
      <div className="bz-links cast-l4">
        {without && (
          <p>
            <small>{turn ? t('这天换月') : t('缺了时辰')}</small>
            {without}
          </p>
        )}
        <span>{linked ? t('刑冲合会{count}道', { count: num(linked) }) : t('原局没有刑冲合会')}</span>
        {linked > 0 && <span>{chart.relations.map((r) => term(r.text)).join(' · ')}</span>}
      </div>
    </div>
  )
}
