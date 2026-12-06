// 干支, 十神 and a reading's terms in an AI answer, tappable: a line or two under the word on what it
// means, worked out by the program (src/ai/terms.ts). Only inside a <TermsProvider>; elsewhere the
// text stays plain.
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { TERM_RE, termInfo } from '../ai/terms'
import { useT } from '../settingsContext'

/** The 日主 the 十神 are counted from (八字), or null where there is none (紫微, 今日) */
const TermsContext = createContext<{ dayMaster: string | null } | null>(null)

export function TermsProvider({ dayMaster, children }: { dayMaster: string | null; children: ReactNode }) {
  return <TermsContext.Provider value={{ dayMaster }}>{children}</TermsContext.Provider>
}

const ELEMENT_VAR: Record<string, string> = { 木: '--wood', 火: '--fire', 土: '--earth', 金: '--metal', 水: '--water' }

/** Plain text with its terms as chips */
export function Termed({ text }: { text: string }) {
  const ctx = useContext(TermsContext)
  if (!ctx) return <>{text}</>
  const out: ReactNode[] = []
  let last = 0
  for (const m of text.matchAll(TERM_RE)) {
    const info = termInfo(m[0], ctx.dayMaster ?? undefined)
    if (!info) continue
    if (m.index > last) out.push(text.slice(last, m.index))
    out.push(<TermChip key={m.index} word={m[0]} dayMaster={ctx.dayMaster} />)
    last = m.index + m[0].length
  }
  if (!out.length) return <>{text}</>
  if (last < text.length) out.push(text.slice(last))
  return <>{out}</>
}

const POP_WIDTH = 248

function TermChip({ word, dayMaster }: { word: string; dayMaster: string | null }) {
  const t = useT()
  const [open, setOpen] = useState(false)
  const [shift, setShift] = useState(0)
  const wrap = useRef<HTMLSpanElement>(null)
  const info = termInfo(word, dayMaster ?? undefined)!
  // Closes on a tap elsewhere or Escape
  useEffect(() => {
    if (!open) return
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !wrap.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', close)
    return () => {
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('keydown', close)
    }
  }, [open])
  // Kept inside the window on a narrow screen
  useLayoutEffect(() => {
    if (!open || !wrap.current) return
    const left = wrap.current.getBoundingClientRect().left
    setShift(Math.max(12 - left, Math.min(0, window.innerWidth - 12 - (left + POP_WIDTH))))
  }, [open])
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
        <span className="ai-term-pop" role="note" style={{ left: shift }}>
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
