// A 命理 page before any birth has been given: asks for it, rather than showing the chart of this moment
// as if it were the reader's own. Nothing is charted until 排盘 is pressed; the chart of this moment is
// still a press away.
import { useState } from 'react'
import type { BaziInput } from '../lib/bazi'
import { useT } from '../settingsContext'
import { BirthForm } from './BirthForm'

/** Where the form starts: noon, so the day is right wherever the hour is not known */
const START: BaziInput = { year: 1995, month: 1, day: 1, hour: 12, minute: 0, gender: 1 }

export function BirthAsk({ onDone, onNow }: { onDone: (input: BaziInput) => void; onNow: () => void }) {
  const t = useT()
  const [draft, setDraft] = useState(START)
  // The date it starts at is nobody's: 排盘 waits for one to be chosen
  const [dated, setDated] = useState(false)
  const change = (next: BaziInput) => {
    if (next.year !== draft.year || next.month !== draft.month || next.day !== draft.day) setDated(true)
    setDraft(next)
  }
  return (
    <section className="birth-ask">
      <h2>{t('先填出生时间')}</h2>
      <p>{t('命盘是按出生的那一刻排的。填好之后，这几页看的就都是你的盘。')}</p>
      {/* Someone born on that very date has nothing to change: having been at the date is enough */}
      <div onBlur={(e) => e.target.closest('.date-parts') && setDated(true)}>
        <BirthForm input={draft} onChange={change} schoolsPanel={null} folding={false} withSchools={false} trueSolar={false} />
      </div>
      {draft.hourUnknown && <p className="birth-ask-note">{t('没关系。八字照样能看，只少一根时柱；星盘不画上升和宫位；紫微要有时辰，会列出十二种给你对照。')}</p>}
      <button type="button" className="birth-ask-go" disabled={!dated} onClick={() => onDone(draft)}>
        {dated ? t('看我的命盘') : t('请先选出生日期')}
      </button>
      <button type="button" className="birth-ask-now" onClick={onNow}>
        {t('先看看此刻的盘')}
      </button>
    </section>
  )
}
