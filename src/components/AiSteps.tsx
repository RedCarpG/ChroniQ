// The 分步推演 in the AI 解读 panel (docs/rfc/RFC-ai-steps.md §7): the layer chain the program worked
// out (shown before any AI call, no key needed), then each layer written by its own request, side by
// side, checked, kept in the 命理库 and reused next time; the 结论 last.
import { useEffect, useRef, useState } from 'react'
import { followStart, assembled, modelOf, needsConclusion, runConclusion, runLayer, sendWith, type SteppedAsk } from '../ai/steps'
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
import { useSettings, useT } from '../settingsContext'
import { AiText } from './AiText'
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

/** Writes a 分步推演: each layer at once, reused where the library has it, then the 结论 */
export function useSteppedReading(settings: AiSettings, lang: 'zh' | 'en', errorText: (err: unknown) => string, stalled: string) {
  const [state, setState] = useState<SteppedState | null>(null)
  const [busy, setBusy] = useState(false)
  const abort = useRef<AbortController | null>(null)
  useEffect(() => () => abort.current?.abort(), [])

  const setLayer = (i: number, view: Partial<LayerView>) =>
    setState((st) => (st ? { ...st, layers: st.layers.map((l, j) => (j === i ? { ...l, ...view } : l)) } : st))
  const setConclusion = (view: Partial<LayerView>) => setState((st) => (st && st.conclusion ? { ...st, conclusion: { ...st.conclusion, ...view } } : st))

  /**
   * Writes the reading. `force`: 'all' writes every layer again; a layer's index writes only that one
   * (the layers below keep theirs, marked); left out, layers kept in the library are reused.
   * Resolves with the follow-up start and the whole text once done, or null when stopped or failed.
   */
  const run = async (ask: SteppedAsk, force?: 'all' | number, current: SteppedState | null = null): Promise<{ first: string; text: string } | null> => {
    abort.current?.abort()
    const controller = new AbortController()
    abort.current = controller
    const signal = controller.signal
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
        const kept = await reusable(store, key, s.layers[i].verdict)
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
    if (failed || signal.aborted) return null
    conclusionText ??= start.conclusion?.text || undefined
    return { first: followStart(s, ask.about), text: assembled(s, texts, conclusionText) }
  }

  const stop = () => abort.current?.abort()
  const updateRecord = (target: number, record: ReadingRecord) =>
    target < 0 ? setConclusion({ record }) : setLayer(target, { record })
  return { state, setState, busy, run, stop, updateRecord }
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
  s.system === 'bazi' ? t('日主{band}', { band: t(s.basis.strength.band) }) : t('命宫{band}', { band: t(s.natal.soul.band) })

/**
 * The layers side by side, each with the program's 方向 in its tone: shown before anything is written,
 * and over the reading, where the layer being read is lit and a click goes to it
 */
export function LayerRail({ steps, active = -1, onPick }: { steps: Steps; active?: number; onPick?: (i: number) => void }) {
  const t = useT()
  return (
    <nav className="ai-rail" aria-label={t('推演层次')}>
      {steps.layers.map((l, i) => {
        const v = l.kind === '本命' ? null : l.verdict
        const inner = (
          <>
            <span className="nm">{t(l.kind)}</span>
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
        const cls = `ai-rail-step${v ? ` ${toneClass(v)}` : ' natal'}${active === i ? ' on' : ''}`
        return onPick ? (
          <button key={l.period} type="button" className={cls} aria-current={active === i ? 'step' : undefined} onClick={() => onPick(i)}>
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

/** The 结论's text without its fixed opening (the 方向 is in the label beside it) */
const conclusionBody = (text: string) => text.replace(/^[\s#>*_]*结论\**[：:]\s*[^。\n]*。\s*/, '')
/** Its first line, for the 结论 folded to a line */
const firstLine = (text: string) =>
  conclusionBody(text)
    .split('\n')
    .map((x) => x.replace(/[*_#>]/g, '').trim())
    .find(Boolean) ?? ''

const md = (iso: string) => {
  const d = new Date(iso)
  return { month: d.getMonth() + 1, day: d.getDate() }
}

/**
 * The written reading. The layer rail stays at the top of the panel while it is read (the layer
 * under it lit, a click goes there); the 结论 under it, which can be folded by hand. Once the 结论
 * is scrolled past, a line of it hangs under the rail (over the text, so nothing moves). Under them
 * each layer, folded in 简洁, then the program's basis.
 */
export function SteppedView({
  state,
  full,
  busy,
  onRerun,
  onNoted,
  model,
  onMonth,
}: {
  state: SteppedState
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
  const s = state.ask.steps
  const root = useRef<HTMLDivElement>(null)
  const head = useRef<HTMLDivElement>(null)
  const card = useRef<HTMLElement>(null)
  // the layer being read (-1: still over the 结论), and whether the 结论 is scrolled past
  const [active, setActive] = useState(-1)
  const [past, setPast] = useState(false)
  // the 结论 folded by hand: kept till the next reading
  const [folded, setFolded] = useState(false)
  useEffect(() => setFolded(false), [state.ask])
  const id = (i: number) => `ai-layer-${state.ask.chart}-${i}`
  const panelOf = () => root.current?.closest('.right-drawer-panel') as HTMLElement | null
  // how far down the head (and the line hanging under it) reaches
  const headBottom = (panel: HTMLElement) => panel.getBoundingClientRect().top + (head.current?.offsetHeight ?? 0) - 16

  useEffect(() => {
    const panel = panelOf()
    if (!panel) return
    const onScroll = () => {
      const bottom = headBottom(panel)
      const gone = !!card.current && card.current.getBoundingClientRect().bottom < bottom + 8
      setPast(gone)
      const layers = [...(root.current?.querySelectorAll<HTMLElement>('.ai-layer') ?? [])]
      let on = -1
      // a layer counts as read once its top is under the head and the hanging line
      if (gone || !card.current) layers.forEach((el, i) => el.getBoundingClientRect().top <= bottom + 64 && (on = i))
      // at the end of the panel the last layer is the one being read
      if (on >= 0 && panel.scrollTop + panel.clientHeight >= panel.scrollHeight - 4) on = layers.length - 1
      setActive(on)
    }
    onScroll()
    panel.addEventListener('scroll', onScroll, { passive: true })
    return () => panel.removeEventListener('scroll', onScroll)
  }, [state, folded])

  const scrollTo = (el: HTMLElement, gap: number) => {
    const panel = panelOf()
    if (!panel) return el.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    panel.scrollTo({ top: panel.scrollTop + el.getBoundingClientRect().top - headBottom(panel) - gap, behavior: 'smooth' })
  }
  const jump = (i: number) => {
    const el = document.getElementById(id(i)) as HTMLDetailsElement | null
    if (!el) return
    el.open = true
    // under the line that will hang there
    scrollTo(el, card.current ? 56 : 8)
  }
  const back = () => {
    setFolded(false)
    if (card.current) scrollTo(card.current, 8)
  }
  const c = state.conclusion
  const line = c?.text ? firstLine(c.text) : ''
  const lineText = line || (c?.status === 'writing' ? t('正在推演…') : t('各层写完后写结论'))
  return (
    <div className="ai-steps" ref={root}>
      <div className="ai-steps-head" ref={head}>
        <LayerRail steps={s} active={active} onPick={jump} />
        {c && past && (
          <div className="ai-conclusion-pin">
            <span className="ai-conclusion-title">{t('结论')}</span>
            <Tone verdict={s.verdict} near={s.near} />
            <span className="ai-conclusion-line">{lineText}</span>
            <button type="button" className="ghost ai-fold" onClick={back}>
              {t('回到结论')}
            </button>
          </div>
        )}
      </div>
      {c && (
        <section ref={card} className={`ai-conclusion${folded ? ' compact' : ''}`} aria-label={t('结论')}>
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
      {s.system === 'bazi' && s.months && s.when.kind === 'year' && <MonthStrip year={s.when.year} months={s.months} onMonth={onMonth} />}
      {s.layers.map((l, i) => (
        <LayerCard
          key={l.period}
          s={s}
          i={i}
          view={state.layers[i]}
          id={id(i)}
          // the layer asked about shows why; the layers above only their 小结 (all open in 详细)
          open={full || i === s.layers.length - 1}
          full={full}
          busy={busy}
          model={model}
          onRerun={onRerun}
          onNoted={onNoted}
        />
      ))}
      {full && (
        <details className="ai-basis-text">
          <summary>{t('整份程序依据')}</summary>
          <pre>{stepsText(s)}</pre>
        </details>
      )}
    </div>
  )
}

/**
 * One layer: its name and 方向, the 小结, then 为什么 (folded but for the layer asked about), 要留意 and
 * 能做的 (written since rules version 3; an older layer has neither, and they are not shown), and the
 * program's basis with its sources and the check.
 */
function LayerCard({
  s,
  i,
  view: v,
  id,
  open,
  full,
  busy,
  model,
  onRerun,
  onNoted,
}: {
  s: Steps
  i: number
  view: LayerView
  id: string
  open: boolean
  full: boolean
  busy: boolean
  model: string
  onRerun: (i: number) => void
  onNoted: (target: number, r: ReadingRecord) => void
}) {
  const t = useT()
  const { language } = useSettings()
  const l = s.layers[i]
  const parts = v.text ? splitLayer(v.text) : null
  // the sections only once the layer is written: while streaming a half line would flicker
  const done = v.status === 'done'
  return (
    <article id={id} className="ai-layer" data-layer={i}>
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
        {(v.status === 'done' || v.status === 'error') && !busy && (
          <button type="button" className="ghost ai-rerun" title={t('重推这一层')} aria-label={t('重推这一层')} onClick={() => onRerun(i)}>
            ↻
          </button>
        )}
      </header>
      <LayerGist view={v} />
      {v.status === 'done' && v.check && !v.check.passed && <CheckProblems check={v.check} rerun={t('可以点 ↻ 重推')} />}
      {v.status === 'error' ? (
        <p className="ai-error">{v.error}</p>
      ) : v.text ? (
        <details className="ai-part ai-why" open={open}>
          <summary>{t('为什么')}</summary>
          <LayerReasons text={v.text} />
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
        <pre>{layerText(s, i)}</pre>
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

/** A layer opened: what the AI gave as reasons (the opening and 小结 are already in the row); a text
 *  without the fixed markers is shown whole */
function LayerReasons({ text }: { text: string }) {
  const parts = splitLayer(text)
  if (!parts) return <AiText text={text} />
  const body = [parts.leadRest && !parts.reasons.startsWith(parts.leadRest) ? `${parts.leadRest}。` : '', parts.reasons].filter(Boolean).join('\n\n')
  return body ? <AiText text={body} /> : null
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
  return (
    <details className="ai-check-details muted">
      <summary>{t('核对细节')}</summary>
      <ul className="ai-check-problems">
        {check.problems.map((p) => (
          <li key={p.id}>
            {p.id} · {p.detail}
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

