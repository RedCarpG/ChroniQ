// AI 解读: a card under a chart (八字, 紫微) or a day (今日) that hands what ChroniQ worked out to an
// AI of the reader's choosing and shows its reading as it is written, with follow-up questions. The
// reader brings their own key (Claude, or an OpenAI-compatible service), kept in this browser; or,
// without one, copies the whole prompt to paste into a chat they already pay for (claude.ai …).
// On the 八字, 紫微 and 今日 pages it can be asked about one 方面 and one time (or one day), chosen
// above the question or read off it; the page then hands over the data of that time.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { promptForPasting, QUESTION_LEAD, systemPrompt, type AskFocus } from '../ai/prompts'
import { NATAL, readQuestion, sameWhen, type AiFocus, type AiWhen } from '../ai/focus'
import { ASPECTS, type Aspect } from '../lib/aspects'
import { aiLabel, aiReady, CLAUDE_MODELS, loadAi, saveAi, type AiSettings } from '../ai/settings'
import { AiError, streamAnswer, type AiTurn } from '../ai/stream'
import { forgetChat, loadChat, saveChat } from '../ai/history'
import { useSettings, useT } from '../settingsContext'
import { AiText } from './AiText'
import { TitleMark } from './Logo'
import { isStaleBuild } from '../pwa'
import { modelOf, type SteppedAsk } from '../ai/steps'
import { firstLine, LayerRail, SteppedView, Tone, useSteppedReading } from './AiSteps'
import { LibraryPanel } from './AiLibrary'
import type { PickAsk } from '../ai/pick'
import { MATTER_NAMES, MAX_RANGE_DAYS, rangeDays, type Matter, type RangeWhen } from '../lib/pickDays'
import { retryNote, type VerifyResult } from '../lib/reading/verify'
import { CheckDetails, CheckProblems } from './AiSteps'
import { TermsProvider } from './AiTerms'
import { datesOfRound } from '../ai/dates'
import { PickCalendar, readInstead } from './AiStrips'
import { useFoldLead } from './RightDrawer'
import { ScrollRow } from './ScrollRow'
import { goToOfSteps, type ChartGoTo } from '../lib/chartTime'

/** A page that can be asked about a 方面 and a time */
export interface AiAsk {
  /** 'chart': 本命, a year, a month or a day (八字, 紫微); 'day': one day (今日) */
  times: 'chart' | 'day'
  /** Today, or on 今日 the day the page shows: where relative times count from, and the day's default */
  today: { year: number; month: number; day: number }
  /** The year 今年 means on the page (八字 from 立春, 紫微 from 正月初一) */
  thisYear: number
  /** The first message for a focus; on 'day' pages the focus's time is always a day */
  build: (focus: AskFocus) => string | null
  /** The 分步推演 of a focus (docs/rfc/RFC-ai-steps.md): each layer its own request, kept in the 命理库;
   *  null (or left out) for the single request of build() */
  steps?: (focus: AskFocus) => SteppedAsk | null
  /** The page's 详细 view: every layer open and the program's basis shown */
  full?: boolean
  /** 今日: the 择日 of a stretch of days (focus.when a range), picked by the program; null without one */
  pick?: (focus: AskFocus) => PickAsk | null
  /** A line under the 择日 choice (今日 with 紫微 chosen: the days are picked by 八字 and 黄历) */
  pickNote?: string
  /** The chart page shows a time the reading names (docs/rfc/RFC-ai-date-sync.md); left out, the
   *  reading offers no 「左边看」. `auto`: the time of a reading just asked, as it starts (§3.1); the page
   *  shows it only on a wide screen, in 详细, with no 运 picked by hand since the chart was opened */
  goTo?: (g: ChartGoTo, how?: 'auto') => void
  /** The time the chart page shows now from the reading, if it follows one */
  shown?: ChartGoTo | null
  /** A day of a 择日 opened in the calendar (今日: 「在日历里看这天 →」, another page); left out, no button */
  openDay?: (day: { year: number; month: number; day: number }) => void
}

interface Props {
  /** The section's id (for the page's jump links) */
  id: string
  /** The first message for the whole reading: the chart or day in full and what to write about it;
   *  null while there is none. Conversations are kept under it */
  prompt: string | null
  /** On pages that can be asked about a 方面 and a time */
  ask?: AiAsk
}

const pad = (n: number) => String(n).padStart(2, '0')
const dateOf = (d: { year: number; month: number; day: number }) => new Date(d.year, d.month - 1, d.day, 12)

export function AiAnalysis({ id, prompt, ask: asking }: Props) {
  const t = useT()
  const { language } = useSettings()
  const lang = language === 'en' ? 'en' : 'zh'
  const foldLead = useFoldLead()
  const [settings, setSettings] = useState<AiSettings>(loadAi)
  const [editing, setEditing] = useState(false)
  const [turns, setTurns] = useState<AiTurn[]>([])
  const [live, setLive] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [cut, setCut] = useState(false)
  const [question, setQuestion] = useState('')
  // A question asked with the first message, instead of the whole reading; left empty, the whole reading
  const [firstQuestion, setFirstQuestion] = useState('')
  const [askedFirst, setAskedFirst] = useState('')
  // The 方面 and the time asked about (pages with `ask`): the whole reading until chosen
  const pageDay: AiWhen | null = asking?.times === 'day' ? { kind: 'day', ...asking.today } : null
  const [aspect, setAspect] = useState<Aspect>('整体')
  const [when, setWhen] = useState<AiWhen>(pageDay ?? NATAL)
  const [focusShown, setFocusShown] = useState<AiFocus | null>(null)
  // What was last read off the question, so a choice made by hand stays until the question says otherwise
  const lastRead = useRef<{ aspect?: Aspect; when?: AiWhen }>({})
  const [readNote, setReadNote] = useState('')
  /** The first message: the chart, and the question if one is asked */
  const firstMessage = (q: string, a = aspect, w = when) => {
    if (asking) return asking.build(focusOf(q, a, w))
    return prompt && q.trim() ? `${prompt}\n\n${QUESTION_LEAD}${q.trim()}` : prompt
  }
  const [copied, setCopied] = useState(false)
  // Exchanges opened or folded by hand, while there are `n` of them (a new one starts afresh)
  const [opened, setOpened] = useState<{ n: number; set: Record<number, boolean> }>({ n: 0, set: {} })
  const [libraryOpen, setLibraryOpen] = useState(false)
  const libraryRef = useRef<HTMLDetailsElement>(null)
  // Just cleared: a line where the conversation was, saying the 命理库 still has the layers (RFC-ai-followup §3.1)
  const [cleared, setCleared] = useState(false)
  // A 择日 answer as checked (and re-asked once if it failed)
  const [pickCheck, setPickCheck] = useState<{ check: VerifyResult; retried: boolean } | null>(null)
  const abort = useRef<AbortController | null>(null)
  const system = systemPrompt(lang)
  /** The focus as asked: on a 'day' page always a day */
  const focusOf = (q: string, a = aspect, w = when): AskFocus => ({ aspect: a, when: pageDay && w.kind !== 'day' && w.kind !== 'range' ? pageDay : w, question: q.trim() })
  const tooLong = when.kind === 'range' && rangeDays(when) > MAX_RANGE_DAYS

  // Another chart, day or language: its own conversation, as it was left if it was had before
  useEffect(() => {
    abort.current?.abort()
    stepped.stop()
    stepped.setState(null)
    const kept = prompt ? loadChat(lang, prompt) : null
    setCleared(false)
    setTurns(kept?.turns ?? [])
    // A reading had before: the 白话解读 above it is folded, as it is once a reading starts
    if (kept) foldLead()
    setAskedFirst(kept?.asked ?? '')
    setFocusShown(kept?.focus ?? null)
    if (kept?.focus) {
      setAspect(kept.focus.aspect)
      setWhen(kept.focus.when)
    } else {
      setAspect('整体')
      setWhen(pageDay ?? NATAL)
    }
    lastRead.current = {}
    setReadNote('')
    setLive(null)
    setError(null)
    setCut(false)
    setPickCheck(null)
    setOpened({ n: 0, set: {} })
  }, [prompt, lang])
  /** Keeps the conversation in this browser, under the chart or day it is about */
  const keep = (next: AiTurn[], asked: string, focus = focusShown) =>
    prompt && saveChat(lang, prompt, { turns: next, asked, ...(focus ? { focus } : {}) })
  useEffect(() => () => abort.current?.abort(), [])

  const errorText = (err: unknown) => {
    if (err instanceof AiError) {
      const why = {
        key: t('API key 不对或没有权限，请在设置里检查。'),
        rate: t('请求太频繁或额度用完了，稍后再试。'),
        network: t('连不上 AI 服务（网络问题，或者这个服务不允许从浏览器直接访问）。'),
        refused: t('AI 拒绝回答这个请求。'),
        request: t('请求出错（模型名或地址可能不对）。'),
        server: t('AI 服务出错，稍后再试。'),
      }[err.kind]
      return err.message ? `${why} ${err.message}` : why
    }
    // The page outlived its build: the AI library's file has been replaced on the server
    if (isStaleBuild(err)) return t('网站已经更新，这个页面还是旧版本。请刷新页面后再试。')
    return err instanceof Error ? err.message : String(err)
  }

  const stepped = useSteppedReading(settings, lang, errorText, t('有一层没写成，结论要等它：点那一层的 ↻ 再试，或「全部重推」。'))
  /** Writes a 分步推演 (all of it, or one layer again), then starts the follow-up from its 结论 and summaries */
  const runSteps = async (sa: SteppedAsk, asked: string, focus: AiFocus | null, force?: 'all' | number) => {
    abort.current?.abort()
    setError(null)
    setCut(false)
    const started = Date.now()
    const done = await stepped.run(sa, force, stepped.state)
    if (!done) return
    const next: AiTurn[] = [
      { role: 'user', content: done.first, at: started },
      { role: 'assistant', content: done.text, at: Date.now() },
    ]
    setTurns(next)
    keep(next, asked, focus)
  }

  /** Asks; `check` (a 择日): the answer is checked, and asked once more with what was wrong if it failed */
  const ask = async (next: AiTurn[], asked = askedFirst, focus = focusShown, check?: (answer: string) => VerifyResult) => {
    abort.current?.abort()
    const controller = new AbortController()
    abort.current = controller
    setTurns(next)
    setLive('')
    setError(null)
    setCut(false)
    if (check || next.length === 1) setPickCheck(null)
    let text = ''
    try {
      let result = await streamAnswer(settings, system, next, (d) => setLive((text += d)), controller.signal)
      if (controller.signal.aborted) return
      if (check) {
        let verdict = check(result.text || text)
        let retried = false
        if (!verdict.passed && !verdict.onlyAbsolutes) {
          retried = true
          text = ''
          setLive('')
          const again: AiTurn[] = [{ role: 'user', content: `${next[0].content}\n\n${retryNote(verdict).replace('这一层', '这一段')}` }]
          result = await streamAnswer(settings, system, again, (d) => setLive((text += d)), controller.signal)
          if (controller.signal.aborted) return
          verdict = check(result.text || text)
        }
        setPickCheck({ check: verdict, retried })
      }
      const answered: AiTurn[] = [...next, { role: 'assistant', content: result.text || text, at: Date.now() }]
      setTurns(answered)
      setCut(result.cut)
      keep(answered, asked, focus)
    } catch (err) {
      if (controller.signal.aborted) {
        // Stopped: keep what was written so far
        if (text) {
          const stopped: AiTurn[] = [...next, { role: 'assistant', content: text, at: Date.now() }]
          setTurns(stopped)
          keep(stopped, asked, focus)
        }
        return
      }
      setError(errorText(err))
      // A failed question can be asked again: it goes back to the box
      if (next.length > 1) {
        setTurns(next.slice(0, -1))
        setQuestion(next[next.length - 1].content)
      } else setTurns([])
    } finally {
      if (abort.current === controller) {
        abort.current = null
        setLive(null)
      }
    }
  }

  /** Asks the first question; `over`: a question with its 方面 and time given (a starter, a switch), not as typed */
  const start = (over?: { q: string; aspect: Aspect; when: AiWhen }) => {
    if (!prompt) return
    const q = over ? over.q : firstQuestion
    const a = over ? over.aspect : aspect
    const w = over ? over.when : when
    const asked = q.trim()
    const message = firstMessage(q, a, w)
    if (!message) return
    // Asking: the 白话解读 above has been read, and folds to make room
    foldLead()
    // A new reading: the history's folds start afresh
    setOpened({ n: 0, set: {} })
    // The 方面 and time shown over the answer, when not the whole reading
    const focus = asking && (a !== '整体' || (w.kind !== 'natal' && !(pageDay && sameWhen(w, pageDay)))) ? { aspect: a, when: w } : null
    setAskedFirst(asked)
    setFocusShown(focus)
    // 择日: the program's picks, one request, checked
    if (w.kind === 'range' && asking?.pick) {
      const pa = asking.pick(focusOf(q, a, w))
      if (!pa || pa.result.problem) {
        setError(pa?.result.problem === 'past' ? t('这段日子都已经过去了，换一段再问。') : t('范围超过 {n} 天，请缩小到一个月以内再问。', { n: MAX_RANGE_DAYS }))
        return
      }
      stepped.setState(null)
      void ask([{ role: 'user', content: pa.request, at: Date.now() }], asked, focus, pa.check)
      return
    }
    const sa = asking?.steps?.(focusOf(q, a, w))
    if (sa) {
      setTurns([])
      // The time just asked about: the chart page beside may follow it at once (the page decides)
      const g = asking?.goTo && goToOfSteps(sa.steps)
      if (g) asking.goTo!(g, 'auto')
      void runSteps(sa, asked, focus)
      return
    }
    void ask([{ role: 'user', content: message, at: Date.now() }], asked, focus)
  }
  /** A 方面 and time put in the choices, as if picked by hand; the question box emptied unless given */
  const choose = (a: Aspect, w: AiWhen, q = '') => {
    setAspect(a)
    setWhen(w)
    setFirstQuestion(q)
    lastRead.current = { aspect: a, when: w }
    setReadNote('')
  }
  /** A starter question: its 方面 and time chosen, and asked at once when there is a key */
  const starter = (q: string, a: Aspect, w: AiWhen) => {
    choose(a, w, q)
    if (ready) start({ q, aspect: a, when: w })
  }
  /** Another 方面 or time for the reading shown: the steps run again for it (layers already written
   *  for this chart are taken from the 命理库), not a question to the AI */
  const switchTo = (a: Aspect, w: AiWhen) => {
    choose(a, w)
    start({ q: '', aspect: a, when: w })
  }
  const follow = (text = question) => {
    const q = text.trim()
    if (!q || live !== null) return
    setQuestion('')
    void ask([...turns, { role: 'user', content: q, at: Date.now() }])
  }
  const copy = async () => {
    if (!prompt) return
    try {
      await navigator.clipboard.writeText(promptForPasting(system, firstMessage(firstQuestion) ?? prompt))
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
    } catch {
      setError(t('没能复制到剪贴板。'))
    }
  }
  /** The question as typed: the 方面 and time it names, put into the choices above it */
  const onQuestion = (text: string) => {
    setFirstQuestion(text)
    if (!asking) return
    const read = readQuestion(text, dateOf(asking.today), asking.thisYear, asking.times === 'day' && !!asking.pick)
    const notes: string[] = []
    if (read.aspect && read.aspect !== lastRead.current.aspect) setAspect(read.aspect)
    if (read.aspect) notes.push(t(read.aspect))
    // A 'day' page takes only a day from the question
    const readWhen = read.when && (asking.times === 'chart' || read.when.kind === 'day' || read.when.kind === 'range') ? read.when : undefined
    if (readWhen && !(lastRead.current.when && sameWhen(readWhen, lastRead.current.when))) setWhen(readWhen)
    if (readWhen) notes.push(whenLabel(readWhen))
    lastRead.current = { aspect: read.aspect, when: readWhen }
    setReadNote(notes.length ? t('按问题选了：{what}', { what: notes.join(' · ') }) : '')
  }
  /** A time as the panel shows it */
  const whenLabel = (w: AiWhen) =>
    w.kind === 'natal'
      ? t('本命')
      : w.kind === 'year'
        ? asking && w.year === asking.thisYear
          ? t('今年')
          : t('{year} 年', { year: w.year })
        : w.kind === 'month'
          ? t('{year} 年 {month} 月', { year: w.year, month: w.month })
          : w.kind === 'range'
            ? [t('{from} 到 {to}', { from: t('{month}月{day}日', { ...w.from }), to: t('{month}月{day}日', { ...w.to }) }), ...(w.matter ? [t(w.matter)] : [])].join(' · ')
            : t('{year} 年 {month} 月 {day} 日', { year: w.year, month: w.month, day: w.day })

  const save = (next: AiSettings) => {
    setSettings(next)
    saveAi(next)
  }

  const ready = aiReady(settings)
  const busy = live !== null || stepped.busy
  const st = stepped.state
  // The conversation as shown: the first message (the chart) is not, the answers and later questions are;
  // under a 分步推演 its layers are shown instead of the first answer
  const shown = turns.slice(st ? 2 : 1)
  const answered = shown.length > 0 || !!st
  const libraryChart = useMemo(() => {
    const sa = asking?.steps?.({ aspect: '整体', when: NATAL })
    return sa ? { chart: sa.chart, name: sa.name, input: sa.input } : undefined
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asking?.steps])
  // The layer chain for the focus chosen, before anything is written (no key needed)
  const preview = useMemo(
    () => (asking?.steps && prompt && when.kind !== 'range' ? asking.steps({ aspect, when: pageDay && when.kind !== 'day' ? pageDay : when })?.steps : undefined),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [asking?.steps, prompt, aspect, when],
  )
  // 干支 and 十神 in the answers are counted from the 八字's 日主
  const dayMaster = useMemo(() => {
    const sa = asking?.steps?.({ aspect: '整体', when: NATAL })
    return sa?.steps.system === 'bazi' ? sa.steps.basis.dayMaster.char : null
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asking?.steps])
  /** The time after one: the next month or day; from 本命, this year */
  const nextWhen = (w: AiWhen): AiWhen | null => {
    if (w.kind === 'natal') return asking?.times === 'chart' ? { kind: 'year', year: asking.thisYear } : null
    if (w.kind === 'month') {
      const d = new Date(w.year, w.month, 1)
      return { kind: 'month', year: d.getFullYear(), month: d.getMonth() + 1 }
    }
    if (w.kind === 'day') {
      const d = new Date(w.year, w.month - 1, w.day + 1)
      return { kind: 'day', year: d.getFullYear(), month: d.getMonth() + 1, day: d.getDate() }
    }
    return null
  }
  // Under a finished 分步推演: why the layer that holds back most, the next time, the other 方面
  const follows: { label: string; run: () => void }[] = []
  const stepsDone = !!st && (st.conclusion ?? st.layers[st.layers.length - 1])?.status === 'done'
  if (st && stepsDone && asking?.steps && turns.length > 0) {
    const s = st.ask.steps
    const worst = s.layers.filter((l) => l.kind !== '本命').sort((x, y) => x.score - y.score)[0]
    if (worst) {
      const q = t('为什么{layer}是「{verdict}」？', { layer: [t(worst.kind), worst.ganzhi].filter(Boolean).join(lang === 'en' ? ' ' : ''), verdict: t(worst.verdict) })
      follows.push({ label: q, run: () => follow(q) })
    }
    const nw = nextWhen(when)
    if (s.system === 'bazi' && s.months?.length) {
      const q = t('哪个月最适合动？')
      follows.push({ label: q, run: () => follow(q) })
    } else if (nw) follows.push({ label: readInstead(whenLabel(nw), t), run: () => switchTo(aspect, nw) })
    const other: Aspect = aspect === '感情' ? '事业' : '感情'
    follows.push({ label: readInstead(t(other), t), run: () => switchTo(other, when) })
  }
  // Before the first answer: questions to start from, each with its 方面 and time
  const starters: { q: string; aspect: Aspect; when: AiWhen }[] = !asking
    ? []
    : asking.times === 'chart'
      ? [
          { q: t('明年事业怎么样？'), aspect: '事业', when: { kind: 'year', year: asking.thisYear + 1 } },
          { q: t('今年感情怎么样？'), aspect: '感情', when: { kind: 'year', year: asking.thisYear } },
          { q: t('下个月财运怎么样？'), aspect: '财运', when: nextWhen({ kind: 'month', ...asking.today })! },
        ]
      : [
          { q: t('这一天适合做什么？'), aspect: '整体', when: pageDay! },
          { q: t('这一天事业上要留意什么？'), aspect: '事业', when: pageDay! },
          ...(asking.pick
            ? [{ q: t('这周哪天适合签合同？'), aspect: '整体' as Aspect, when: { kind: 'range', from: asking.today, to: weekEnd(asking.today), matter: '签约' } as AiWhen }]
            : []),
        ]
  // A 择日 answered: the program's picks for the range it was about, drawn over the answer
  const pickShown = useMemo(
    () => (asking?.pick && focusShown?.when.kind === 'range' && !st ? asking.pick({ aspect: focusShown.aspect, when: focusShown.when }) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [asking?.pick, focusShown, st],
  )
  // The program's picks for a range, before anything is written (no key needed)
  const pickPreview = useMemo(
    () => (asking?.pick && prompt && when.kind === 'range' && !tooLong ? asking.pick({ aspect, when }) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [asking?.pick, prompt, aspect, when],
  )

  // The times this conversation's answers may link (docs/rfc/RFC-ai-date-sync.md step 3): the round's
  // layers and 流月, or its 择日 days; only where a tag can do something (the chart beside, the calendar)
  const roundSteps = st?.ask.steps
  const roundPick = pickShown?.result
  const dates = useMemo(
    () => (asking?.goTo && roundSteps ? datesOfRound({ steps: roundSteps }) : asking?.openDay && roundPick ? datesOfRound({ pick: roundPick }) : null),
    [asking?.goTo, asking?.openDay, roundSteps, roundPick],
  )
  const dateFollow = useMemo(() => (asking?.goTo ? { goTo: asking.goTo, shown: asking.shown ?? null } : undefined), [asking?.goTo, asking?.shown])

  // The conversation as exchanges, each a question and its answer: the latest open, the older folded
  // to their question, 方面 and time, and a line of the answer
  const focusLabel = focusShown
    ? [focusShown.aspect !== '整体' ? t(focusShown.aspect) : '', focusShown.when.kind !== 'natal' ? whenLabel(focusShown.when) : ''].filter(Boolean).join(' · ')
    : ''
  const liveNode = live ? <AiText text={live} /> : <p className="muted ai-thinking">{t('正在思考…')}</p>
  const exchanges: Omit<ExchangeProps, 'open' | 'onToggle'>[] = []
  if (st || turns.length > 1 || (turns.length === 1 && live !== null)) {
    const answer = st ? undefined : turns[1]
    const c = st?.conclusion
    exchanges.push({
      q: askedFirst || focusLabel || t('完整解读'),
      meta: askedFirst ? focusLabel : '',
      at: turns[0]?.at,
      gist: st ? (
        <>
          <Tone verdict={st.ask.steps.verdict} near={st.ask.steps.near} /> {c?.text ? firstLine(c.text) : ''}
        </>
      ) : answer ? (
        plainLine(answer.content)
      ) : (
        ''
      ),
      children: st ? (
        <SteppedView
          state={st}
          full={!!asking?.full}
          busy={busy}
          model={modelOf(settings)}
          onRerun={(i) => void runSteps(st.ask, askedFirst, focusShown, i)}
          onNoted={stepped.updateRecord}
          onMonth={ready && !busy && asking?.steps ? (m) => switchTo(aspect, { kind: 'month', ...m }) : undefined}
          follow={asking?.goTo ? { goTo: asking.goTo, shown: asking.shown ?? null } : undefined}
        />
      ) : (
        <>
          {pickShown && <PickCalendar pick={pickShown.result} openDay={asking?.openDay} />}
          {answer ? <AiText text={answer.content} /> : liveNode}
          {pickCheck && <PickCheckNote check={pickCheck.check} retried={pickCheck.retried} />}
        </>
      ),
    })
  }
  const rest = turns.slice(2)
  for (let i = 0; i < rest.length; i += 2) {
    const a = rest[i + 1]
    exchanges.push({
      q: rest[i].content,
      meta: focusLabel,
      at: rest[i].at,
      gist: a ? plainLine(a.content) : '',
      children: a ? <AiText text={a.content} /> : live !== null ? liveNode : null,
    })
  }
  const isOpen = (i: number) => (opened.n === exchanges.length && i in opened.set ? opened.set[i] : i === exchanges.length - 1)
  const toggle = (i: number) =>
    setOpened((o) => ({ n: exchanges.length, set: { ...(o.n === exchanges.length ? o.set : {}), [i]: !isOpen(i) } }))

  return (
    <TermsProvider dayMaster={dayMaster} dates={dates} follow={dateFollow} openDay={asking?.openDay}>
      <section className="card ai-card" id={id}>
        <div className="ai-head">
          <h3>
            <TitleMark />
            {t('AI 解读')}
          </h3>
          <span className="muted ai-model">{ready ? aiLabel(settings) : ''}</span>
          <button
            type="button"
            className={`ghost ai-settings-btn${editing ? ' on' : ''}`}
            aria-expanded={editing}
            onClick={() => setEditing((e) => !e)}
          >
            {t('设置')}
          </button>
        </div>

        {editing && <AiSettingsForm settings={settings} onSave={save} onDone={() => setEditing(false)} />}

        {!answered && !busy && (
          <p className="muted ai-intro">
            {ready
              ? t('交给 AI 写一份解读，之后可以接着问。')
              : t(
                  '填上自己的 API key（Claude，或兼容 OpenAI 的接口）就能在这里生成解读；用的是订阅的话，复制提示词，粘贴到 Claude 等的网页里。',
                )}
          </p>
        )}

        {exchanges.map((x, i) => (
          <Exchange key={i} {...x} open={isOpen(i)} onToggle={() => toggle(i)} />
        ))}
        {cleared && !answered && !busy && asking?.steps && (
          <p className="muted ai-note ai-cleared" role="status">
            {t('对话已清除。推过的各层还在')}
            <button
              type="button"
              className="ai-cleared-link"
              onClick={() => {
                const d = libraryRef.current
                if (!d) return
                d.open = true
                setLibraryOpen(true)
                d.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' })
              }}
            >
              {t('命理库')}
            </button>
            {t('里，可以在那里查看和删除。')}
          </p>
        )}
        {cut && <p className="muted ai-note">{t('回答太长，到上限截断了。')}</p>}
        {error && (
          <p className="ai-error" role="alert">
            {error}
          </p>
        )}

        {/* Before the first answer: the 方面 and time, and a question of one's own (or nothing for the whole reading) */}
        {!answered && !busy && prompt && asking && (
          <FocusPicker
            times={asking.times}
            today={asking.today}
            thisYear={asking.thisYear}
            aspect={aspect}
            when={when}
            onAspect={setAspect}
            onWhen={setWhen}
            note={readNote}
            ranges={!!asking.pick}
            pickNote={asking.pickNote}
          />
        )}
        {!answered && !busy && preview && <LayerRail steps={preview} />}
        {!answered && !busy && pickPreview && (pickPreview.result.problem ? <PickPreview pick={pickPreview} /> : <PickCalendar pick={pickPreview.result} openDay={asking?.openDay} />)}
        {!answered && !busy && prompt && (
          <textarea
            className="ai-first-question"
            rows={2}
            value={firstQuestion}
            placeholder={
              asking?.times === 'chart'
                ? t('想问什么？比如「明年适合换工作吗？」留空就按上面选的写')
                : t('想问什么？比如「今天适合谈合作吗？」留空就生成完整解读')
            }
            aria-label={t('想问的问题')}
            onChange={(e) => onQuestion(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && ready) {
                e.preventDefault()
                start()
              }
            }}
          />
        )}
        {!answered && !busy && prompt && starters.length > 0 && <Chips label={t('可以直接问')} items={starters.map((x) => ({ label: x.q, run: () => starter(x.q, x.aspect, x.when) }))} />}
        <ScrollRow className="ai-actions">
          {busy ? (
            <button
              type="button"
              className="ghost"
              onClick={() => {
                abort.current?.abort()
                stepped.stop()
              }}
            >
              {t('停止')}
            </button>
          ) : (
            ready &&
            prompt && (
              <button type="button" className="primary" data-sound="gong" onClick={() => start()} disabled={tooLong && !answered}>
                {answered ? t('重新解读') : firstQuestion.trim() ? t('提问') : t('生成解读')}
              </button>
            )
          )}
          {st && !busy && ready && (
            <button type="button" className="ghost" title={t('这次问到的各层和结论都重新写')} onClick={() => void runSteps(st.ask, askedFirst, focusShown, 'all')}>
              {t('全部重推')}
            </button>
          )}
          {answered && !busy && (
            <button
              type="button"
              className="ghost"
              title={
                asking?.steps
                  ? t('只清掉这段问答；命理库里推过的各层还在，再问同样的时间会直接沿用，不再花 token')
                  : t('这段对话存在这个浏览器里，换页面回来还在；清除后就没有了')
              }
              onClick={() => {
                if (prompt) forgetChat(lang, prompt)
                setCleared(true)
                setTurns([])
                setAskedFirst('')
                setFocusShown(null)
                setCut(false)
                setPickCheck(null)
                stepped.setState(null)
              }}
            >
              {t('清除对话')}
            </button>
          )}
          <button
            type="button"
            className="ghost"
            disabled={!prompt}
            onClick={() => void copy()}
            title={t('复制完整的提示词，粘贴到 Claude、ChatGPT 等网页里用订阅提问')}
          >
            {copied ? t('已复制') : t('复制提示词')}
          </button>
          {copied && (
            <a className="ai-link" href="https://claude.ai/new" target="_blank" rel="noreferrer">
              {t('打开 Claude')}
            </a>
          )}
        </ScrollRow>

        {follows.length > 0 && !busy && ready && <Chips label={t('可以接着问')} items={follows} />}
        {turns.length > 0 && !busy && ready && (
          <form
            className="ai-follow"
            onSubmit={(e) => {
              e.preventDefault()
              follow()
            }}
          >
            <textarea
              rows={2}
              value={question}
              placeholder={t('接着问，比如「今年适合换工作吗？」')}
              aria-label={t('接着问')}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault()
                  follow()
                }
              }}
            />
            <button type="submit" className="primary" disabled={!question.trim()}>
              {t('发送')}
            </button>
          </form>
        )}

        {asking?.steps && (
          <details ref={libraryRef} className="ai-library-entry" onToggle={(e) => setLibraryOpen(e.currentTarget.open)}>
            <summary>{t('命理库')}</summary>
            {/* Read when opened, so it lists what was just written */}
            {libraryOpen && <LibraryPanel current={libraryChart} />}
          </details>
        )}

        <p className="muted row-note ai-privacy">
          {t(
            '生成解读会把这里的命盘或黄历（命盘含出生日期、时间和地点）发给你选的 AI 服务；API key 只存在这个浏览器里，不经过别的服务器。AI 的解读仅供参考。',
          )}
        </p>
      </section>
    </TermsProvider>
  )
}

/** The 方面 and the time to ask about: 整体 and 本命 (or the page's day) unless chosen */
function FocusPicker({
  times,
  today,
  thisYear,
  aspect,
  when,
  onAspect,
  onWhen,
  note,
  ranges,
  pickNote,
}: {
  times: AiAsk['times']
  today: AiAsk['today']
  thisYear: number
  aspect: Aspect
  when: AiWhen
  onAspect: (a: Aspect) => void
  onWhen: (w: AiWhen) => void
  note: string
  /** 今日: a stretch of days can be chosen (择日) */
  ranges?: boolean
  pickNote?: string
}) {
  const t = useT()
  type Kind = 'natal' | 'this' | 'year' | 'month' | 'day'
  const kind = when.kind === 'year' && when.year === thisYear ? 'this' : when.kind
  const next = new Date(today.year, today.month, 1)
  const pick = (k: Kind) =>
    onWhen(
      k === 'natal'
        ? NATAL
        : k === 'this'
          ? { kind: 'year', year: thisYear }
          : k === 'year'
            ? { kind: 'year', year: thisYear + 1 }
            : k === 'month'
              ? { kind: 'month', year: next.getFullYear(), month: next.getMonth() + 1 }
              : { kind: 'day', ...today },
    )
  const dayValue = when.kind === 'day' ? `${when.year}-${pad(when.month)}-${pad(when.day)}` : ''
  const setDay = (v: string) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v)
    if (m) onWhen({ kind: 'day', year: +m[1], month: +m[2], day: +m[3] })
  }
  const iso = (d: { year: number; month: number; day: number }) => `${d.year}-${pad(d.month)}-${pad(d.day)}`
  const parse = (v: string) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v)
    return m ? { year: +m[1], month: +m[2], day: +m[3] } : null
  }
  /** 一段日子: from the page's day, a week, the matter kept */
  const weekFrom = (): RangeWhen => {
    const end = new Date(today.year, today.month - 1, today.day + 6)
    return { kind: 'range', from: today, to: { year: end.getFullYear(), month: end.getMonth() + 1, day: end.getDate() } }
  }
  const setRange = (patch: Partial<RangeWhen>) => when.kind === 'range' && onWhen({ ...when, ...patch })
  return (
    <div className="ai-focus">
      <div className="ai-focus-row">
        <span className="ai-focus-label">{t('方面')}</span>
        <div className="seg small ai-aspects" role="group" aria-label={t('方面')}>
          {ASPECTS.map((a) => (
            <button key={a} type="button" className={aspect === a ? 'on' : undefined} aria-pressed={aspect === a} onClick={() => onAspect(a)}>
              {t(a)}
            </button>
          ))}
        </div>
      </div>
      <div className="ai-focus-row">
        <span className="ai-focus-label">{times === 'day' ? t('日子') : t('时间')}</span>
        {times === 'chart' && (
          <select value={kind} aria-label={t('时间')} onChange={(e) => pick(e.target.value as Kind)}>
            <option value="natal">{t('本命（不限时间）')}</option>
            <option value="this">{t('今年')}</option>
            <option value="year">{t('某一年')}</option>
            <option value="month">{t('某个月')}</option>
            <option value="day">{t('某一天')}</option>
          </select>
        )}
        {kind === 'year' && when.kind === 'year' && (
          <input
            type="number"
            min={1900}
            max={2100}
            value={when.year}
            aria-label={t('年份')}
            onChange={(e) => {
              const y = Number(e.target.value)
              if (Number.isInteger(y) && y >= 1900 && y <= 2100) onWhen({ kind: 'year', year: y })
            }}
          />
        )}
        {when.kind === 'month' && (
          <input
            type="month"
            value={`${when.year}-${pad(when.month)}`}
            aria-label={t('月份')}
            onChange={(e) => {
              const m = /^(\d{4})-(\d{2})$/.exec(e.target.value)
              if (m) onWhen({ kind: 'month', year: +m[1], month: +m[2] })
            }}
          />
        )}
        {times === 'day' && ranges && (
          <select value={when.kind === 'range' ? 'range' : 'day'} aria-label={t('日子')} onChange={(e) => onWhen(e.target.value === 'range' ? weekFrom() : { kind: 'day', ...today })}>
            <option value="day">{t('某一天')}</option>
            <option value="range">{t('一段日子（择日）')}</option>
          </select>
        )}
        {when.kind === 'day' && <input type="date" value={dayValue} aria-label={t('日期')} onChange={(e) => setDay(e.target.value)} />}
        {when.kind === 'range' && (
          <span className="ai-range">
            <input type="date" value={iso(when.from)} aria-label={t('从')} onChange={(e) => parse(e.target.value) && setRange({ from: parse(e.target.value)! })} />
            <span aria-hidden="true">–</span>
            <input type="date" value={iso(when.to)} aria-label={t('到')} onChange={(e) => parse(e.target.value) && setRange({ to: parse(e.target.value)! })} />
          </span>
        )}
        {times === 'day' && when.kind === 'day' && (when.year !== today.year || when.month !== today.month || when.day !== today.day) && (
          <button type="button" className="ghost" onClick={() => onWhen({ kind: 'day', ...today })}>
            {t('回到这一天')}
          </button>
        )}
      </div>
      {when.kind === 'range' && (
        <div className="ai-focus-row">
          <span className="ai-focus-label">{t('什么事')}</span>
          <select value={when.matter ?? ''} aria-label={t('什么事')} onChange={(e) => setRange({ matter: (e.target.value || undefined) as Matter | undefined })}>
            <option value="">{t('不限')}</option>
            {MATTER_NAMES.map((m) => (
              <option key={m} value={m}>
                {t(m)}
              </option>
            ))}
          </select>
        </div>
      )}
      {when.kind === 'range' && rangeDays(when) > MAX_RANGE_DAYS && (
        <p className="ai-error ai-focus-note" role="alert">
          {t('范围超过 {n} 天，请缩小到一个月以内再问。', { n: MAX_RANGE_DAYS })}
        </p>
      )}
      {when.kind === 'range' && pickNote && <p className="muted ai-focus-note">{pickNote}</p>}
      {note && <p className="muted ai-focus-note">{note}</p>}
    </div>
  )
}

/** The last day of a week from a day */
function weekEnd(d: { year: number; month: number; day: number }) {
  const end = new Date(d.year, d.month - 1, d.day + 6)
  return { year: end.getFullYear(), month: end.getMonth() + 1, day: end.getDate() }
}

/** A row of questions to tap: starters before the first answer, follow-ups after one; on one line, scrolled sideways when long */
function Chips({ label, items }: { label: string; items: { label: string; run: () => void }[] }) {
  return (
    <div className="ai-chips" role="group" aria-label={label}>
      <span className="ai-chips-label">{label}</span>
      <ScrollRow className="ai-chips-row">
        {items.map((x) => (
          <button key={x.label} type="button" className="ai-chip" onClick={x.run}>
            {x.label}
          </button>
        ))}
      </ScrollRow>
    </div>
  )
}

/** The first line of an answer that is not a heading, without its markdown */
const plainLine = (text: string) => {
  const lines = text.split('\n').map((x) => x.trim())
  const line = lines.find((x) => x && !x.startsWith('#')) ?? lines.find(Boolean) ?? ''
  return line.replace(/[*_#>`]/g, '').trim()
}

interface ExchangeProps {
  /** The question as asked (or what was asked about, for a reading asked without one) */
  q: string
  /** The 方面 and time it was about */
  meta: string
  /** When it was asked, ms (not kept by older conversations) */
  at?: number
  /** A line of the answer, shown while folded */
  gist: ReactNode
  open: boolean
  onToggle: () => void
  children: ReactNode
}

/** A question and its answer, folded to a few lines to find it again in the history */
function Exchange({ q, meta, at, gist, open, onToggle, children }: ExchangeProps) {
  const t = useT()
  const { language } = useSettings()
  const time = at
    ? new Date(at).toLocaleString(language === 'en' ? 'en-GB' : 'zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })
    : ''
  const sub = [meta, time].filter(Boolean).join(' · ')
  return (
    <article className={`ai-exchange${open ? ' open' : ''}`}>
      <button type="button" className="ai-exchange-head" aria-expanded={open} onClick={onToggle}>
        <span className="ai-exchange-q">{q}</span>
        <span className="ai-exchange-fold">{open ? t('收起') : t('展开')}</span>
        {sub && <span className="ai-exchange-meta">{sub}</span>}
        {!open && gist && <span className="ai-exchange-gist">{gist}</span>}
      </button>
      {open && <div className="ai-exchange-body">{children}</div>}
    </article>
  )
}

/** The program's picks, before the AI writes: the better days and those to avoid */
function PickPreview({ pick }: { pick: PickAsk }) {
  const t = useT()
  const r = pick.result
  const day = (d: { date: { month: number; day: number } }) => t('{month}月{day}日', { month: d.date.month, day: d.date.day })
  if (r.problem === 'past') return <p className="muted ai-chain">{t('这段日子都已经过去了，换一段再问。')}</p>
  return (
    <p className="ai-chain ai-pick" aria-label={t('程序挑的日子')}>
      <span className="ai-pick-label">{t('程序挑的')}</span>
      {r.best.length ? (
        <span className="verdict-badge good">{t('较好')}</span>
      ) : null}
      {r.best.length ? r.best.map(day).join(t('、')) : t('这段日子里没有特别合适的')}
      {r.avoid.length > 0 && (
        <>
          <span className="verdict-badge bad">{t('要避开')}</span>
          {r.avoid.map(day).join(t('、'))}
        </>
      )}
      {r.skipped > 0 && <span className="muted ai-pick-skipped">{t('已经过去的 {n} 天不列', { n: r.skipped })}</span>}
    </p>
  )
}

/** Under a 择日 answer: checked, or what did not fit in plain words */
function PickCheckNote({ check, retried }: { check: VerifyResult; retried: boolean }) {
  const t = useT()
  return (
    <div className="ai-pick-check">
      <p className={`ai-check ${check.passed ? 'ok' : 'bad'}`}>
        {check.passed ? t('已核对日子') : t('未通过核对')}
        {retried && check.passed ? ` · ${t('第一次没通过，重推了一次')}` : ''}
      </p>
      {!check.passed && <CheckProblems check={check} rerun={t('可以点「重新解读」')} />}
      {!check.passed && <CheckDetails check={check} />}
    </div>
  )
}

/** Which service, its key and model */
function AiSettingsForm({
  settings,
  onSave,
  onDone,
}: {
  settings: AiSettings
  onSave: (s: AiSettings) => void
  onDone: () => void
}) {
  const t = useT()
  const [draft, setDraft] = useState(settings)
  const set = (next: AiSettings) => setDraft(next)
  return (
    <form
      className="ai-settings"
      onSubmit={(e) => {
        e.preventDefault()
        onSave(draft)
        onDone()
      }}
    >
      <div className="seg small" role="group" aria-label={t('AI 服务')}>
        {(
          [
            ['anthropic', 'Claude'],
            ['openai', t('兼容 OpenAI 的接口')],
          ] as const
        ).map(([v, label]) => (
          <button
            key={v}
            type="button"
            className={draft.provider === v ? 'on' : undefined}
            aria-pressed={draft.provider === v}
            onClick={() => set({ ...draft, provider: v })}
          >
            {label}
          </button>
        ))}
      </div>
      {draft.provider === 'anthropic' ? (
        <>
          <label>
            {t('API key')}
            <input
              type="password"
              autoComplete="off"
              spellCheck={false}
              placeholder="sk-ant-…"
              value={draft.anthropic.apiKey}
              onChange={(e) => set({ ...draft, anthropic: { ...draft.anthropic, apiKey: e.target.value } })}
            />
          </label>
          <label>
            {t('模型')}
            <select
              value={draft.anthropic.model}
              onChange={(e) => set({ ...draft, anthropic: { ...draft.anthropic, model: e.target.value } })}
            >
              {CLAUDE_MODELS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </label>
          <p className="muted row-note">
            {t('在 Anthropic 控制台创建 API key，按用量付费；Claude 的订阅（Pro、Max）不能在这里用。')}{' '}
            <a href="https://console.anthropic.com/settings/keys" target="_blank" rel="noreferrer">
              console.anthropic.com
            </a>
          </p>
        </>
      ) : (
        <>
          <label>
            {t('接口地址')}
            <input
              type="url"
              spellCheck={false}
              placeholder="https://api.deepseek.com/v1"
              value={draft.openai.baseUrl}
              onChange={(e) => set({ ...draft, openai: { ...draft.openai, baseUrl: e.target.value } })}
            />
          </label>
          <label>
            {t('API key')}
            <input
              type="password"
              autoComplete="off"
              spellCheck={false}
              value={draft.openai.apiKey}
              onChange={(e) => set({ ...draft, openai: { ...draft.openai, apiKey: e.target.value } })}
            />
          </label>
          <label>
            {t('模型')}
            <input
              type="text"
              spellCheck={false}
              placeholder="deepseek-chat"
              value={draft.openai.model}
              onChange={(e) => set({ ...draft, openai: { ...draft.openai, model: e.target.value } })}
            />
          </label>
          <p className="muted row-note">
            {t(
              '填到 /v1 为止，会请求它的 /chat/completions。服务要允许从浏览器直接访问（CORS），本机的模型（如 Ollama）可能要先打开这个选项。',
            )}
          </p>
        </>
      )}
      <div className="ai-actions">
        <button type="submit" className="primary">
          {t('保存')}
        </button>
        <button type="button" className="ghost" onClick={onDone}>
          {t('取消')}
        </button>
      </div>
    </form>
  )
}
