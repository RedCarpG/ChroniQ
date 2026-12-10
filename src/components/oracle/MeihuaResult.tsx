// The 梅花 result panel (RFC-oracle-lab §3, step 6), in the same shell as the 周易 one: the three
// hexagrams with 體 and 用, a line of first candidates (何时, 何方, 何处, 动静), the 体用 and the
// findings by topic, each with its rule number, kind and grade (the source's words and the evidence
// open under it), the conflicts side by side; 看起卦算式 opens the reckoning and the settings used.
import { useState } from 'react'
import type { OracleReport, Finding, Topic } from '../../lib/oracle/meihuaRules'
import { MEIHUA_SCHOOLS } from '../../lib/oracle/meihuaSchools'
import { TRIGRAMS } from '../../lib/oracle/trigrams'
import { useT, useTerm } from '../../settingsContext'
import { HexFigure } from './OracleResult'
import { shortDate } from './SavedCasts'

const TOPICS: { topic: Topic; title: string }[] = [
  { topic: 'overall', title: '总体' },
  { topic: 'move', title: '动静、归期' },
  { topic: 'when', title: '何时' },
  { topic: 'where-dir', title: '何方' },
  { topic: 'where-place', title: '何处' },
  { topic: 'meet', title: '能否遇见' },
  { topic: 'note', title: '说明' },
]

const MOVE: Record<string, string> = { likely: '主动', unlikely: '不动', mixed: '动静未定' }

/** The first candidates in one line: 动静, 何时, 何方, 何处 */
export function Candidates({ c }: { c: Pick<OracleReport['candidates'], 'move' | 'hours' | 'directions'> & { places: { category: string }[] } }) {
  const t = useT()
  const term = useTerm()
  if (!c.move && !c.hours.length && !c.directions.length && !c.places.length) return null
  return (
    <dl className="o3-mh-cands o3-later2" aria-label={t('首选候选')}>
      {c.move && (
        <div>
          <dt>{t('动静')}</dt>
          <dd>{t(MOVE[c.move])}</dd>
        </div>
      )}
      {c.hours.length > 0 && (
        <div>
          <dt>{t('何时')}</dt>
          <dd>{c.hours.map((h) => `${term(h.branch)} ${h.from}–${h.to}`).join(t('、'))}</dd>
        </div>
      )}
      {c.directions.length > 0 && (
        <div>
          <dt>{t('何方')}</dt>
          <dd>{c.directions.map((d) => t(d.dir)).join(t('、'))}</dd>
        </div>
      )}
      {c.places.length > 0 && (
        <div>
          <dt>{t('何处')}</dt>
          <dd>{c.places.map((p) => t(p.category)).join(t('、'))}</dd>
        </div>
      )}
    </dl>
  )
}

export function FindingItem({ f, conflicted }: { f: Finding; conflicted: boolean }) {
  const t = useT()
  const [open, setOpen] = useState(false)
  return (
    <li className={`o3-mh-f${conflicted ? ' conflict' : ''}`}>
      <p className="o3-says">
        {t(f.says)}
        {f.extra?.length ? `：${f.extra.map((e) => t(e)).join(t('，'))}` : ''}{' '}
        <button type="button" className="o3-mh-id" aria-expanded={open} onClick={() => setOpen(!open)} title={t('看依据')}>
          {f.ruleId}
        </button>
        <span className={`o3-grade o3-kind-${f.grade}`} title={t(f.kind)}>
          {f.grade}
        </span>
        {f.kind !== '原文' && <span className="o3-mh-kind">{t(f.kind)}</span>}
        {f.bang && (
          <span className="o3-lr-bang" title={t(f.bang)}>
            !
          </span>
        )}
      </p>
      {open && (
        <div className="o3-mh-why">
          <p>{t(f.evidence.text, Object.fromEntries(Object.entries(f.evidence.params).map(([k, v]) => [k, typeof v === 'string' ? t(v) : v])))}</p>
          {f.quote && <blockquote data-no-hant>「{f.quote}」</blockquote>}
          <cite>{t('出处：{source}', { source: t(f.source) })}</cite>
        </div>
      )}
    </li>
  )
}

export function MeihuaResult({
  report,
  question,
  savedAt,
  logged,
  onLog,
  onAi,
  onAgain,
}: {
  report: OracleReport
  question: string
  savedAt?: number
  logged?: boolean
  /** 记入占验: locks the cast with the asker's own guess; left out for one opened from the records */
  onLog?: (guess: string) => void
  onAi?: () => void
  onAgain: () => void
}) {
  const t = useT()
  const term = useTerm()
  const [full, setFull] = useState(false)
  const [logging, setLogging] = useState(false)
  const [guess, setGuess] = useState('')
  const { cast, candidates } = report
  const inConflict = new Set(report.conflicts.flatMap((c) => [c.a, c.b]))
  const tiTag = (place: 'upper' | 'lower') => (cast.tiPlace === place ? t('体') : t('用'))
  const step = (label: string, terms: { label: string; value: number }[], s: { sum: number; by: number; remainder: number; gives: string | number }) =>
    t('{label}：{terms} = {sum}，除以 {by} 余 {r} → {gives}', {
      label,
      terms: terms.map((x) => `${t(x.label)} ${x.value}`).join(' + '),
      sum: s.sum,
      by: s.by,
      r: s.remainder,
      gives: typeof s.gives === 'number' ? t('第 {n} 爻', { n: s.gives }) : term(s.gives),
    })
  return (
    <div className="o3-res o3-mh">
      {savedAt != null && <p className="o3-res-kept">{t('记于 {date}', { date: shortDate(savedAt) })}</p>}
      {question && (
        <p className="o3-res-q">
          <span>{t('所问')}</span>
          {question}
        </p>
      )}
      <div className="o3-hexes o3-mh-hexes">
        <HexFigure hex={cast.ben} changing={[cast.moving]} tag={`${t('本卦')} · ${t('上{a}下{b}', { a: tiTag('upper'), b: tiTag('lower') })}`} />
        <HexFigure hex={cast.hu} changing={[]} tag={cast.huFromBian ? `${t('互卦')} · ${t('取自变卦')}` : t('互卦')} className="o3-later" />
        <HexFigure hex={cast.bian} changing={[]} tag={t('变卦')} className="o3-later" />
      </div>
      <p className="o3-changing o3-later">
        {t('体{ti}（{tiEl}），用{yong}（{yongEl}），第 {n} 爻动', {
          ti: term(cast.ti),
          tiEl: term(TRIGRAMS[cast.ti].element),
          yong: term(cast.yong),
          yongEl: term(TRIGRAMS[cast.yong].element),
          n: cast.moving,
        })}
      </p>

      {report.questionType !== 'general' && <Candidates c={candidates} />}

      {TOPICS.map(({ topic, title }) => {
        const fs = report.findings.filter((f) => f.topic === topic)
        if (!fs.length) return null
        return (
          <section key={topic} className="o3-mh-topic o3-later3">
            <h3 className="o3-res-h">{t(title)}</h3>
            <ul>
              {fs.map((f) => (
                <FindingItem key={f.ruleId} f={f} conflicted={inConflict.has(f.ruleId)} />
              ))}
            </ul>
          </section>
        )
      })}

      {report.conflicts.length > 0 && (
        <section className="o3-mh-topic o3-mh-conflicts o3-later3">
          <h3 className="o3-res-h">{t('互相矛盾的')}</h3>
          <ul>
            {report.conflicts.map((c) => (
              <li key={`${c.a}-${c.b}`}>
                {t(c.note)} <span className="o3-mh-id">{c.a}</span> × <span className="o3-mh-id">{c.b}</span>
              </li>
            ))}
          </ul>
          <p className="o3-note">{t('两条都列出来，不替你取舍。')}</p>
        </section>
      )}

      <div className="o3-res-actions o3-later3">
        <button type="button" className="o3-btn" aria-expanded={full} onClick={() => setFull(!full)}>
          {full ? t('收起算式') : t('看起卦算式')}
        </button>
        {onLog && (
          <button type="button" className="o3-btn" disabled={logged} aria-expanded={logging && !logged} onClick={() => setLogging(!logging)}>
            {logged ? t('已记入占验') : t('记入占验')}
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
      {full && (
        <div className="o3-full o3-mh-calc">
          <p>
            {cast.input.method === 'time'
              ? t('按此刻起卦：{lunar}，{hour}时', { lunar: cast.time.lunarLabel, hour: term(cast.time.hourBranch) })
              : t('报数起卦：{nums}（{hour}时）', { nums: cast.input.numbers!.join('、'), hour: term(cast.time.hourBranch) })}
          </p>
          <p>{step(t('上卦'), cast.terms.upper, cast.upperStep)}</p>
          <p>{step(t('下卦'), cast.terms.lower, cast.lowerStep)}</p>
          <p>{step(t('动爻'), cast.terms.moving, cast.movingStep)}</p>
          <p>{t('旺衰按{month}月（节气月）', { month: term(cast.time.monthBranch) })}</p>
          <h4>{t('所用流派设置')}</h4>
          <ul>
            {(Object.keys(MEIHUA_SCHOOLS) as (keyof typeof MEIHUA_SCHOOLS)[]).map((k) => (
              <li key={k}>
                {t(MEIHUA_SCHOOLS[k].title)}：{t(MEIHUA_SCHOOLS[k].options.find((o) => o.value === cast.schools[k])!.label)}
              </li>
            ))}
          </ul>
          <p className="o3-note">{report.notes.map((n) => t(n)).join(t('；'))}</p>
        </div>
      )}
    </div>
  )
}

/** In the 解读 drawer, above AI 解读: the rules' findings in short, offline */
export function MeihuaReadingCard({ report, rough }: { report: Pick<OracleReport, 'findings' | 'conflicts'>; rough?: boolean }) {
  const t = useT()
  return (
    <section className="card chart-reading">
      <h3 className="section-title">{t('规则断语')}</h3>
      <ul className="oracle-findings">
        {report.findings
          .filter((f) => f.topic !== 'note')
          .map((f) => (
            <li key={f.ruleId}>
              {t(f.says)}
              {f.extra?.length ? `：${f.extra.map((e) => t(e)).join(t('，'))}` : ''} <span className="muted">{f.ruleId} · {t(f.kind)} · {f.grade}</span>
            </li>
          ))}
      </ul>
      {report.conflicts.length > 0 && <p className="muted">{t('有 {n} 处互相矛盾，两边都列在结果面板里。', { n: report.conflicts.length })}</p>}
      <p className="muted">
        {rough ? t('小六壬只看月、日、时，结果很粗。AI 只解释这些断语，不另起课。') : t('程序看不到起卦时的外应，按原书「静室占卜」之法，只以五行衰旺、体用断。AI 只解释这些断语，不改卦。')}
      </p>
    </section>
  )
}
