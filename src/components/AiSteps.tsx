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

/** A 方向 word as a small badge: 助力 one colour, 阻力 another, 平 the text's */
export function VerdictBadge({ verdict, near }: { verdict: Verdict; near?: Verdict }) {
  const t = useT()
  const tone = verdict.includes('助力') ? 'good' : verdict.includes('阻力') ? 'bad' : 'even'
  return (
    <span className={`verdict-badge ${tone}`} title={near ? t('接近{verdict}', { verdict: t(near) }) : undefined}>
      {t(verdict)}
    </span>
  )
}

/** The layers in a line, each with the program's 方向: shown before anything is written */
export function LayerChain({ steps, onPick }: { steps: Steps; onPick?: (i: number) => void }) {
  const t = useT()
  return (
    <p className="ai-chain" aria-label={t('推演层次')}>
      {steps.layers.map((l, i) => (
        <span key={l.period} className="ai-chain-step">
          {i > 0 && <span className="ai-chain-arrow">→</span>}
          <button type="button" className="ai-chain-name" onClick={() => onPick?.(i)} disabled={!onPick}>
            {l.kind === '本命'
              ? steps.system === 'bazi'
                ? `${t('本命')} ${steps.basis.strength.band}`
                : `${t('本命')} ${t('命宫')}${steps.natal.soul.band}`
              : l.label.split('（')[0]}
          </button>
          {l.kind !== '本命' && <VerdictBadge verdict={l.verdict} />}
        </span>
      ))}
    </p>
  )
}

const md = (iso: string) => {
  const d = new Date(iso)
  return { month: d.getMonth() + 1, day: d.getDate() }
}

/** The written reading: the 结论 (always open), the chain, each layer folded, the program's basis */
export function SteppedView({
  state,
  full,
  busy,
  onRerun,
  onNoted,
  model,
}: {
  state: SteppedState
  /** The model writing now: a reused layer written by another is named */
  model: string
  full: boolean
  busy: boolean
  onRerun: (i: number) => void
  onNoted: (target: number, r: ReadingRecord) => void
}) {
  const t = useT()
  const s = state.ask.steps
  const { language } = useSettings()
  const id = (i: number) => `ai-layer-${state.ask.chart}-${i}`
  const jump = (i: number) => {
    const el = document.getElementById(id(i)) as HTMLDetailsElement | null
    if (el) {
      el.open = true
      el.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    }
  }
  const c = state.conclusion
  return (
    <div className="ai-steps">
      {c && (
        <div className="ai-conclusion">
          <div className="ai-conclusion-head">
            <span>{t('结论')}</span>
            <VerdictBadge verdict={s.verdict} near={s.near} />
            <LayerMarks view={c} />
            {c.record && <RecordNote record={c.record} onSaved={(r) => onNoted(-1, r)} />}
          </div>
          {c.status === 'done' && c.check && !c.check.passed && <CheckProblems check={c.check} rerun={t('可以点「全部重推」')} />}
          {c.status === 'done' ? (
            <AiText text={c.text} />
          ) : c.status === 'error' ? (
            <p className="ai-error">{c.error}</p>
          ) : c.text ? (
            <AiText text={c.text} />
          ) : (
            <p className="muted ai-thinking">{c.status === 'writing' ? t('正在推演…') : t('各层写完后写结论')}</p>
          )}
        </div>
      )}
      <LayerChain steps={s} onPick={jump} />
      {s.layers.map((l, i) => {
        const v = state.layers[i]
        return (
          <details key={l.period} id={id(i)} className="ai-layer" open={full}>
            <summary>
              <span className="ai-layer-name">{layerName(s, i)}</span>
              {l.kind !== '本命' && <VerdictBadge verdict={l.verdict} />}
              <LayerMarks view={v} />
              {v.reused && (
                <span className="ai-layer-note muted">
                  {t('沿用 {month}月{day}日的推演', md(v.reused.createdAt))}
                  {v.reused.model !== model && ` · ${v.reused.model}`}
                </span>
              )}
              {v.aboveRerun && <span className="ai-layer-note muted">{t('上一层已重推')}</span>}
              {(v.status === 'done' || v.status === 'error') && !busy && (
                <button
                  type="button"
                  className="ghost ai-rerun"
                  title={t('重推这一层')}
                  aria-label={t('重推这一层')}
                  onClick={(e) => {
                    // not a click on the summary: the layer stays as folded
                    e.preventDefault()
                    onRerun(i)
                  }}
                >
                  ↻
                </button>
              )}
              <LayerGist view={v} />
            </summary>
            {v.record && (
              <div className="ai-layer-meta">
                <RecordNote record={v.record} onSaved={(r) => onNoted(i, r)} />
              </div>
            )}
            {v.status === 'done' && v.check && !v.check.passed && <CheckProblems check={v.check} rerun={t('可以点 ↻ 重推')} />}
            {v.status === 'error' ? (
              <p className="ai-error">{v.error}</p>
            ) : v.text ? (
              <LayerReasons text={v.text} />
            ) : (
              <p className="muted ai-thinking">{v.status === 'writing' ? t('正在推演…') : t('等待中…')}</p>
            )}
            <div className="ai-layer-ref">
              <p className="ai-layer-ref-title">{t('程序算的依据')}</p>
              <pre>{layerText(s, i)}</pre>
              <ul className="ai-layer-sources muted">
                {layerSources(s, i, language === 'en' ? 'en' : 'zh').map((x) => (
                  <li key={x}>{t('出处')}：{x}</li>
                ))}
              </ul>
              {v.status === 'done' && v.check && (
                <p className={`ai-check ${v.check.passed ? 'ok' : 'bad'}`}>
                  {v.check.passed ? t('已核对引用') : t('未通过核对')}
                  {v.retried && v.check.passed ? ` · ${t('第一次没通过，重推了一次')}` : ''}
                </p>
              )}
              {v.check && !v.check.passed && v.check.problems.length > 0 && <CheckDetails check={v.check} />}
            </div>
          </details>
        )
      })}
      {full && (
        <details className="ai-basis-text">
          <summary>{t('整份程序依据')}</summary>
          <pre>{stepsText(s)}</pre>
        </details>
      )}
    </div>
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

