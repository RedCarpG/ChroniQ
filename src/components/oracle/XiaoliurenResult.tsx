// The 小六壬 result panel (RFC-oracle-lab §13.3), in the same shell as the others: the palace reached in
// large, the three counts and where each landed, its element, direction and 神, the findings with their
// numbers and grades, then 记入占验, 请 AI 解读 and 再问一事.
import { useState } from 'react'
import { PALACE_INFO, PALACES } from '../../lib/oracle/xiaoliuren'
import type { XiaoliurenReport } from '../../lib/oracle/xiaoliurenRules'
import { useT, useTerm } from '../../settingsContext'
import { FindingItem } from './MeihuaResult'
import { shortDate } from './SavedCasts'

export function XiaoliurenResult({
  report,
  question,
  savedAt,
  logged,
  onLog,
  onAi,
  onAgain,
}: {
  report: XiaoliurenReport
  question: string
  savedAt?: number
  logged?: boolean
  onLog?: (guess: string) => void
  onAi?: () => void
  onAgain: () => void
}) {
  const t = useT()
  const term = useTerm()
  const [logging, setLogging] = useState(false)
  const [guess, setGuess] = useState('')
  const c = report.cast
  const p = PALACE_INFO[c.palace]
  return (
    <div className="o3-res o3-mh o3-xl">
      {savedAt != null && <p className="o3-res-kept">{t('记于 {date}', { date: shortDate(savedAt) })}</p>}
      {question && (
        <p className="o3-res-q">
          <span>{t('所问')}</span>
          {question}
        </p>
      )}
      <div className="o3-xl-palace">
        <strong className="o3-hexname">{term(c.palace)}</strong>
        <span className={`o3-xl-luck ${p.luck === '吉' ? 'good' : 'bad'}`}>{term(p.luck)}</span>
      </div>
      <p className="o3-changing o3-later">
        {t('{element}，{dir}，{deity}', { element: term(p.element), dir: t(p.direction), deity: term(p.deity) })}
      </p>
      <ol className="o3-xl-steps o3-later">
        <li>{t('数月 {n}，落{palace}', { n: c.counts[0], palace: term(PALACES[c.landings[0]]) })}</li>
        <li>{t('数日 {n}，落{palace}', { n: c.counts[1], palace: term(PALACES[c.landings[1]]) })}</li>
        <li>{t('数时 {n}，落{palace}', { n: c.counts[2], palace: term(PALACES[c.landings[2]]) })}</li>
      </ol>
      <section className="o3-mh-topic o3-later3">
        <h3 className="o3-res-h">{t('断语')}</h3>
        <ul>
          {report.findings.map((f) => (
            <FindingItem key={f.ruleId} f={f} conflicted={false} />
          ))}
        </ul>
      </section>
      <div className="o3-res-actions o3-later3">
        {onLog && (
          <button type="button" className="o3-btn" disabled={logged} aria-expanded={logging && !logged} onClick={() => setLogging(!logging)}>
            {logged ? t('已记下待验') : t('记下待验')}
          </button>
        )}
        {onAi && (
          <button type="button" className="o3-btn o3-ai" onClick={onAi}>
            {t('请 AI 解读')}
          </button>
        )}
        <button type="button" className="o3-btn" onClick={onAgain}>
          {savedAt != null ? t('起新的一卦') : t('再问一事')}
        </button>
      </div>
      {onLog && logging && !logged && (
        <form
          className="o3-mh-lock"
          onSubmit={(e) => {
            e.preventDefault()
            if (guess.trim()) onLog(guess)
          }}
        >
          <p className="o3-note">{t('先写下你自己的猜测（常识判断），再锁定。锁定后推断不能改，事后在「记录」里回填实际情况。')}</p>
          <input value={guess} maxLength={80} aria-label={t('你自己的猜测')} placeholder={t('你自己的猜测，如：下午去公司')} onChange={(e) => setGuess(e.target.value)} />
          <button type="submit" className="o3-btn" disabled={!guess.trim()}>
            {t('锁定')}
          </button>
        </form>
      )}
    </div>
  )
}
