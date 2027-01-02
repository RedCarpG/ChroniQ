import { useSavedCharts } from './chartStore'
import { toPlace } from '../lib/place'
import { parseTime } from '../lib/dateInput'
import { toBaziInput } from '../lib/savedCharts'
import { Suspense, lazy, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ASPECT_INFO, HOUSE_INFO, PLANET_INFO, SIGN_INFO } from '../lib/astroInfo'
import {
  BODY_INFO,
  ELEMENT_NAME,
  SIGN_ELEMENT,
  SIGN_GLYPHS,
  SIGNS,
  composite,
  progressions,
  synastry,
  toUtc,
  transits,
  type Overlay,
  type OverlayKind,
  formatCoords,
  formatLon,
  formatOffset,
  type Aspect,
  type ChartPoint,
  type Element,
  type StarChart,
  type StarPlace,
  type StarSettings,
} from '../lib/astrology'
import type { BaziInput } from '../lib/bazi'
import { loadCharts, sameInput } from '../lib/savedCharts'
import { DEFAULT_PLACE } from '../lib/place'
import { zodiacFigures, zodiacStars } from '../lib/eclipticStars'
import { STAR_SCHOOLS } from '../lib/starPrefs'
import { natalChart } from '../lib/hourUnknown'
import { usePick } from './usePick'
import { ChartPlate } from './chartParts'
import { useSettings, useT } from '../settingsContext'
import { BirthChip, BirthForm, DateParts } from './BirthForm'
import { SchoolsMenu } from './SchoolsMenu'
import { DrawerBirth } from './SavedCharts'
import { InfoTip, TipLine } from './InfoTip'
import { TitleMark } from './Logo'
import { smoothUpdate } from './smoothUpdate'
import { SchoolSettingsPanel } from './Schools'
import { SectionNav } from './SectionNav'
import { AiAnalysis } from './AiAnalysis'
import { RightDrawer } from './RightDrawer'
import { starPrompt } from '../ai/prompts'
import { StarReadingCard } from './ChartReadingCards'
import { PlacePicker } from './PlacePicker'
import { ChartViewSwitch, useChartFull } from './ChartViewSwitch'
import { StarHero } from './StarHero'
import { useCasting } from './useCasting'

// 生辰星空, shared with the 八字 page: loaded apart, as it brings the star catalogue
const BirthSky = lazy(() => import('./BirthSky').then((m) => ({ default: m.BirthSky })))

type T = ReturnType<typeof useT>

/** Section title of each overlay */
const overlayTitle = (t: T, kind: OverlayKind) => (kind === 'transit' ? t('行运') : kind === 'progressed' ? t('推运') : t('合盘'))
/** Short name of each overlay, as a table heading */
const overlayLabel = (t: T, kind: OverlayKind) => (kind === 'transit' ? t('行运') : kind === 'progressed' ? t('推运') : t('对方'))
/** An overlay body by name: 行运金星, 推运金星, 对方金星 */
const overlayName = (t: T, kind: OverlayKind, name: string) =>
  kind === 'transit' ? t('行运{name}', { name }) : kind === 'progressed' ? t('推运{name}', { name }) : t('对方{name}', { name })
/** A natal body by name, as the other end of an overlay aspect: 本命太阳, 我的太阳 */
const natalName = (t: T, kind: OverlayKind, name: string) => (kind === 'synastry' ? t('我的{name}', { name }) : t('本命{name}', { name }))
/** 第1宫 … 第12宫 (each has its own entry: English uses ordinals) */
const houseName = (t: T, n: number) => t(`第${n}宫`)
/** 白羊座 */
const signName = (t: T, sign: number) => t('{sign}座', { sign: t(SIGNS[sign]) })
/** The default partner is called 对方; a saved chart keeps its own name. */
const partnerLabel = (t: T, name: string) => (name === '对方' ? t('对方') : name)

interface Props {
  input: BaziInput
  onChange: (input: BaziInput) => void
  settings: StarSettings
  onSettingsChange: (settings: StarSettings) => void
}

/** 西洋占星 natal chart: the shared birth form, a birthplace, the wheel and the tables. */
export function StarChartView({ input, onChange, settings, onSettingsChange }: Props) {
  const t = useT()
  const { birthSky } = useSettings()
  // The chart's own birthplace, shared with 八字 / 紫微 and saved with the chart
  const place = input.place ?? DEFAULT_PLACE
  const chart = useMemo(() => natalChart(input, place, settings), [input, place, settings])
  // 简洁 / 详细, as on the other charts; 天书's 简洁 is a scene of the natal chart alone (StarHero)
  const [fullChart, toggleFullChart] = useChartFull()
  const tianshu = useSettings().uiStyle === 'tianshu'
  const scene = tianshu && !fullChart
  // 行运 / 推运: a moment to compare with the natal chart, read in the birthplace's time zone. The
  // comparisons are for 详细: the scene shows the natal chart, the one chosen kept for coming back.
  const [pickedMode, setMode] = useState<'natal' | OverlayKind | 'composite'>('natal')
  // 合盘: the other person, remembered between visits
  const [partner, setPartnerState] = useState<Partner>(() => loadPartner(input, place))
  // 组合盘 is made from the two 天顶, which an unknown 时辰 leaves without
  const noComposite = !!input.hourUnknown || !!partner.wall.hourUnknown
  const mode = scene || (pickedMode === 'composite' && noComposite) ? 'natal' : pickedMode
  const [when, setWhen] = useState(nowLocal)
  const setPartner = (next: Partner) => {
    setPartnerState(next)
    savePartner(next)
  }
  // Highlight: a house, or a planet (with the planets it aspects). Hover lights it up; a click keeps
  // it (usePick), until a click on empty space.
  const pick = usePick<NonNullable<Focus>>()
  const focus: Focus = pick.active
  const hover = (f: NonNullable<Focus>) => ({ tabIndex: 0, ...pick.props(f) })
  const overlay = useMemo<Overlay | null>(() => {
    if (mode === 'natal' || mode === 'composite') return null
    if (mode === 'synastry') return synastry(chart, natalChart(partner.wall, partner.place, settings))
    const [y, m, d] = when.date.split('-').map(Number)
    const [hh, mm] = when.time.split(':').map(Number)
    if (!y || !m || !d) return null
    const target = toUtc({ year: y, month: m, day: d, hour: hh || 0, minute: mm || 0 }, place.timeZone).date
    if (target.getTime() <= chart.utc.getTime()) return null
    return mode === 'transit' ? transits(chart, target, settings) : progressions(chart, target, settings)
  }, [mode, when, chart, place.timeZone, settings, partner])
  const hl = useMemo(() => highlight(chart, overlay, focus), [chart, overlay, focus])
  // AI 解读: the natal chart, with the 行运, 推运 or 合盘 shown over it
  const aiPrompt = useMemo(() => starPrompt(chart, settings, overlay), [chart, settings, overlay])
  const compositeChart = useMemo(
    () =>
      mode === 'composite' ? composite(chart, natalChart(partner.wall, partner.place, settings), settings) : null,
    [mode, chart, partner, settings],
  )
  const byKey = (k: ChartPoint['key']) => chart.points.find((p) => p.key === k)!
  const sun = byKey('sun')
  const moon = byKey('moon')
  const asc = chart.moonRange ? sun : byKey('asc')

  // The sky at birth behind the page; a natal body pointed at in the wheel or the table is picked out in it
  const moment = useMemo(
    // Without the 时辰 the chart is noon's, and the sky behind it that evening's, as on the keepsakes (skyHour)
    () => ({ utc: chart.moonRange ? new Date(chart.utc.getTime() + 9 * 3600_000) : chart.utc, latitude: place.latitude, longitude: place.longitude }),
    [chart.moonRange, chart.utc, place.latitude, place.longitude],
  )
  const skyFocus = focus && 'planet' in focus && focus.layer === 'natal' ? focus.planet : null
  // 天书's 起盘, in the scene: the Sun, the Moon, the Ascendant, the other bodies in their houses, then
  // the aspects. 详细 is for reading the chart, and shows it whole at once
  const cast = useCasting(`${chart.utc.getTime()} ${place.latitude} ${place.longitude}`, 5, scene)
  const others = chart.points.filter((p) => !['sun', 'moon', 'asc', 'mc', 'node', 'southNode'].includes(p.key)).length
  const aspects = chart.aspects.filter((a) => !['asc', 'mc'].includes(a.a.key) && !['asc', 'mc'].includes(a.b.key)).length
  const captions = [
    t('第一重 · 太阳在{sign}，核心的你', { sign: signName(t, sun.sign) }),
    t('第二重 · 月亮在{sign}，内心的你', { sign: moonSigns(chart).map((s) => signName(t, s)).join(t('或')) || signName(t, moon.sign) }),
    chart.moonRange ? t('第三重 · 上升要有时辰才算得出') : t('第三重 · 上升{sign}，外在的你', { sign: signName(t, asc.sign) }),
    chart.moonRange ? t('第四重 · 另外 {count} 颗行星', { count: others }) : t('第四重 · 另外 {count} 颗行星落入十二宫', { count: others }),
    aspects ? t('第五重 · 相位 {count} 条', { count: aspects }) : t('第五重 · 没有主要相位'),
  ]

  // 流派设置: in the birth form, or in 天书 by the chart's switches (SchoolsMenu)
  const schoolsPanel = <SchoolSettingsPanel registry={STAR_SCHOOLS} settings={settings} onChange={onSettingsChange} />
  // The birth form: over the page, or in 天书 in the 命盘 drawer (DrawerBirth)
  const birthForm = (
    <BirthForm
      folding={!tianshu}
      input={input}
      onChange={onChange}
      trueSolar={false}

      schoolsPanel={schoolsPanel}
      withSchools={!tianshu}
    />
  )
  return (
    <div className="bazi-layout">
      {birthSky === 'show' && !tianshu && (
        <Suspense fallback={null}>
          <BirthSky moment={moment} focus={skyFocus} figures="west" />
        </Suspense>
      )}
      {/* 天书: the birth is chosen in the 命盘 drawer, the chart being the scene here */}
      {tianshu ? <DrawerBirth>{birthForm}</DrawerBirth> : birthForm}
      <SectionNav
        items={[
          ['star-natal', t('本命')],
          ...(overlay ? [['star-overlay', overlayTitle(t, overlay.kind)] as [string, string]] : []),
          ...(compositeChart ? [['star-composite', t('组合盘')] as [string, string]] : []),
          ...(fullChart ? [['star-houses', chart.moonRange ? t('相位') : t('宫位')] as [string, string]] : []),
        ]}
      />

      {/* 天书's 简洁 is a scene of its own (StarHero); its 详细, the chart to read, without the scene */}
      <section className={`card${scene ? ' scene' : ''}`} id="star-natal" data-stage={cast.stageAttr}>
        {/* The big three: in 天书 they are in the scene, and in 详细 the table's first rows */}
        {!tianshu && (
          <div className="big-three">
            {(
              [
                [sun, t('太阳')],
                [moon, t('月亮')],
                ...(chart.moonRange ? [] : [[asc, t('上升')] as const]),
              ] as const
            ).map(([pt, label]) => (
              <div key={label} className={`b3 el-${SIGN_ELEMENT[pt.sign]}`}>
                <small className="muted">{label}</small>
                <span className="b3-glyph">{SIGN_GLYPHS[pt.sign]}</span>
                <strong>{pt.key === 'moon' && chart.moonRange ? moonSigns(chart).map((s) => signName(t, s)).join(t('或')) : signName(t, pt.sign)}</strong>
              </div>
            ))}
          </div>
        )}
        {fullChart && (
        <p className="muted row-note star-meta">
          {t('{place}（{coords}）· 按出生地时间 {offset}', {
            place: t(place.name),
            coords: formatCoords(place.latitude, place.longitude),
            offset: formatOffset(chart.offsetMinutes),
          })}
          {chart.dst && t('（当时实行夏令时，已换算）')} · {t('回归黄道')}{!chart.moonRange && ' · '}
          {!chart.moonRange && t(STAR_SCHOOLS.houses.options.find((o) => o.value === settings.houses)?.label ?? '')}
          {chart.moonRange && ` · ${t('时辰不详，行星按中午算，上升、天顶和宫位不排')}`}
          {!chart.moonRange && chart.housesFallback && t('（极圈内无法使用普拉西度，已改用等宫制）')}
        </p>
        )}
        <div className="overlay-bar">
          {!scene && (
          <div className="seg small" role="group" aria-label={t('比较盘')}>
            {(
              [
                ['natal', t('本命')],
                ['transit', t('行运')],
                ['progressed', t('推运')],
                ['synastry', t('合盘')],
                ...(noComposite ? [] : [['composite', t('组合盘')] as const]),
              ] as const
            ).map(([v, label]) => (
              <button key={v} className={mode === v ? 'on' : undefined} onClick={() => mode !== v && smoothUpdate('star', () => setMode(v))}>
                {label}
              </button>
            ))}
          </div>
          )}
          {(mode === 'transit' || mode === 'progressed') && (
            <>
              <input
                type="date"
                aria-label={t('日期')}
                value={when.date}
                min="1900-01-01"
                max="2100-12-31"
                onChange={(e) => e.target.value && setWhen({ ...when, date: e.target.value })}
              />
              <input
                type="time"
                aria-label={t('时间')}
                value={when.time}
                onChange={(e) => e.target.value && setWhen({ ...when, time: e.target.value })}
              />
              <button type="button" className="ghost" onClick={() => setWhen(nowLocal())}>
                {t('现在')}
              </button>
            </>
          )}
          {/* 天书: the birth, opening the 命盘 drawer, and 流派设置, by the switches */}
          {tianshu && <BirthChip input={input} trueSolar={false} />}
          {tianshu && <SchoolsMenu panel={schoolsPanel} />}
          <ChartViewSwitch
            full={fullChart}
            onToggle={() => (tianshu ? smoothUpdate('chart-view', toggleFullChart) : toggleFullChart())}
            className="star-view"
          />
        </div>
        {(mode === 'synastry' || mode === 'composite') && <PartnerPicker partner={partner} onChange={setPartner} input={input} />}
        {(mode === 'transit' || mode === 'progressed') && !overlay && (
          <p className="muted row-note">{t('请选择出生之后的日期。')}</p>
        )}
        {scene ? (
          <StarHero
            chart={chart}
            place={place.name}
            wheel={<StarWheel chart={chart} overlay={null} hl={hl} hover={hover} tianshu scene />}
            balance={<SignBalance chart={chart} full={false} tianshu />}
            cast={cast}
            captions={captions}
            pointAt={{
              planet: (key) => hover({ planet: key, layer: 'natal' }),
              house: (n) => hover({ house: n }),
              aspect: (a) => hover({ aspect: a, cross: false }),
            }}
            lit={hl.aspect}
          />
        ) : (
          <div className="star-layout">
            <StarWheel chart={chart} overlay={overlay} hl={hl} hover={hover} tianshu={tianshu} />
            <div className="star-tables">
              <PointTable chart={chart} hl={hl} hover={hover} full={fullChart} />
              <SignBalance chart={chart} full={fullChart} tianshu={tianshu} />
            </div>
          </div>
        )}
      </section>

      {overlay && (
        <OverlayCard
          overlay={overlay}
          timeZone={place.timeZone}
          partnerName={partnerLabel(t, partner.name)}
          hl={hl}
          hover={hover}
          active={!!focus}
        />
      )}

      {compositeChart && <CompositeCard chart={compositeChart} partnerName={partnerLabel(t, partner.name)} settings={settings} />}

      {!fullChart ? (
        !tianshu && <p className="muted row-note star-more">{t('十二宫宫头、全部相位和计算说明在「详细」里')}</p>
      ) : (
      <section className="card" id="star-houses">
        {!chart.moonRange && <><h3 className="section-title">
          <TitleMark />
          {t('宫位')}
        </h3>
        <div className="house-grid">
          {chart.cusps.map((c, i) => (
            <div key={i} className={`house-cell${hl.house === i + 1 ? ' on' : ''}`} {...hover({ house: i + 1 })}>
              <InfoTip label={houseName(t, i + 1)} title={houseName(t, i + 1)}>
                <span>{t(HOUSE_INFO[i])}</span>
              </InfoTip>
              <span className={`el-${SIGN_ELEMENT[Math.floor(c / 30)]}`}>{formatLon(c, t)}</span>
            </div>
          ))}
        </div></>}

        <h3 className="section-title aspects-title">
          <TitleMark />
          {t('相位')}
        </h3>
        {chart.moonRange && <p className="muted row-note">{t('时辰不详，只列一整天都成立的相位。')}</p>}
        <AspectList aspects={chart.aspects} hl={hl} hover={hover} active={!!focus} />
        <p className="muted row-note">
          {t('容许度：合、冲 8°，刑、拱 7°，六合 5°，涉及日月再加 2°。')}
          {t('星体位置由')} <a href="https://github.com/cosinekitty/astronomy">astronomy-engine</a>{' '}
          {t('计算（误差约 1′）·')}{' '}
          <a href="https://github.com/RedCarpG/ChroniQ/blob/main/docs/schools.md#星盘">{t('宫位制说明')}</a> ·{' '}
          {t('仅供参考')}
        </p>
      </section>
      )}

      {/* At the right edge, opened over the page when wanted */}
      <RightDrawer label={t('解读')}>
        <StarReadingCard chart={chart} />
        <AiAnalysis id="star-ai" prompt={aiPrompt} />
      </RightDrawer>
    </div>
  )
}

/** Planet, sign position and house of each point in a chart. */
function PointTable({
  chart,
  hl,
  hover,
  full = true,
}: {
  chart: StarChart
  hl: Highlight
  hover: (f: NonNullable<Focus>) => Record<string, unknown>
  /** With the nodes, the 上升 and the 天顶 (详细); without, the ten planets */
  full?: boolean
}) {
  const t = useT()
  const points = full ? chart.points : chart.points.filter((p) => !EXTRA_POINTS.includes(p.key))
  return (
    <table className="star-table">
      <thead>
        <tr>
          <th>{t('星体')}</th>
          <th>{t('位置')}</th>
          {!chart.moonRange && <th>{t('宫')}</th>}
        </tr>
      </thead>
      <tbody>
        {points.map((p) => (
          <tr
            key={p.key}
            className={hl.row(p) ? 'on' : undefined}
            {...hover({ planet: p.key, layer: 'natal' })}
          >
            <td>
              <span className="planet-glyph">{p.key === 'asc' || p.key === 'mc' ? '' : p.glyph}</span>
              <InfoTip label={t(p.name)} title={t(p.name)}>
                <span>{t(PLANET_INFO[p.key])}</span>
              </InfoTip>
              {p.retrograde && (
                <InfoTip className="plain retro" label="℞" title={t('逆行')}>
                  <span>从地球看，这颗行星正在黄道上倒退。传统上认为它的作用更内省、迟缓或需要回顾。</span>
                </InfoTip>
              )}
            </td>
            <td className={`el-${SIGN_ELEMENT[p.sign]}`}>
              <InfoTip label={p.key === 'moon' && chart.moonRange ? chart.moonRange.map((l) => formatLon(l, t)).join(' – ') : formatLon(p.lon, t)} title={`${signName(t, p.sign)} ${SIGN_GLYPHS[p.sign]}`}>
                <TipLine name={t(ELEMENT_NAME[SIGN_ELEMENT[p.sign]])}>{t(SIGN_INFO[p.sign])}</TipLine>
              </InfoTip>
            </td>
            {p.house > 0 && <td>
              <InfoTip label={String(p.house)} title={houseName(t, p.house)}>
                <span>{t(HOUSE_INFO[p.house - 1])}</span>
              </InfoTip>
            </td>}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/** Aspect chips within one chart. */
function AspectList({
  aspects,
  hl,
  hover,
  active,
}: {
  aspects: Aspect[]
  hl: Highlight
  hover: (f: NonNullable<Focus>) => Record<string, unknown>
  active: boolean
}) {
  const t = useT()
  return aspects.length === 0 ? (
    <p className="muted">{t('没有主要相位。')}</p>
  ) : (
    <div className={`aspect-list${active ? ' has-focus' : ''}`}>
      {aspects.map((a) => (
        <span
          key={a.a.key + a.b.key}
          className={`aspect-chip tone-${a.type.tone}${hl.aspect(a) ? ' on' : ''}`}
          {...hover({ aspect: a, cross: false })}
        >
          {t(a.a.name)}
          <InfoTip className="plain" label={aspectChip(t, a)} title={t(`${a.type.name}相`)}>
            <span>{t(ASPECT_INFO[a.type.key])}</span>
          </InfoTip>
          {t(a.b.name)}
          <small>{a.orb.toFixed(1)}°</small>
        </span>
      ))}
    </div>
  )
}

/** ☌合: an aspect's glyph and name (合相 … have their own entries, as titles) */
/** With the 时辰 unknown, the sign or two the Moon is in that day; else none */
const moonSigns = (chart: StarChart) => [...new Set((chart.moonRange ?? []).map((l) => Math.floor(l / 30)))]
/** Points that are not planets: in 详细 only, and not counted in the balance */
const EXTRA_POINTS: ChartPoint['key'][] = ['node', 'southNode', 'asc', 'mc']
// 风象 in its own yellow where the look sets one (天书's --air), else in the 金 colour, a yellow in 经典
const ELEMENT_COLOUR: Record<Element, string> = { fire: 'var(--fire)', earth: 'var(--wood)', air: 'var(--air, var(--metal))', water: 'var(--water)' }
const ELEMENT_LATIN: Record<Element, string> = { fire: 'IGNIS', earth: 'TERRA', air: 'AER', water: 'AQUA' }
/** What a chart without the element is short of */
const ELEMENT_LACK: Record<Element, string> = { fire: '冲劲与热情', earth: '耐心与务实', air: '理性与交流', water: '感受与共情' }
const ELEMENT_NOTE: Record<Element, string> = {
  fire: '热情、行动、自信',
  earth: '务实、稳定、耐心',
  air: '思考、交流、好奇',
  water: '情感、直觉、体贴',
}

/**
 * How the ten planets fall among the four elements, each with its count, a bar and the planets in it:
 * what a newcomer reads first. 详细 adds the modes (基本 / 固定 / 变动) and 阳性 / 阴性.
 */
function SignBalance({ chart, full, tianshu = false }: { chart: StarChart; full: boolean; tianshu?: boolean }) {
  const t = useT()
  // A Moon that changes sign that day, its hour unknown, is left out of the count
  const moonMoves = !!chart.moonRange && Math.floor(chart.moonRange[0] / 30) !== Math.floor(chart.moonRange[1] / 30)
  const planets = chart.points.filter((p) => !EXTRA_POINTS.includes(p.key) && !(moonMoves && p.key === 'moon'))
  const elements = (['fire', 'earth', 'air', 'water'] as Element[]).map((e) => ({ e, list: planets.filter((p) => SIGN_ELEMENT[p.sign] === e) }))
  const most = Math.max(...elements.map((x) => x.list.length))
  const tally = (names: string[], of: (sign: number) => number) => names.map((name, i) => `${t(name)} ${planets.filter((p) => of(p.sign) === i).length}`).join(' · ')
  if (tianshu) {
    // 天书: the four as the alchemists drew them, a large count under each, then what it comes to
    const top = elements.filter((x) => x.list.length === most)
    const none = elements.filter((x) => x.list.length === 0)
    return (
      <div className="sign-alchemy">
        <div className="sign-alchemy-row">
          {elements.map(({ e, list }) => (
            <div key={e} className={`sa-el${list.length === 0 ? ' none' : ''}${list.length === most ? ' most' : ''}`} style={{ color: ELEMENT_COLOUR[e] }}>
              <svg viewBox="0 0 46 46" aria-hidden="true">
                <path d={e === 'fire' || e === 'air' ? 'M23 6 L40 36 L6 36 Z' : 'M23 40 L40 10 L6 10 Z'} />
                {(e === 'air' || e === 'earth') && <line x1="12" x2="34" y1={e === 'air' ? 25 : 21} y2={e === 'air' ? 25 : 21} />}
              </svg>
              <b>{list.length}</b>
              <InfoTip label={t(ELEMENT_NAME[e])} title={t(ELEMENT_NAME[e])}>
                <span>{t(ELEMENT_NOTE[e])}</span>
              </InfoTip>
              <i aria-hidden="true">{ELEMENT_LATIN[e]}</i>
              <small>{list.length ? list.map((p) => t(p.name)).join(' ') : t('没有')}</small>
            </div>
          ))}
        </div>
        <p className="sign-alchemy-verdict">
          <b>{t('{element}最多', { element: top.map((x) => t(ELEMENT_NAME[x.e])).join(t('、')) })}</b>
          {t('：{note}', { note: top.map((x) => t(ELEMENT_NOTE[x.e])).join(t('；')) })}
          {none.length > 0 && (
            <>
              <br />
              <b>{t('没有{element}', { element: none.map((x) => t(ELEMENT_NAME[x.e])).join(t('、')) })}</b>
              {t('：少一些{lack}', { lack: none.map((x) => t(ELEMENT_LACK[x.e])).join(t('、')) })}
            </>
          )}
        </p>
        {full && (
          <p className="muted sign-balance-more">
            {tally(['基本', '固定', '变动'], (sign) => sign % 3)} · {tally(['阳性', '阴性'], (sign) => sign % 2)}
          </p>
        )}
        <small className="muted sign-alchemy-note">{moonMoves ? t('月亮这天换座，没算进去') : t('按太阳到冥王星十颗星计，不含交点、上升和天顶')}</small>
      </div>
    )
  }
  return (
    <div className="sign-balance">
      <span className="sign-balance-title">{t('元素')}</span>
      {elements.map(({ e, list }) => (
        <div key={e} className={`sign-balance-row${list.length === 0 ? ' none' : ''}${list.length === most ? ' most' : ''}`}>
          <InfoTip className={`el-${e}`} label={t(ELEMENT_NAME[e])} title={t(ELEMENT_NAME[e])}>
            <span>{t(ELEMENT_NOTE[e])}</span>
          </InfoTip>
          <span className="track" aria-hidden="true">
            <span className="fill" style={{ width: `${(list.length / planets.length) * 100}%`, background: ELEMENT_COLOUR[e] }} />
          </span>
          <b>{list.length}</b>
          <small className="muted">{list.length ? list.map((p) => t(p.name)).join(t('、')) : t('没有')}</small>
        </div>
      ))}
      {full && (
        <p className="muted sign-balance-more">
          {tally(['基本', '固定', '变动'], (sign) => sign % 3)}
          <br />
          {tally(['阳性', '阴性'], (sign) => sign % 2)}
        </p>
      )}
      <small className="muted">{moonMoves ? t('月亮这天换座，没算进去') : t('按太阳到冥王星十颗星计，不含交点、上升和天顶')}</small>
    </div>
  )
}

const aspectChip = (t: T, a: Aspect) => t('{glyph}{name}', { glyph: a.type.glyph, name: t(a.type.name) })

/**
 * 组合盘: the relationship's own chart, with its own wheel, positions and
 * aspects, and its own highlight (its planets are not the natal ones).
 */
function CompositeCard({ chart, partnerName, settings }: { chart: StarChart; partnerName: string; settings: StarSettings }) {
  const t = useT()
  const { language } = useSettings()
  const pick = usePick<NonNullable<Focus>>()
  const focus: Focus = pick.active
  const hover = (f: NonNullable<Focus>) => ({ tabIndex: 0, ...pick.props(f) })
  const hl = useMemo(() => highlight(chart, null, focus), [chart, focus])
  const davison = settings.composite === 'davison'
  const sign = (k: string) => {
    const p = chart.points.find((x) => x.key === k)!
    return `${signName(t, p.sign)} · ${houseName(t, p.house)}`
  }
  return (
    <section className="card overlay-card is-composite" id="star-composite">
      <h3 className="section-title">
        <TitleMark />
        {t('组合盘 · 我 + {name}', { name: partnerName })}
      </h3>
      <p className="muted row-note">
        {davison
          ? t('时空中点盘：两人出生时刻的中点 {date}（世界时），两地中点 {coords} 上空的真实天象。', {
              date: new Intl.DateTimeFormat(language === 'en' ? 'en' : 'zh-CN', {
                timeZone: 'UTC',
                dateStyle: 'medium',
                timeStyle: 'short',
              }).format(chart.utc),
              coords: formatCoords(chart.place.latitude, chart.place.longitude),
            })
          : t('中点组合盘：每颗行星取两人位置的较近中点；天顶取两人天顶的中点，上升与宫位由它在两地平均纬度 {lat}° 推出。', {
              lat: chart.place.latitude.toFixed(2),
            })}
        {t('组合盘看的是「这段关系本身」的性格：太阳是关系的核心，月亮是相处的感受，上升是这对组合给外人的样子。可在流派设置中切换做法。')}
      </p>
      <div className="big-three small">
        <span>
          {t('太阳')} {sign('sun')}
        </span>
        <span>
          {t('月亮')} {sign('moon')}
        </span>
        <span>
          {t('上升')} {signName(t, Math.floor(chart.asc / 30))}
        </span>
      </div>
      <div className="star-layout">
        <StarWheel chart={chart} overlay={null} hl={hl} hover={hover} />
        <div className="star-tables">
          <PointTable chart={chart} hl={hl} hover={hover} />
        </div>
      </div>
      <h4 className="overlay-subtitle reverse-title">
        <TitleMark />
        {t('组合盘相位')}
      </h4>
      <AspectList aspects={chart.aspects} hl={hl} hover={hover} active={!!focus} />
    </section>
  )
}

/* ---------- 合盘: the other person ---------- */

interface Partner {
  /** Saved-chart name, or 对方 */
  name: string
  wall: { year: number; month: number; day: number; hour: number; minute: number; hourUnknown?: boolean }
  place: StarPlace
}

const PARTNER_KEY = 'chroniq-star-partner'

/** A saved chart as a partner, with its birthplace (北京 if it has none). */
function partnerFrom(name: string, input: BaziInput): Partner {
  const { year, month, day, hour, minute, hourUnknown } = input
  return { name, wall: { year, month, day, hour, minute, ...(hourUnknown ? { hourUnknown } : {}) }, place: input.place ?? DEFAULT_PLACE }
}

/** The last partner, else the first saved chart that isn't the one on screen, else a placeholder. */
function loadPartner(input: BaziInput, place: StarPlace): Partner {
  try {
    const p = JSON.parse(localStorage.getItem(PARTNER_KEY) ?? 'null') as Partner | null
    const input = p && toBaziInput({ ...p.wall, gender: 1, place: p.place })
    if (p && typeof p.name === 'string' && toPlace(p.place) && input) return partnerFrom(p.name, input)
  } catch {
    // fall through
  }
  const other = loadCharts().find((c) => !sameInput(c.input, input))
  if (other) return partnerFrom(other.name, other.input)
  return { name: '对方', wall: { year: 1990, month: 1, day: 1, hour: 12, minute: 0 }, place }
}

function savePartner(p: Partner) {
  try {
    localStorage.setItem(PARTNER_KEY, JSON.stringify(p))
  } catch {
    // Storage unavailable: the partner lasts for this visit only.
  }
}

/** The other person for 合盘: pick a saved chart, or enter a birth date, time and place. */
function PartnerPicker({
  partner,
  onChange,
  input,
}: {
  partner: Partner
  onChange: (p: Partner) => void
  input: BaziInput
}) {
  const t = useT()
  const [charts] = useSavedCharts()
  const pad = (n: number) => String(n).padStart(2, '0')
  const w = partner.wall
  const savedMatch = charts.find(
    (c) =>
      c.name === partner.name &&
      c.input.year === w.year &&
      c.input.month === w.month &&
      c.input.day === w.day &&
      c.input.hour === w.hour &&
      c.input.minute === w.minute &&
      !!c.input.hourUnknown === !!w.hourUnknown,
  )
  const [timeError, setTimeError] = useState(false)
  const change = (next: Partner) => {
    const gap = toUtc(next.wall, next.place.timeZone).resolution === 'gap'
    setTimeError(gap)
    if (!gap) onChange(next)
  }
  const edit = (patch: Partial<Partner['wall']>) =>
    change({ ...partner, name: savedMatch ? '对方' : partner.name, wall: { ...w, ...patch } })
  return (
    <div className="bazi-form partner-form">
      <label>
        {t('对方')}
        <select
          value={savedMatch?.id ?? ''}
          onChange={(e) => {
            const c = charts.find((x) => x.id === e.target.value)
            if (c) onChange(partnerFrom(c.name, c.input))
          }}
        >
          <option value="">{charts.length ? t('手动输入') : t('手动输入（没有已保存的命盘）')}</option>
          {charts.map((c) => (
            <option key={c.id} value={c.id} disabled={sameInput(c.input, input)}>
              {c.name}
              {sameInput(c.input, input) ? t('（当前）') : ''}
            </option>
          ))}
        </select>
      </label>
      <DateParts label={t('对方出生日期')} value={w} onChange={(d) => edit(d)} />
      {!w.hourUnknown && <label>
        {t('出生时间')}
        <input
          type="time"
          value={`${pad(w.hour)}:${pad(w.minute)}`}
          onChange={(e) => {
            const time = parseTime(e.target.value)
            if (time) edit(time)
          }}
        />
      </label>}
      <label className="check">
        <input type="checkbox" checked={!!w.hourUnknown} onChange={(e) => edit(e.target.checked ? { hour: 12, minute: 0, hourUnknown: true } : { hourUnknown: undefined })} />
        {t('不知道时辰')}
      </label>
      {timeError && <p role="alert">{t('该本地时间因夏令时跳变而不存在，请选择其他时间。')}</p>}
      {toUtc(w, partner.place.timeZone).resolution === 'overlap' && <p role="status">{t('该时间因夏令时回拨出现两次，采用较早的一次。')}</p>}
      <PlacePicker label={t('对方出生地')} place={partner.place} onChange={(place) => change({ ...partner, place })} />
    </div>
  )
}

/* ---------- The wheel ---------- */

const C = 200
const R_OUT = 196
const R_SIGN = 166
const R_HOUSE = 146
const R_PLANET = 124
const R_DEG = 104
const R_ASPECT = 90
const R_OUTER = 228
const R_OUTER_PLANET = 213
/** The ring the zodiac's constellations are named on (天书), just outside the signs */
const R_NAME = R_OUT + 10

/** The signs' names as the old engravers cut them */
const LATIN = ['ARIES', 'TAVRVS', 'GEMINI', 'CANCER', 'LEO', 'VIRGO', 'LIBRA', 'SCORPIVS', 'SAGITTARIVS', 'CAPRICORNVS', 'AQVARIVS', 'PISCES']
/** Thirty-two rays outside the wheel, a straight one and a flaming one by turns */
const SUN_RAYS = Array.from({ length: 32 }, (_, i) => {
  const a = (i * 11.25 * Math.PI) / 180
  const z = (r: number, turn: number) => `${(C + r * Math.cos(a + turn)).toFixed(2)} ${(C + r * Math.sin(a + turn)).toFixed(2)}`
  if (i % 2 === 0) {
    const tip = i % 4 ? 256 : 268
    return `M${z(236, -0.045)}L${z(tip, 0)}L${z(236, 0.045)}M${z(236, 0)}L${z(tip - 3, 0)}`
  }
  const side = (s: number) =>
    Array.from({ length: 25 }, (_, k) => {
      const t = k / 24
      return z(236 + t * 25, 0.011 * Math.sin(t * 7.5) * (0.4 + 0.6 * t) + s * 0.034 * (1 - t))
    }).join('L')
  return `M${side(-1)}M${side(1)}`
})

/**
 * Traditional orientation: the ascendant at nine o'clock, signs running
 * counter-clockwise, so houses 1–6 sit below the horizon.
 */
function StarWheel({
  chart,
  overlay,
  hl,
  hover,
  tianshu = false,
  scene = false,
}: {
  chart: StarChart
  overlay: Overlay | null
  hl: Highlight
  hover: (f: NonNullable<Focus>) => Record<string, unknown>
  /** 天书: the zodiac's constellations drawn in the signs' ring, and the chart cast a layer at a time */
  tianshu?: boolean
  /** In 简洁's scene: the Sun's rays round the wheel, where the window is wide (tianshu.css) */
  scene?: boolean
}) {
  const t = useT()
  const { language } = useSettings()
  const at = (lon: number, r: number) => {
    const d = ((lon - chart.asc) * Math.PI) / 180
    return [C - r * Math.cos(d), C + r * Math.sin(d)] as const
  }
  const arc = (from: number, to: number, r1: number, r2: number) => {
    const [x1, y1] = at(from, r1)
    const [x2, y2] = at(to, r1)
    const [x3, y3] = at(to, r2)
    const [x4, y4] = at(from, r2)
    // Increasing longitude runs counter-clockwise on screen (sweep flag 0).
    return `M${x1},${y1} A${r1},${r1} 0 0 0 ${x2},${y2} L${x3},${y3} A${r2},${r2} 0 0 1 ${x4},${y4}Z`
  }
  /** An arc along a ring; drawn towards smaller longitudes it runs clockwise */
  const ringArc = (from: number, to: number, r: number) => {
    const [x1, y1] = at(from, r)
    const [x2, y2] = at(to, r)
    return `M${x1.toFixed(1)} ${y1.toFixed(1)}A${r} ${r} 0 0 ${to > from ? 0 : 1} ${x2.toFixed(1)} ${y2.toFixed(1)}`
  }
  const wheelId = `wheel-${useId().replace(/[^\w-]/g, '')}`
  const planets = chart.points.filter((p) => p.key !== 'asc' && p.key !== 'mc')
  const shown = spread(
    planets.map((p) => p.lon),
    // 天书's signs are larger
    tianshu ? 10.5 : 7.5,
  )
  // With 行运 / 推运, their bodies sit on an outer ring and the lines show their aspects to the natal chart.
  const outer = overlay?.points.filter((p) => p.key !== 'southNode') ?? []
  const outerShown = spread(
    outer.map((p) => p.lon),
    7,
  )
  const angles = new Set(['asc', 'mc'])
  const lines = overlay
    ? overlay.aspects.filter((a) => a.type.key !== 'conjunction' && !angles.has(a.a.key) && !angles.has(a.b.key))
    : chart.aspects.filter((a) => a.type.key !== 'conjunction' && !angles.has(a.a.key) && !angles.has(a.b.key))
  const pad = overlay ? 34 : 0
  // The real stars along the ecliptic in the signs' ring, north of it outwards: dots by brightness
  const year = chart.utc.getUTCFullYear()
  const stars = useMemo(() => {
    const sizes = new Map<number, string>()
    for (const st of zodiacStars(year)) {
      const [x, y] = at(st.lon, (R_OUT + R_SIGN) / 2 + st.lat * 1.35)
      const w = Math.round(Math.max(0.8, 3 - 0.45 * st.mag) * 2) / 2
      sizes.set(w, (sizes.get(w) ?? '') + `M${x.toFixed(1)} ${y.toFixed(1)}h.01`)
    }
    return [...sizes]
    // at follows the ascendant
  }, [year, chart.asc])
  // 天书: the constellations those stars make, as figures, and their names just outside the ring; the
  // signs are the tropical twelfths, the figures where the stars really are, so they do not line up
  const figures = useMemo(() => {
    if (!tianshu) return []
    const r = (lat: number) => (R_OUT + R_SIGN) / 2 + lat * 1.35
    const all = zodiacFigures(year).map((f) => ({
      id: f.id,
      name: language === 'en' ? f.en : f.name,
      lon: f.label.lon,
      d: f.lines
        .map((l) =>
          l
            .map((p, i) => {
              const [x, y] = at(p.lon, r(p.lat))
              return `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`
            })
            .join(''),
        )
        .join(''),
    }))
    // The names go round the ring, each by its constellation, but pushed apart where two would print over
    // each other (天蝎 and 蛇夫 meet) and kept off the AC and MC: half of each name's length, as degrees
    const half = (name: string) => (((/[\u4e00-\u9fff]/.test(name) ? 9.5 : 5.2) * name.length + 6) / 2 / R_NAME) * (180 / Math.PI)
    const names = all.map((f) => ({ id: f.id, lon: f.lon, half: half(f.name) })).sort((a, b) => a.lon - b.lon)
    const angles = [chart.asc, chart.mc]
    for (let pass = 0; pass < 30; pass++) {
      let moved = false
      names.forEach((a, i) => {
        const b = names[(i + 1) % names.length]
        const gap = (b.lon - a.lon + 360) % 360
        const need = a.half + b.half + 1
        if (gap < need) {
          a.lon -= (need - gap) / 2
          b.lon += (need - gap) / 2
          moved = true
        }
      })
      for (const n of names)
        for (const angle of angles) {
          const off = ((n.lon - angle + 540) % 360) - 180
          const need = n.half + 5
          if (Math.abs(off) < need) {
            n.lon += (off >= 0 ? 1 : -1) * (need - Math.abs(off))
            moved = true
          }
        }
      if (!moved) break
    }
    const placed = new Map(names.map((n) => [n.id, n.lon]))
    return all.map((f) => {
      const [x, y] = at(placed.get(f.id)!, R_NAME)
      // along the ring, never upside down
      let turn = (Math.atan2(y - C, x - C) * 180) / Math.PI + 90
      if (turn > 90) turn -= 180
      return { id: f.id, name: f.name, d: f.d, x, y, turn }
    })
    // at follows the ascendant
  }, [tianshu, year, chart.asc, chart.mc, language])

  // 浮现: a new chart comes in as the sky turning into place: the signs' ring turns to its place,
  // the bodies appear one by one, and the aspects draw themselves between them. Not for a new 行运
  // or 推运 moment (the chart stays); only backwards-filled, so nothing is left in effect after.
  const svgRef = useRef<SVGSVGElement>(null)
  const lastChange = useRef(-Infinity)
  useLayoutEffect(() => {
    const svg = svgRef.current
    // Stepping quickly through dates, the wheel just changes: it comes in again only after a pause
    const now = performance.now()
    const quick = now - lastChange.current < 1500
    lastChange.current = now
    if (quick || !svg?.animate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const ease = 'cubic-bezier(0.2, 0.7, 0.2, 1)'
    svg.querySelector('.zodiac')?.animate([{ transform: 'rotate(-35deg)', opacity: 0.15 }, { transform: 'none', opacity: 1 }], {
      duration: 1500,
      easing: ease,
      fill: 'backwards',
    })
    // 天书 casts the rest a layer at a time instead (useCasting)
    if (tianshu) return
    svg.querySelectorAll('.houses').forEach((el) =>
      el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 700, delay: 300, fill: 'backwards' }),
    )
    svg.querySelectorAll('.planet').forEach((el, i) =>
      el.animate([{ opacity: 0, transform: 'scale(1.9)' }, { opacity: 1, transform: 'none' }], {
        duration: 650,
        delay: 550 + i * 70,
        easing: ease,
        fill: 'backwards',
      }),
    )
    svg.querySelectorAll('.aspect-line').forEach((el, i) =>
      el.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], {
        duration: 900,
        delay: 1250 + i * 25,
        easing: 'ease-out',
        fill: 'backwards',
      }),
    )
  }, [chart])

  return (
    <svg
      ref={svgRef}
      className={`star-wheel${overlay ? ` with-${overlay.kind}` : ''}${hl.active ? ' has-focus' : ''}`}
      viewBox={`${-pad} ${-pad} ${400 + pad * 2} ${400 + pad * 2}`}
      role="img"
      aria-label={t('星盘')}
    >
      {tianshu && <ChartPlate c={C} r={C} />}
      {scene && (
        // The engravers' Sun: straight rays and flaming ones by turns
        <g className="sun-rays" aria-hidden="true">
          {SUN_RAYS.map((d, i) => (
            <path key={i} d={d} />
          ))}
          <circle cx={C} cy={C} r={236} />
        </g>
      )}
      {overlay && <circle cx={C} cy={C} r={R_OUTER} className="outer-band" />}
      <g className="zodiac">
      {SIGNS.map((name, i) => {
        const el = SIGN_ELEMENT[i]
        const [gx, gy] = at(i * 30 + 15, (R_OUT + R_SIGN) / 2)
        return (
          <g key={name} className={`sign el-${el}`}>
            <path d={arc(i * 30, i * 30 + 30, R_OUT, R_SIGN)} className={`sign-band band-${el}`}>
              <title>{signName(t, i)}</title>
            </path>
            {tianshu && <path d={ringArc(i * 30 + 0.7, i * 30 + 29.3, R_OUT + 2)} className="sign-edge" />}
            {tianshu && (() => {
              // The sign's Latin name along the band's inner edge, never upside down
              const low = at(i * 30 + 15, 1)[1] > C
              const id = `${wheelId}-latin-${i}`
              return (
                <>
                  <path id={id} d={low ? ringArc(i * 30, i * 30 + 30, 172.5) : ringArc(i * 30 + 30, i * 30, 168.5)} fill="none" />
                  <text className="sign-latin" aria-hidden="true">
                    <textPath href={`#${id}`} startOffset="50%" textAnchor="middle">
                      {LATIN[i]}
                    </textPath>
                  </text>
                </>
              )
            })()}
            <text x={gx} y={gy} className="sign-glyph" textAnchor="middle" dominantBaseline="central">
              {SIGN_GLYPHS[i]}
            </text>
          </g>
        )
      })}
      {figures.length > 0 && (
        <g className="zodiac-figures" clipPath="url(#zodiac-figures-clip)">
          <clipPath id="zodiac-figures-clip">
            <circle cx={C} cy={C} r={R_OUT + 20} />
          </clipPath>
          {figures.map((f) => (
            <path key={f.id} d={f.d} />
          ))}
        </g>
      )}
      {stars.map(([w, d]) => (
        <path key={w} className="zodiac-stars" d={d} strokeWidth={w} />
      ))}
      {figures.map((f) => (
        <text
          key={f.id}
          x={f.x}
          y={f.y}
          className="zodiac-name"
          textAnchor="middle"
          dominantBaseline="central"
          transform={`rotate(${f.turn.toFixed(1)} ${f.x.toFixed(1)} ${f.y.toFixed(1)})`}
        >
          {f.name}
        </text>
      ))}
      {Array.from({ length: 72 }, (_, i) => {
        const [x1, y1] = at(i * 5, R_SIGN)
        const [x2, y2] = at(i * 5, R_SIGN - (i % 2 ? 3 : 6))
        return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} className="tick" />
      })}
      </g>
      <circle cx={C} cy={C} r={R_SIGN} className="ring" />
      <circle cx={C} cy={C} r={R_HOUSE} className="ring faint" />
      <circle cx={C} cy={C} r={R_ASPECT} className="ring" />
      <g className="houses cast-l3">
      {chart.cusps.map((c, i) => (
        <path
          key={`sector-${i}`}
          d={arc(c, chart.cusps[(i + 1) % 12], R_SIGN, R_ASPECT)}
          className={`house-sector${hl.house === i + 1 ? ' on' : ''}`}
          aria-label={houseName(t, i + 1)}
          {...hover({ house: i + 1 })}
        />
      ))}
      {chart.cusps.map((c, i) => {
        const angle = i % 3 === 0
        const [x1, y1] = at(c, R_ASPECT)
        const [x2, y2] = at(c, R_SIGN)
        const next = chart.cusps[(i + 1) % 12]
        const mid = c + ((next - c + 360) % 360 || 30) / 2
        const [nx, ny] = at(mid, (R_SIGN + R_HOUSE) / 2)
        return (
          <g key={i}>
            <line x1={x1} y1={y1} x2={x2} y2={y2} className={angle ? 'cusp angle' : 'cusp'} />
            <text
              x={nx}
              y={ny}
              className={`house-num${hl.house === i + 1 ? ' on' : ''}`}
              textAnchor="middle"
              dominantBaseline="central"
            >
              {i + 1}
            </text>
          </g>
        )
      })}
      </g>
      {/* Without the 时辰, the Moon is somewhere along here */}
      {chart.moonRange && <path className="moon-range cast-l2" d={ringArc(chart.moonRange[0], chart.moonRange[1] < chart.moonRange[0] ? chart.moonRange[1] + 360 : chart.moonRange[1], R_HOUSE)} />}
      {!chart.moonRange && (['asc', 'mc'] as const).map((k) => {
        const lon = k === 'asc' ? chart.asc : chart.mc
        const [x, y] = at(lon, R_OUT + 1)
        return (
          <text key={k} x={x} y={y} className="angle-label cast-l3" textAnchor="middle" dominantBaseline="central">
            {k === 'asc' ? 'AC' : 'MC'}
          </text>
        )
      })}
      {lines.map((a) => {
        const [x1, y1] = at(a.a.lon, R_ASPECT)
        const [x2, y2] = at(a.b.lon, R_ASPECT)
        // A wide invisible stroke on top makes the thin line easy to hover.
        return (
          <g key={a.a.key + a.b.key} className="aspect cast-l5" {...hover({ aspect: a, cross: !!overlay })}>
            <line
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              pathLength={1}
              className={`aspect-line tone-${a.type.tone}${(overlay ? hl.cross(a) : hl.aspect(a)) ? ' on' : ''}`}
              strokeOpacity={Math.max(0.25, 1 - a.orb / (!overlay ? 8 : overlay.kind === 'synastry' ? 7 : 2.5))}
            />
            <line x1={x1} y1={y1} x2={x2} y2={y2} className="aspect-hit">
              <title>
                {t('{a}{aspect}{b}（{orb}°）', {
                  a: overlay ? overlayName(t, overlay.kind, t(a.a.name)) : t(a.a.name),
                  aspect: t(a.type.name),
                  b: overlay ? natalName(t, overlay.kind, t(a.b.name)) : t(a.b.name),
                  orb: a.orb.toFixed(1),
                })}
              </title>
            </line>
          </g>
        )
      })}
      {planets.map((p, i) => {
        const [tx, ty] = at(p.lon, R_HOUSE)
        const [lx, ly] = at(p.lon, R_HOUSE - 5)
        const [px, py] = at(shown[i], R_PLANET)
        const [dx, dy] = at(shown[i], R_DEG)
        return (
          <g
            key={p.key}
            className={`planet el-${SIGN_ELEMENT[p.sign]} ${p.key === 'sun' ? 'cast-l1' : p.key === 'moon' ? 'cast-l2' : 'cast-l4'}${hl.planet(p) ? ' on' : ''}`}
            {...hover({ planet: p.key, layer: 'natal' })}
          >
            <title>
              {t(p.name)} {retroLon(t, p)}{p.house > 0 && ` · ${houseName(t, p.house)}`}
            </title>
            {tianshu ? <circle cx={(tx + lx) / 2} cy={(ty + ly) / 2} r={1.5} className="planet-mark" /> : <line x1={tx} y1={ty} x2={lx} y2={ly} className="planet-tick" />}
            <text x={px} y={py} className="planet-glyph-svg" textAnchor="middle" dominantBaseline="central">
              {BODY_INFO[p.key as keyof typeof BODY_INFO].glyph}
            </text>
            <text x={dx} y={dy} className="planet-deg" textAnchor="middle" dominantBaseline="central">
              {chart.moonRange && p.key === 'moon' ? `${Math.floor(chart.moonRange[0] % 30)}–${Math.floor(chart.moonRange[1] % 30)}°` : `${Math.floor(p.lon % 30)}°`}{p.retrograde ? '℞' : ''}
            </text>
          </g>
        )
      })}
      {outer.map((p, i) => {
        const [tx, ty] = at(p.lon, R_OUT)
        const [lx, ly] = at(p.lon, R_OUT + 5)
        const [px, py] = at(outerShown[i], R_OUTER_PLANET)
        const isAngle = angles.has(p.key)
        return (
          <g
            key={p.key}
            className={`outer-planet${hl.outer(p) ? ' on' : ''}`}
            {...hover({ planet: p.key, layer: 'overlay' })}
          >
            <title>
              {overlayName(t, overlay!.kind, t(p.name))} {retroLon(t, p)}{p.house > 0 && ' · '}
              {p.house > 0 && (overlay!.kind === 'synastry'
                ? t('落我的{house}', { house: houseName(t, p.house) })
                : t('本命{house}', { house: houseName(t, p.house) }))}
            </title>
            <line x1={tx} y1={ty} x2={lx} y2={ly} className="planet-tick" />
            <text
              x={px}
              y={py}
              className={isAngle ? 'outer-angle' : 'planet-glyph-svg'}
              textAnchor="middle"
              dominantBaseline="central"
            >
              {isAngle ? (p.key === 'asc' ? 'AC' : 'MC') : p.glyph}
            </text>
          </g>
        )
      })}
    </svg>
  )
}

/** 白羊 12°34′, with 逆行 after it when retrograde */
const retroLon = (t: T, p: ChartPoint) => (p.retrograde ? t('{lon} 逆行', { lon: formatLon(p.lon, t) }) : formatLon(p.lon, t))

/** Push crowded longitudes apart (circularly) so glyphs don't overlap; returns display longitudes in input order. */
function spread(lons: number[], gap: number): number[] {
  const order = lons.map((l, i) => ({ l, i, d: l })).sort((a, b) => a.l - b.l)
  for (let pass = 0; pass < 60; pass++) {
    let moved = false
    for (let k = 0; k < order.length; k++) {
      const a = order[k]
      const b = order[(k + 1) % order.length]
      const diff = (((b.d - a.d) % 360) + 360) % 360
      if (order.length > 1 && diff < gap) {
        const push = (gap - diff) / 2
        a.d -= push
        b.d += push
        moved = true
      }
    }
    if (!moved) break
  }
  const out: number[] = []
  for (const o of order) out[o.i] = o.d
  return out
}

/** Today, now, as date / time input values (browser local time). */
function nowLocal() {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return {
    date: `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`,
    time: `${p(d.getHours())}:${p(d.getMinutes())}`,
  }
}

/** 行运 / 推运 positions and their aspects to the natal chart. */
function OverlayCard({
  overlay: o,
  timeZone,
  partnerName,
  hl,
  hover,
  active,
}: {
  overlay: Overlay
  timeZone: string
  partnerName?: string
  hl: Highlight
  hover: (f: NonNullable<Focus>) => Record<string, unknown>
  active: boolean
}) {
  const t = useT()
  const { language } = useSettings()
  const syn = o.kind === 'synastry'
  // Without the birth's 时辰 the chart laid over has no houses
  const housed = o.points[0].house > 0
  const partnerHourless = !!o.partner?.moonRange
  const fmt = (d: Date, tz = timeZone) =>
    new Intl.DateTimeFormat(language === 'en' ? 'en' : 'zh-CN', { timeZone: tz, dateStyle: 'medium', timeStyle: 'short' }).format(d)
  const tones = (tone: string) => o.aspects.filter((a) => a.type.tone === tone).length
  return (
    <section className={`card overlay-card is-${o.kind}`} id="star-overlay">
      <h3 className="section-title">
        <TitleMark />
        {syn ? t('合盘 · {name}', { name: partnerName ?? t('对方') }) : `${overlayTitle(t, o.kind)} · ${fmt(o.target)}`}
      </h3>
      <p className="muted row-note">
        {syn
          ? t('对方生于 {date}（{place}）。外圈是对方的星体，看它们落在你的哪一宫、与你的星体形成什么相位；下方也列出你的星体落在对方的哪一宫。容许度：合、冲 6°，刑、拱 5°，六合 3°；天王、海王、冥王彼此之间的相位是同一代人共有的，不列出。', {
              date: partnerHourless ? `${new Intl.DateTimeFormat(language === 'en' ? 'en' : 'zh-CN', { timeZone: o.partner!.place.timeZone, dateStyle: 'medium' }).format(o.target)} ${t('时辰不详')}` : fmt(o.target, o.partner!.place.timeZone),
              place: t(o.partner!.place.name),
            })
          : o.kind === 'transit'
            ? t('此刻行星在天上的位置（{age} 岁），对照本命盘看它们落在哪一宫、与本命星体形成什么相位。', { age: o.age.toFixed(1) })
            : t('二次推运：出生后一天对应人生一年。{age} 岁对应 {date} 的天象，上升、天顶按流派设置推进。', {
                age: o.age.toFixed(1),
                date: fmt(o.progressedUtc!),
              })}
        {(!housed || partnerHourless) && t('时辰不详的一方没有上升和宫位，月亮也不算相位。')}
        {!syn && t('容许度 {orb}。', { orb: o.kind === 'transit' ? '2°' : '1°' })}
      </p>
      <div className="star-layout">
        <table className="star-table">
          <thead>
            <tr>
              <th>{overlayLabel(t, o.kind)}</th>
              <th>{t('位置')}</th>
              {housed && <th>{syn ? t('落我宫') : t('本命宫')}</th>}
            </tr>
          </thead>
          <tbody>
            {o.points.map((p) => (
              <tr
                key={p.key}
                className={hl.outerRow(p) ? 'on' : undefined}
                {...hover({ planet: p.key, layer: 'overlay' })}
              >
                <td>
                  <span className="planet-glyph">{p.key === 'asc' || p.key === 'mc' ? '' : p.glyph}</span>
                  <InfoTip label={t(p.name)} title={t(p.name)}>
                    <span>{t(PLANET_INFO[p.key])}</span>
                  </InfoTip>
                  {p.retrograde && <span className="retro">℞</span>}
                </td>
                <td className={`el-${SIGN_ELEMENT[p.sign]}`}>{formatLon(p.lon, t)}</td>
                {housed && <td>
                  <InfoTip label={String(p.house)} title={houseName(t, p.house)}>
                    <span>{t(HOUSE_INFO[p.house - 1])}</span>
                  </InfoTip>
                </td>}
              </tr>
            ))}
          </tbody>
        </table>
        <div>
          <h4 className="overlay-subtitle">
            <TitleMark />
            {syn ? t('双方相位') : t('与本命的相位')}
          </h4>
          {syn && o.aspects.length > 0 && (
            <p className="muted synastry-tally">
              <span className="tone-soft">{t('和谐 {n}', { n: tones('soft') })}</span> ·{' '}
              <span className="tone-hard">{t('紧张 {n}', { n: tones('hard') })}</span> ·{' '}
              <span>{t('合相 {n}', { n: tones('major') })}</span>
            </p>
          )}
          {o.aspects.length === 0 ? (
            <p className="muted">{t('容许度内没有相位。')}</p>
          ) : (
            <div className={`aspect-list${active ? ' has-focus' : ''}`}>
              {o.aspects.map((a) => (
                <span
                  key={a.a.key + a.b.key}
                  className={`aspect-chip tone-${a.type.tone}${hl.cross(a) ? ' on' : ''}`}
                  {...hover({ aspect: a, cross: true })}
                >
                  {overlayName(t, o.kind, t(a.a.name))}
                  <InfoTip className="plain" label={aspectChip(t, a)} title={t(`${a.type.name}相`)}>
                    <span>{t(ASPECT_INFO[a.type.key])}</span>
                  </InfoTip>
                  {natalName(t, o.kind, t(a.b.name))}
                  <small>{a.orb.toFixed(syn ? 1 : 2)}°</small>
                </span>
              ))}
            </div>
          )}
          {syn && !partnerHourless && (
            <>
              <h4 className="overlay-subtitle reverse-title">
                <TitleMark />
                {t('我的星体落在对方的宫位')}
              </h4>
              <div className="house-overlay">
                {o.inPartnerHouses!.map((p) => (
                  <span
                    key={p.key}
                    className={`ho-item${hl.row(p) ? ' on' : ''}`}
                    {...hover({ planet: p.key, layer: 'natal' })}
                  >
                    {t(p.name)}
                    <b>{p.house}</b>
                  </span>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  )
}

/**
 * What is highlighted: a house, a planet of the natal chart or of the overlay
 * (行运 / 推运 / 合盘), or one aspect (within the chart, or overlay to natal).
 */
type Focus =
  | { house: number }
  | { planet: string; layer: 'natal' | 'overlay' }
  | { aspect: Aspect; cross: boolean }
  | null

interface Highlight {
  active: boolean
  /** The house to light up: the focused one, or the focused planet's (natal) house */
  house?: number
  /** Natal table rows: the focused planet, the planets in the focused house, or those an overlay planet aspects */
  row: (p: ChartPoint) => boolean
  /** Natal glyphs on the wheel: also the focused natal planet's aspect partners */
  planet: (p: ChartPoint) => boolean
  /** Natal-to-natal aspects */
  aspect: (a: Aspect) => boolean
  /** Overlay glyphs on the outer ring */
  outer: (p: ChartPoint) => boolean
  /** Overlay card rows */
  outerRow: (p: ChartPoint) => boolean
  /** Overlay-to-natal aspects (lines and chips); a = overlay end, b = natal end */
  cross: (a: Aspect) => boolean
}

const none = () => false

function highlight(chart: StarChart, overlay: Overlay | null, focus: Focus): Highlight {
  if (!focus) return { active: false, row: none, planet: none, aspect: none, outer: none, outerRow: none, cross: none }
  const cross = overlay?.aspects ?? []
  if ('house' in focus) {
    const h = focus.house
    return {
      active: true,
      house: h,
      row: (p) => p.house === h,
      planet: (p) => p.house === h,
      aspect: (a) => a.a.house === h || a.b.house === h,
      outer: (p) => p.house === h,
      outerRow: (p) => p.house === h,
      cross: (a) => a.a.house === h || a.b.house === h,
    }
  }
  if ('aspect' in focus) {
    // One aspect: its line or chip, and the two points at its ends.
    const { a: from, b: to } = focus.aspect
    const same = (x: Aspect) => x.a.key === from.key && x.b.key === to.key
    if (focus.cross)
      return {
        active: true,
        row: (p) => p.key === to.key,
        planet: (p) => p.key === to.key,
        aspect: none,
        outer: (p) => p.key === from.key,
        outerRow: (p) => p.key === from.key,
        cross: same,
      }
    const ends = (p: ChartPoint) => p.key === from.key || p.key === to.key
    return { active: true, row: ends, planet: ends, aspect: same, outer: none, outerRow: none, cross: none }
  }
  const key = focus.planet
  if (focus.layer === 'overlay') {
    // An overlay planet: its natal house, the natal points it aspects, and those aspects.
    const natalPartners = new Set(cross.filter((a) => a.a.key === key).map((a) => a.b.key))
    return {
      active: true,
      house: overlay?.points.find((p) => p.key === key)?.house,
      row: (p) => natalPartners.has(p.key),
      planet: (p) => natalPartners.has(p.key),
      aspect: none,
      outer: (p) => p.key === key,
      outerRow: (p) => p.key === key,
      cross: (a) => a.a.key === key,
    }
  }
  // A natal planet: its house, its natal aspect partners, and the overlay planets aspecting it.
  const partners = new Set(
    chart.aspects.flatMap((a) => (a.a.key === key ? [a.b.key] : a.b.key === key ? [a.a.key] : [])),
  )
  const overlayPartners = new Set(cross.filter((a) => a.b.key === key).map((a) => a.a.key))
  return {
    active: true,
    house: chart.points.find((p) => p.key === key)?.house,
    row: (p) => p.key === key,
    planet: (p) => p.key === key || (!overlay && partners.has(p.key)),
    aspect: (a) => a.a.key === key || a.b.key === key,
    outer: (p) => overlayPartners.has(p.key),
    outerRow: (p) => overlayPartners.has(p.key),
    cross: (a) => a.b.key === key,
  }
}
