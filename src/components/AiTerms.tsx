// 干支, 十神 and a reading's terms in an AI answer, tappable: a line or two under the word on what it
// means, worked out by the program (src/ai/terms.ts). And the times on the round's list (src/ai/dates.ts):
// tapped, a small box says which time it is and offers to show it on the chart (or in the calendar).
// Only inside a <TermsProvider>; elsewhere the text stays plain.
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react'
import { TERM_RE, termInfo } from '../ai/terms'
import { findDates, type DateEntry, type DateList } from '../ai/dates'
import type { Ymd } from '../lib/chartTime'
import { useSettings, useT } from '../settingsContext'
import { ChartLink, Tone, useGoToText, type ChartFollow } from './AiSteps'
import { monthDayText } from './BirthForm'

interface Terms {
  /** The 日主 the 十神 are counted from (八字), or null where there is none (紫微, 今日) */
  dayMaster: string | null
  /** The times this round's answer may link (docs/rfc/RFC-ai-date-sync.md step 3); none, no date tags */
  dates?: DateList | null
  /** The chart page beside: 「左边看 ←」 */
  follow?: ChartFollow
  /** 今日: a 择日 day opened in the calendar */
  openDay?: (day: Ymd) => void
}

const TermsContext = createContext<Terms | null>(null)

/**
 * The words of the answers inside made tappable. Nested in another, what it leaves out is the outer
 * one's (a round's dates under the card's 日主).
 */
export function TermsProvider({
  dayMaster,
  dates,
  follow,
  openDay,
  children,
}: {
  dayMaster?: string | null
  dates?: DateList | null
  follow?: ChartFollow
  openDay?: (day: Ymd) => void
  children: ReactNode
}) {
  const outer = useContext(TermsContext)
  const value: Terms = {
    dayMaster: dayMaster === undefined ? (outer?.dayMaster ?? null) : dayMaster,
    dates: dates === undefined ? outer?.dates : dates,
    follow: follow ?? outer?.follow,
    openDay: openDay ?? outer?.openDay,
  }
  return <TermsContext.Provider value={value}>{children}</TermsContext.Provider>
}

const ELEMENT_VAR: Record<string, string> = { 木: '--wood', 火: '--fire', 土: '--earth', 金: '--metal', 水: '--water' }

/** A date tag can do something here: show it on the chart, or open the day in the calendar */
const usable = (e: DateEntry, ctx: Terms) => (e.goTo ? !!ctx.follow : !!(e.level === 'day' && e.first && ctx.openDay))

/** Plain text with its terms as chips, and the times on the round's list as date tags */
export function Termed({ text }: { text: string }) {
  const ctx = useContext(TermsContext)
  if (!ctx) return <>{text}</>
  const out: ReactNode[] = []
  let last = 0
  const terms = (to: number) => {
    const base = last
    for (const m of text.slice(base, to).matchAll(TERM_RE)) {
      const info = termInfo(m[0], ctx.dayMaster ?? undefined)
      if (!info) continue
      const at = base + m.index
      if (at > last) out.push(text.slice(last, at))
      out.push(<TermChip key={at} word={m[0]} dayMaster={ctx.dayMaster} />)
      last = at + m[0].length
    }
    if (to > last) out.push(text.slice(last, to))
    last = to
  }
  for (const hit of findDates(text, ctx.dates)) {
    if (!usable(hit.entry, ctx)) continue
    terms(hit.start)
    out.push(<DateChip key={`d${hit.start}`} word={text.slice(hit.start, hit.end)} entry={hit.entry} />)
    last = hit.end
  }
  terms(text.length)
  return out.length === 1 && typeof out[0] === 'string' ? <>{text}</> : <>{out}</>
}

const EDGE = 12

/** A box under a word: closes on a tap elsewhere or Escape, and is kept inside the window (moved in from
 *  a side it would cross; above the word where there is no room under it) */
function usePop(open: boolean, close: () => void, wrap: RefObject<HTMLSpanElement | null>, pop: RefObject<HTMLSpanElement | null>) {
  const [place, setPlace] = useState<{ left: number; up: boolean }>({ left: 0, up: false })
  useEffect(() => {
    if (!open) return
    const off = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !wrap.current?.contains(e.target as Node)) close()
    }
    document.addEventListener('pointerdown', off)
    document.addEventListener('keydown', off)
    return () => {
      document.removeEventListener('pointerdown', off)
      document.removeEventListener('keydown', off)
    }
  }, [open, close, wrap])
  useLayoutEffect(() => {
    if (!open || !wrap.current || !pop.current) return
    const w = wrap.current.getBoundingClientRect()
    const p = pop.current.getBoundingClientRect()
    // measured where it would stand at left 0, under the word; the page's zoom scales both alike
    const zoom = pop.current.offsetWidth ? p.width / pop.current.offsetWidth : 1
    const right = window.innerWidth - EDGE - (w.left + p.width)
    const left = Math.max(EDGE - w.left, Math.min(0, right)) / zoom
    const up = w.bottom + p.height + 6 > window.innerHeight - EDGE && w.top - p.height - 6 > EDGE
    setPlace({ left, up })
  }, [open, wrap, pop])
  return place
}

function TermChip({ word, dayMaster }: { word: string; dayMaster: string | null }) {
  const t = useT()
  const [open, setOpen] = useState(false)
  const wrap = useRef<HTMLSpanElement>(null)
  const pop = useRef<HTMLSpanElement>(null)
  const place = usePop(open, () => setOpen(false), wrap, pop)
  const info = termInfo(word, dayMaster ?? undefined)!
  return (
    <span className="ai-term-wrap" ref={wrap}>
      <button
        type="button"
        className={`ai-term${open ? ' on' : ''}`}
        aria-expanded={open}
        style={info.element ? ({ '--el': `var(${ELEMENT_VAR[info.element]})` } as CSSProperties) : undefined}
        onClick={() => setOpen((o) => !o)}
      >
        {word}
      </button>
      {open && (
        <span className={`ai-term-pop${place.up ? ' up' : ''}`} role="note" ref={pop} style={{ left: place.left }}>
          <b>{word}</b>
          {info.lines.map((l, i) => (
            <span key={i}>
              {l.label && `${l.label}：`}
              {t(l.text, l.vars)}
            </span>
          ))}
        </span>
      )}
    </span>
  )
}

/**
 * A time the answer names that is on the round's list: a tag with a small ← (not the terms' dotted
 * line). Tapped, a box says which time it is, with the program's 方向, and offers 「左边看 ←」 (or, a 择日
 * day, 「在日历里看这天 →」). Nothing moves until that is pressed (§3.2: no jumping while reading).
 */
function DateChip({ word, entry }: { word: string; entry: DateEntry }) {
  const t = useT()
  const goToText = useGoToText()
  const { language } = useSettings()
  const ctx = useContext(TermsContext)!
  const [open, setOpen] = useState(false)
  const wrap = useRef<HTMLSpanElement>(null)
  const pop = useRef<HTMLSpanElement>(null)
  const place = usePop(open, () => setOpen(false), wrap, pop)
  const day = entry.level === 'day' && entry.first ? entry.first : null
  const name = entry.goTo ? goToText(entry.goTo) : day ? monthDayText(language, day.month, day.day) : word
  const from = entry.level === 'month' && entry.first ? t('{start}起', { start: monthDayText(language, entry.first.month, entry.first.day) }) : ''
  const toward = entry.goTo ? (ctx.follow ? '←' : '') : '→'
  return (
    <span className="ai-term-wrap" ref={wrap}>
      <button type="button" className={`ai-date${open ? ' on' : ''}`} aria-expanded={open} aria-label={`${word} · ${t('点开看这段时间')}`} onClick={() => setOpen((o) => !o)}>
        {word}
        <span className="ai-date-mark" aria-hidden="true">
          {toward}
        </span>
      </button>
      {open && (
        <span className={`ai-term-pop ai-date-pop${place.up ? ' up' : ''}`} role="note" ref={pop} style={{ left: place.left }}>
          <span className="ai-date-head">
            <b>{name}</b>
            <span className="muted">{t(entry.layer)}</span>
            {entry.pick === 'best' && <span className="verdict-badge t-p2">{t('较好')}</span>}
            {entry.pick === 'avoid' && <span className="verdict-badge t-n2">{t('要避开')}</span>}
            {!entry.pick && entry.verdict && <Tone verdict={entry.verdict} />}
          </span>
          {from && <span className="muted">{from}</span>}
          <span className="ai-date-act">
            {entry.goTo ? (
              <ChartLink target={entry.goTo} follow={ctx.follow} />
            ) : (
              day &&
              ctx.openDay && (
                <button type="button" className="ghost ai-chart-link" onClick={() => ctx.openDay!(day)}>
                  {t('在日历里看这天 →')}
                </button>
              )
            )}
          </span>
        </span>
      )}
    </span>
  )
}
