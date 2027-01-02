// The 分步推演 in the AI 解读 panel (docs/rfc/RFC-ai-steps.md §7): the layer chain the program worked
// out (shown before any AI call, no key needed), then each layer written by its own request, side by
// side, checked, kept in the 命理库 and reused next time; the 结论 last.
import { useEffect, useRef, useState } from 'react'
import { followStart, assembled, modelOf, needsConclusion, runConclusion, runLayer, sendWith, type SteppedAsk } from '../ai/steps'
import { basisText } from '../i18n'
import type { AiSettings } from '../ai/settings'
import { openLibrary } from '../lib/library/idb'
import { conclusionRecord, layerKey, layerRecord, stepsConclusionKey, type RecordContext } from '../lib/library/record'
import type { ReadingRecord } from '../lib/library/schema'
import { putReplacing, reusable } from '../lib/library/store'
import { layerText, noteOf } from '../lib/reading/requests'
import { layerSources, splitLayer } from '../lib/reading/split'
import type { VerifyResult } from '../lib/reading/verify'
import type { Verdict } from '../lib/steps'
import { stepsText, type Steps } from '../lib/stepsText'
import { useSettings, useT, useTerm } from '../settingsContext'
import { goToOfLayer, goToOfSteps, sameGoTo, type ChartGoTo } from '../lib/chartTime'
import { AiText } from './AiText'
import { drawerCovers, useDrawer } from './RightDrawer'
import { monthDayText } from './BirthForm'
import { Termed } from './AiTerms'
import { MonthStrip } from './AiStrips'
import { RecordNote } from './AiLibrary'

export interface LayerView {
  status: 'waiting' | 'writing' | 'done' | 'error'
  text: string
  check?: VerifyResult
  retried?: boolean
  /** Taken from the 命理库 instead of written now */
  reused?: { createdAt: string; model: string }
  /** The layer above was written again after this one */
  aboveRerun?: boolean
  error?: string
  /** The library's record of it, when kept */
  record?: ReadingRecord
}

export interface SteppedState {
  ask: SteppedAsk
  layers: LayerView[]
  /** null when the reading needs no 结论 (a whole reading) */
  conclusion: LayerView | null
}

const CIRCLED = ['①', '②', '③', '④', '⑤', '⑥']
export const layerName = (s: Steps, i: number) => `${CIRCLED[i]} ${s.layers[i].kind === '本命' ? '本命' : s.layers[i].label}`

/** What a 分步推演 would write now: the layers the 命理库 has (reused, no request) and those to write */
export async function plannedLayers(ask: SteppedAsk, settings: AiSettings, lang: 'zh' | 'en'): Promise<{ reused: number[]; write: number[]; conclusion: boolean }> {
  const s = ask.steps
  const ctx: RecordContext = { chart: ask.chart, schools: ask.schools, lang, model: modelOf(settings), question: ask.about.question?.trim() || undefined }
  const store = await openLibrary()
  const kept = await Promise.all(s.layers.map((l, i) => reusable(store, layerKey(s, i, ctx), l.verdict, l.depth)))
  const reused = s.layers.flatMap((_, i) => (kept[i] ? [i] : []))
  const write = s.layers.flatMap((_, i) => (kept[i] ? [] : [i]))
  const withConclusion = needsConclusion(s, ask.about)
  // the 结论 is reused only when every layer is (as run() does)
  const conclusion = withConclusion && (write.length > 0 || !(await reusable(store, stepsConclusionKey(s, ctx), s.verdict)))
  return { reused, write, conclusion }
}

/**
 * Writes 分步推演, one state for each round of a conversation (RFC-ai-followup §7): each layer at once,
 * reused where the library has it, then the 结论. One round writes at a time: running another stops it.
 */
export function useSteppedReading(settings: AiSettings, lang: 'zh' | 'en', errorText: (err: unknown) => string, stalled: string) {
  const [states, setStates] = useState<Record<number, SteppedState>>({})
  const statesRef = useRef(states)
  statesRef.current = states
  const [busy, setBusy] = useState(false)
  const abort = useRef<AbortController | null>(null)
  useEffect(() => () => abort.current?.abort(), [])

  const setStateOf = (id: number, next: SteppedState | null | ((st: SteppedState | undefined) => SteppedState | undefined)) =>
    setStates((all) => {
      const st = typeof next === 'function' ? next(all[id]) : next
      const { [id]: _gone, ...rest } = all
      return st ? { ...rest, [id]: st } : rest
    })

  /**
   * Writes the reading of round `id`. `force`: 'all' writes every layer again; a layer's index writes only
   * that one (the layers below keep theirs, marked); left out, layers kept in the library are reused.
   * Resolves with the follow-up start and the whole text once done, 'stopped', or null when it failed.
   */
  const run = async (id: number, ask: SteppedAsk, force?: 'all' | number): Promise<{ first: string; text: string } | 'stopped' | null> => {
    abort.current?.abort()
    const controller = new AbortController()
    abort.current = controller
    const signal = controller.signal
    const current = statesRef.current[id] ?? null
    const setLayer = (i: number, view: Partial<LayerView>) =>
      setStateOf(id, (st) => (st ? { ...st, layers: st.layers.map((l, j) => (j === i ? { ...l, ...view } : l)) } : st))
    const setConclusion = (view: Partial<LayerView>) => setStateOf(id, (st) => (st && st.conclusion ? { ...st, conclusion: { ...st.conclusion, ...view } } : st))
    const setState = (st: SteppedState) => setStateOf(id, st)
    const s = ask.steps
    const ctx: RecordContext = { chart: ask.chart, schools: ask.schools, lang, model: modelOf(settings), question: ask.about.question?.trim() || undefined }
    const withConclusion = needsConclusion(s, ask.about)
    const one = typeof force === 'number' ? force : undefined
    const start: SteppedState =
      one !== undefined && current
        ? {
            ...current,
            layers: current.layers.map((l, j) => (j === one ? { status: 'waiting', text: '' } : j > one ? { ...l, aboveRerun: true } : l)),
          }
        : { ask, layers: s.layers.map(() => ({ status: 'waiting', text: '' })), conclusion: withConclusion ? { status: 'waiting', text: '' } : null }
    setState(one !== undefined && start.conclusion && start.conclusion.status !== 'done' ? { ...start, conclusion: { status: 'waiting', text: '' } } : start)
    setBusy(true)
    const store = await openLibrary()
    void store.putChart({ chart: ask.chart, name: ask.name })
    const send = sendWith(settings)
    let wrote = false
    // The texts as they come to stand, for the follow-up conversation
    const texts = start.layers.map((l) => l.text as string | undefined)

    const layer = async (i: number): Promise<string | undefined | false> => {
      if (one !== undefined && i !== one) return start.layers[i].status === 'done' ? noteOf(start.layers[i].text) : false
      const key = layerKey(s, i, ctx)
      if (force === undefined) {
        const kept = await reusable(store, key, s.layers[i].verdict, s.layers[i].depth)
        if (kept) {
          texts[i] = kept.text
          setLayer(i, { status: 'done', text: kept.text, reused: { createdAt: kept.createdAt, model: kept.model }, record: kept })
          return kept.aiSummary || noteOf(kept.text)
        }
      }
      wrote = true
      setLayer(i, { status: 'writing', text: '' })
      let text = ''
      try {
        const a = await runLayer(
          send,
          s,
          i,
          ask.about,
          lang,
          (d, restart) => {
            text = restart ? '' : text + d
            setLayer(i, { text })
          },
          signal,
        )
        let record: ReadingRecord | undefined
        // Only a layer that passed the check is kept (§3.5): one that did not is written again next time
        if (a.check.passed && !a.cut) {
          record = layerRecord(s, i, a.text, ctx)
          await putReplacing(store, record)
        }
        texts[i] = a.text
        setLayer(i, { status: 'done', text: a.text, check: a.check, retried: a.retried, record, reused: undefined, aboveRerun: false })
        return a.note
      } catch (err) {
        if (signal.aborted) {
          setLayer(i, { status: text ? 'done' : 'error', text, error: text ? undefined : errorText(err) })
          return false
        }
        setLayer(i, { status: 'error', error: errorText(err) })
        return false
      }
    }

    const notes = await Promise.all(s.layers.map((_, i) => layer(i)))
    const failed = notes.some((n) => n === false)
    // A layer not written: the 结论 waits for it, and says so
    if (failed && withConclusion && one === undefined && !signal.aborted) setConclusion({ status: 'error', error: stalled })
    let conclusionText: string | undefined
    // After one layer again, the 结论 is written only if it was not (a layer had failed)
    if (withConclusion && !failed && !signal.aborted && (one === undefined || start.conclusion?.status !== 'done')) {
      const key = stepsConclusionKey(s, ctx)
      const kept = !wrote && force === undefined ? await reusable(store, key, s.verdict) : undefined
      if (kept) {
        setConclusion({ status: 'done', text: kept.text, reused: { createdAt: kept.createdAt, model: kept.model }, record: kept })
        conclusionText = kept.text
      } else {
        setConclusion({ status: 'writing', text: '' })
        let text = ''
        try {
          const a = await runConclusion(
            send,
            s,
            notes.map((n) => n || undefined),
            ask.about,
            lang,
            (d, restart) => {
              text = restart ? '' : text + d
              setConclusion({ text })
            },
            signal,
          )
          let record: ReadingRecord | undefined
          if (a.check.passed && !a.cut) {
            record = conclusionRecord(s, a.text, ctx)
            await putReplacing(store, record)
          }
          setConclusion({ status: 'done', text: a.text, check: a.check, retried: a.retried, record, reused: undefined })
          conclusionText = a.text
        } catch (err) {
          setConclusion(signal.aborted && text ? { status: 'done', text } : { status: 'error', error: errorText(err) })
        }
      }
    }
    if (abort.current === controller) {
      abort.current = null
      setBusy(false)
    }
    if (signal.aborted) return 'stopped'
    if (failed) return null
    conclusionText ??= start.conclusion?.text || undefined
    return { first: followStart(s, ask.about), text: assembled(s, texts, conclusionText) }
  }

  /**
   * A round kept from an earlier visit drawn again from the 命理库, no request sent (§6.1): its layers
   * and 结论 as the library has them; false (nothing set) when any is missing, and the round's kept
   * text is shown instead.
   */
  const restore = async (id: number, ask: SteppedAsk): Promise<boolean> => {
    const s = ask.steps
    const ctx: RecordContext = { chart: ask.chart, schools: ask.schools, lang, model: modelOf(settings), question: ask.about.question?.trim() || undefined }
    try {
      const store = await openLibrary()
      const layers = await Promise.all(s.layers.map((l, i) => reusable(store, layerKey(s, i, ctx), l.verdict, l.depth)))
      const withConclusion = needsConclusion(s, ask.about)
      const c = withConclusion ? await reusable(store, stepsConclusionKey(s, ctx), s.verdict) : undefined
      if (layers.some((l) => !l) || (withConclusion && !c)) return false
      const view = (r: ReadingRecord): LayerView => ({ status: 'done', text: r.text, record: r })
      setStateOf(id, { ask, layers: layers.map((r) => view(r!)), conclusion: c ? view(c) : null })
      return true
    } catch {
      return false
    }
  }

  const stop = () => abort.current?.abort()
  const updateRecord = (id: number, target: number, record: ReadingRecord) =>
    setStateOf(id, (st) =>
      !st
        ? st
        : target < 0
          ? st.conclusion
            ? { ...st, conclusion: { ...st.conclusion, record } }
            : st
          : { ...st, layers: st.layers.map((l, j) => (j === target ? { ...l, record } : l)) },
    )
  /** Every round's state let go (another chart, the conversation cleared) */
  const clear = () => setStates({})
  return { states, setStateOf, busy, run, restore, stop, updateRecord, clear }
}

// 方向 in five tones (docs/DESIGN.md「方向五档色」): each always with its word and a mark, never colour alone
const TONE: Record<Verdict, string> = { 助力: 'p2', 偏助力: 'p1', 平: 'z0', 偏阻力: 'n1', 阻力: 'n2' }
const MARK: Record<Verdict, string> = { 助力: '++', 偏助力: '+', 平: '·', 偏阻力: '−', 阻力: '−−' }
/** The class that puts a 方向's colour in --tone */
export const toneClass = (v: Verdict) => `t-${TONE[v]}`

/** A 方向 as a small label: its mark and word in its tone */
export function Tone({ verdict, near }: { verdict: Verdict; near?: Verdict }) {
  const t = useT()
  return (
    <span className={`verdict-badge ${toneClass(verdict)}`} title={near ? t('接近{verdict}', { verdict: t(near) }) : undefined}>
      <span className="tone-mark" aria-hidden="true">
        {MARK[verdict]}
      </span>
      {t(verdict)}
    </span>
  )
}

/** Where 本命 stands, in place of a 方向: the day master's strength, or the 命宫's */
const natalWord = (t: ReturnType<typeof useT>, s: Steps) =>
  s.system === 'bazi' ? s.hourUnknown && s.hourUnknown.sameSide < 12 ? t('旺衰要看时辰') : t('日主{band}', { band: t(s.basis.strength.band) }) : t(`命宫${s.natal.soul.band}`)

/** Where a layer's writing stands, marked on its cell in the rail while the layers are folded */
export type RailMark = 'writing' | 'error' | 'bad'
const railMark = (v: LayerView): RailMark | undefined =>
  v.status === 'writing' ? 'writing' : v.status === 'error' ? 'error' : v.status === 'done' && v.check && !v.check.passed ? 'bad' : undefined

/**
 * The layers side by side, each with the program's 方向 in its tone: shown before anything is written,
 * and over the reading, where a click opens that layer under the rail (one at a time) and a second
 * click folds it again
 */
export function LayerRail({
  steps,
  open = null,
  onPick,
  panel,
  marks,
  shownAt = -1,
}: {
  steps: Steps
  /** The layer the chart page is showing now (followed from here), marked ◂ */
  shownAt?: number
  /** The layer opened under the rail */
  open?: number | null
  onPick?: (i: number) => void
  /** The id of the panel a cell opens */
  panel?: string
  marks?: (RailMark | undefined)[]
}) {
  const t = useT()
  return (
    <nav className="ai-rail" aria-label={t('推演层次')}>
      {steps.layers.map((l, i) => {
        const v = l.kind === '本命' ? null : l.verdict
        const mark = marks?.[i]
        const inner = (
          <>
            <span className="nm">
              {t(l.kind)}
              {mark && (
                <span className={`ai-rail-mark ${mark}`} title={mark === 'writing' ? t('正在写') : mark === 'error' ? t('这一层没写成') : t('未通过核对')}>
                  {mark === 'writing' ? '…' : '!'}
                </span>
              )}
              {shownAt === i && (
                <span className="ai-rail-shown" title={t('左边正在看')} aria-label={t('左边正在看')}>
                  ◂
                </span>
              )}
            </span>
            {l.ganzhi && <span className="gz">{l.ganzhi}</span>}
            <span className="vd">
              {v ? (
                <>
                  <span aria-hidden="true">{MARK[v]}</span> {t(v)}
                </>
              ) : (
                natalWord(t, steps)
              )}
            </span>
          </>
        )
        const cls = `ai-rail-step${v ? ` ${toneClass(v)}` : ' natal'}${open === i ? ' on' : ''}`
        return onPick ? (
          <button key={l.period} type="button" className={cls} aria-expanded={open === i} aria-controls={panel} onClick={() => onPick(i)}>
            {inner}
          </button>
        ) : (
          <span key={l.period} className={cls}>
            {inner}
          </span>
        )
      })}
    </nav>
  )
}

/** A time the 解读 can show on the chart, in the page's language: 「甲申运」「2027丁未年」「癸卯月」「3月10日」 */
export function useGoToText() {
  const t = useT()
  const term = useTerm()
  const { language } = useSettings()
  return (g: ChartGoTo) => {
    const gz = term(g.ganzhi ?? '')
    switch (g.level) {
      case 'decade':
        // a 紫微 大限 by its palace's 干支: 「大限甲申」; a 八字 大运: 「甲申运」
        return g.system === 'ziwei' ? `${term('大限')}${gz}` : `${gz}${term('运')}`
      case 'year':
        return t('{year}{ganzhi}年', { year: g.at.year, ganzhi: gz })
      case 'month':
        return t('{ganzhi}月', { ganzhi: gz })
      default:
        return monthDayText(language, g.at.month, g.at.day)
    }
  }
}

/** The chart page's side of a reading (AiAsk.goTo, .shown): how it shows a time, and what it shows now */
export interface ChartFollow {
  goTo: (g: ChartGoTo) => void
  shown: ChartGoTo | null
}

/**
 * 「左边看 … ←」: shows a time on the chart page (docs/rfc/RFC-ai-date-sync.md §3.2). Where the drawer
 * lies over the page it folds first and reads 「回到盘上看 …」; the time the page shows now is said, not
 * offered again. `what` names it in place of the time: this layer, this month.
 */
export function ChartLink({ target, follow, what }: { target: ChartGoTo | null; follow?: ChartFollow; what?: 'layer' | 'month' }) {
  const t = useT()
  const text = useGoToText()
  const drawer = useDrawer()
  if (!target || !follow) return null
  if (sameGoTo(target, follow.shown)) return <span className="ai-chart-link shown">◂ {t('左边正在看')}</span>
  // as it will lie once the time is shown: a full drawer goes back to half first (RFC-ai-followup §2.3),
  // beside the page on a wide screen, so the button reads 左边看 there at either width
  const covers = drawerCovers('half')
  const label =
    what === 'layer'
      ? covers
        ? t('回到盘上看这一层')
        : t('左边看这一层 ←')
      : what === 'month'
        ? covers
          ? t('回到盘上看这个月')
          : t('左边看这个月 ←')
        : covers
          ? t('回到盘上看 {what}', { what: text(target) })
          : t('左边看 {what} ←', { what: text(target) })
  return (
    <button
      type="button"
      className="ghost ai-chart-link"
      onClick={() => {
        if (covers) drawer?.setOpen(false)
        follow.goTo(target)
      }}
    >
      {label}
    </button>
  )
}

/** The 结论's text without its fixed opening (the 方向 is in the label beside it) */
const conclusionBody = (text: string) => text.replace(/^[\s#>*_]*结论\**[：:]\s*[^。\n]*。\s*/, '')
/** Its first line, for the 结论 folded to a line (and a reading folded in the history) */
export const firstLine = (text: string) =>
  conclusionBody(text)
    .split('\n')
    .map((x) => x.replace(/[*_#>]/g, '').trim())
    .find(Boolean) ?? ''

const md = (iso: string) => {
  const d = new Date(iso)
  return { month: d.getMonth() + 1, day: d.getDate() }
}

/**
 * The written reading. The layer rail stays at the top of the panel; every layer is folded into it,
 * and a click on a cell opens that one layer right under the rail (another click, or its 收起, folds
 * it), so the 结论 under them has the room. In 详细 the layer asked about starts open, with its
 * reasons and the program's basis. A reading without a 结论 (the whole 本命) starts with its layer open.
 */
export function SteppedView({
  state,
  full,
  busy,
  onRerun,
  onNoted,
  model,
  onMonth,
  follow,
  round = 0,
}: {
  state: SteppedState
  /** The round of the conversation it is (its panel's id is its own) */
  round?: number
  /** The chart page beside: a time shown on it from here; left out, no such buttons */
  follow?: ChartFollow
  /** A 流月 of the strip read on its own (the steps run again for that month); left out, no button */
  onMonth?: (m: { year: number; month: number }) => void
  /** The model writing now: a reused layer written by another is named */
  model: string
  full: boolean
  busy: boolean
  onRerun: (i: number) => void
  onNoted: (target: number, r: ReadingRecord) => void
}) {
  const t = useT()
  const { language } = useSettings()
  const s = state.ask.steps
  const c = state.conclusion
  const head = useRef<HTMLDivElement>(null)
  const layerBox = useRef<HTMLDivElement>(null)
  const first = full || !c ? s.layers.length - 1 : null
  // the layer opened under the rail (null: all folded)
  const [open, setOpen] = useState<number | null>(first)
  // the 结论 folded by hand: kept till the next reading
  const [folded, setFolded] = useState(false)
  useEffect(() => {
    setFolded(false)
    setOpen(first)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.ask, full])
  const panelId = `ai-layer-${state.ask.chart}-${round}`
  const pick = (i: number) => {
    const next = open === i ? null : i
    setOpen(next)
    // a layer opened from far down: brought up under the rail
    if (next === null) return
    requestAnimationFrame(() => {
      const panel = layerBox.current?.closest('.right-drawer-panel') as HTMLElement | null
      const box = layerBox.current
      if (!panel || !box || !head.current) return
      const under = head.current.getBoundingClientRect().bottom
      const top = box.getBoundingClientRect().top
      if (top < under - 1) panel.scrollTo({ top: panel.scrollTop + top - under - 8, behavior: 'smooth' })
    })
  }
  const line = c?.text ? firstLine(c.text) : ''
  const lineText = line || (c?.status === 'writing' ? t('正在推演…') : t('各层写完后写结论'))
  return (
    <div className="ai-steps">
      <div className="ai-steps-head" ref={head}>
        <LayerRail
          steps={s}
          open={open}
          onPick={pick}
          panel={panelId}
          marks={state.layers.map(railMark)}
          shownAt={follow ? s.layers.findIndex((l) => sameGoTo(goToOfLayer(l, s.system), follow.shown)) : -1}
        />
      </div>
      <div ref={layerBox} id={panelId} className="ai-layer-box">
        {open !== null && (
          <LayerCard
            key={s.layers[open].period}
            s={s}
            i={open}
            view={state.layers[open]}
            full={full}
            busy={busy}
            model={model}
            onRerun={onRerun}
            onNoted={onNoted}
            onClose={() => setOpen(null)}
            follow={follow}
          />
        )}
      </div>
      {c && (
        <section className={`ai-conclusion${folded ? ' compact' : ''}`} aria-label={t('结论')}>
          <div className="ai-conclusion-head">
            <span className="ai-conclusion-title">{t('结论')}</span>
            <Tone verdict={s.verdict} near={s.near} />
            {folded ? (
              <span className="ai-conclusion-line">{lineText}</span>
            ) : (
              <>
                <LayerMarks view={c} />
                {c.record && <RecordNote record={c.record} onSaved={(r) => onNoted(-1, r)} />}
              </>
            )}
            <button type="button" className="ghost ai-fold" aria-expanded={!folded} onClick={() => setFolded(!folded)}>
              {folded ? t('展开') : t('收起')}
            </button>
          </div>
          {!folded && (
            <div className="ai-conclusion-body">
              {follow && goToOfSteps(s) && (
                <div className="ai-conclusion-go">
                  <ChartLink target={goToOfSteps(s)} follow={follow} />
                </div>
              )}
              {c.status === 'done' && c.check && !c.check.passed && <CheckProblems check={c.check} rerun={t('可以点「全部重推」')} />}
              {c.status === 'error' ? (
                <p className="ai-error">{c.error}</p>
              ) : c.text ? (
                <AiText text={conclusionBody(c.text)} />
              ) : (
                <p className="muted ai-thinking">{c.status === 'writing' ? t('正在推演…') : t('各层写完后写结论')}</p>
              )}
            </div>
          )}
        </section>
      )}
      {s.system === 'bazi' && s.months && s.when.kind === 'year' && <MonthStrip year={s.when.year} months={s.months} onMonth={onMonth} follow={follow} />}
      {full && (
        <details className="ai-basis-text">
          <summary>{t('整份程序依据')}</summary>
          <pre>{basisText(language, stepsText(s))}</pre>
        </details>
      )}
    </div>
  )
}

/**
 * One layer, opened from the rail: its name and 方向, the 小结, then 为什么, 要留意 and 能做的 (written
 * since rules version 3; an older layer has neither, and they are not shown), and the program's basis
 * with its sources and the check (open in 详细).
 */
function LayerCard({
  s,
  i,
  view: v,
  full,
  busy,
  model,
  onRerun,
  onNoted,
  onClose,
  follow,
}: {
  follow?: ChartFollow
  s: Steps
  i: number
  view: LayerView
  full: boolean
  busy: boolean
  model: string
  onRerun: (i: number) => void
  onNoted: (target: number, r: ReadingRecord) => void
  onClose: () => void
}) {
  const t = useT()
  const { language } = useSettings()
  const l = s.layers[i]
  const parts = v.text ? splitLayer(v.text) : null
  // the sections only once the layer is written: while streaming a half line would flicker
  const done = v.status === 'done'
  return (
    <article className="ai-layer" data-layer={i} aria-label={layerName(s, i)}>
      <header className="ai-layer-head">
        <h4 className="ai-layer-name">{layerName(s, i)}</h4>
        {l.kind !== '本命' && <Tone verdict={l.verdict} />}
        <LayerMarks view={v} />
        {v.reused && (
          <span className="ai-layer-note muted">
            {t('沿用 {month}月{day}日的推演', md(v.reused.createdAt))}
            {v.reused.model !== model && ` · ${v.reused.model}`}
          </span>
        )}
        {v.aboveRerun && <span className="ai-layer-note muted">{t('上一层已重推')}</span>}
        <span className="ai-layer-tools">
          <ChartLink target={goToOfLayer(l, s.system)} follow={follow} what="layer" />
          {(v.status === 'done' || v.status === 'error') && !busy && (
            <button type="button" className="ghost ai-rerun" title={t('重推这一层')} aria-label={t('重推这一层')} onClick={() => onRerun(i)}>
              ↻
            </button>
          )}
          <button type="button" className="ghost ai-fold" onClick={onClose}>
            {t('收起')}
          </button>
        </span>
      </header>
      <LayerGist view={v} />
      {v.status === 'done' && v.check && !v.check.passed && <CheckProblems check={v.check} rerun={t('可以点 ↻ 重推')} />}
      {v.status === 'error' ? (
        <p className="ai-error">{v.error}</p>
      ) : v.text && reasonsOf(v.text) ? (
        <details className="ai-part ai-why" open>
          <summary>{t('为什么')}</summary>
          <AiText text={reasonsOf(v.text)} />
        </details>
      ) : null}
      {done && parts?.watch && (
        <section className="ai-part">
          <h5>{t('要留意')}</h5>
          <p>
            <Termed text={parts.watch} />
          </p>
        </section>
      )}
      {done && parts?.todo && (
        <section className="ai-part">
          <h5>{t('能做的')}</h5>
          <p>
            <Termed text={parts.todo} />
          </p>
        </section>
      )}
      <details className="ai-layer-ref" open={full}>
        <summary>{t('程序算的依据')}</summary>
        <pre>{basisText(language, layerText(s, i))}</pre>
        <ul className="ai-layer-sources muted">
          {layerSources(s, i, language === 'en' ? 'en' : 'zh').map((x) => (
            <li key={x}>
              {t('出处')}：{x}
            </li>
          ))}
        </ul>
        {v.status === 'done' && v.check && (
          <p className={`ai-check ${v.check.passed ? 'ok' : 'bad'}`}>
            {v.check.passed ? t('已核对引用') : t('未通过核对')}
            {v.retried && v.check.passed ? ` · ${t('第一次没通过，重推了一次')}` : ''}
          </p>
        )}
        {v.check && !v.check.passed && v.check.problems.length > 0 && <CheckDetails check={v.check} />}
      </details>
      {v.record && (
        <div className="ai-layer-meta">
          <RecordNote record={v.record} onSaved={(r) => onNoted(i, r)} />
        </div>
      )}
    </article>
  )
}

/** The line under a folded layer's name: its 小结, or where it stands while not written yet */
function LayerGist({ view }: { view: LayerView }) {
  const t = useT()
  if (view.status === 'error') return <span className="ai-layer-gist ai-error">{t('这一层没写成，点 ↻ 重试')}</span>
  if (view.status === 'waiting') return <span className="ai-layer-gist muted">{t('等待中…')}</span>
  const parts = view.text ? splitLayer(view.text) : null
  const gist = parts ? parts.summary || (view.status === 'done' ? parts.leadRest : '') : view.status === 'done' ? noteOf(view.text)?.replace(/^小结[：:]\s*/, '') : ''
  if (gist) return <span className="ai-layer-gist">{gist}</span>
  return <span className="ai-layer-gist muted ai-thinking">{view.status === 'writing' ? t('正在写，写完显示小结…') : t('展开看全文')}</span>
}

/** What the AI gave as reasons (the opening and 小结 are already in the row), '' for a layer written in
 *  one sentence; a text without the fixed markers whole */
function reasonsOf(text: string): string {
  const parts = splitLayer(text)
  if (!parts) return text
  return [parts.leadRest && !parts.reasons.startsWith(parts.leadRest) ? `${parts.leadRest}。` : '', parts.reasons].filter(Boolean).join('\n\n')
}

/**
 * What did not pass the check, in plain words (CheckResult.plain), each with how to fix it when
 * writing again may: shown over the answer. The checks' own details stay in the 依据 below.
 */
export function CheckProblems({ check, rerun }: { check: VerifyResult; rerun: string }) {
  const t = useT()
  const lines = check.problems.filter((p) => p.plain)
  if (!lines.length) return null
  return (
    <ul className="ai-check-plain" role="note">
      {lines.map((p) => (
        <li key={p.id}>
          {t(p.plain!.text, p.plain!.vars)}
          {p.plain!.rerun ? `${t('，')}${rerun}` : ''}
        </li>
      ))}
    </ul>
  )
}

/** The checks' own findings, as the program wrote them (for those who read the 依据) */
export function CheckDetails({ check }: { check: VerifyResult }) {
  const t = useT()
  // The details are written for the AI, in Chinese: in English the plain words stand in for them
  const en = useSettings().language === 'en'
  return (
    <details className="ai-check-details muted">
      <summary>{t('核对细节')}</summary>
      <ul className="ai-check-problems">
        {check.problems.map((p) => (
          <li key={p.id}>
            {p.id} · {en && p.plain ? t(p.plain.text, p.plain.vars) : p.detail}
          </li>
        ))}
      </ul>
    </details>
  )
}

/** 已核对引用 / 未通过核对 on a written layer */
function LayerMarks({ view }: { view: LayerView }) {
  const t = useT()
  if (view.status !== 'done' || !view.check) return null
  return view.check.passed ? (
    <span className="ai-check ok" title={view.retried ? t('第一次没通过，重推了一次') : undefined}>
      {t('已核对引用')}
    </span>
  ) : (
    <span className="ai-check bad">{t('未通过核对')}</span>
  )
}

