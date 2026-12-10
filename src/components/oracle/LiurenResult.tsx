// The 大六壬 result panel (RFC-daliuren §1, R2), in the same shell as the others: the 課名 and 三傳
// (遁干, 六親, 天將, 旬空), the 四課, then on 看全盤 the 天地盤 with its 天將, how the 月將 and 貴人
// came, and the settings. No rule findings yet (R3).
import { useState } from 'react'
import { BRANCHES, type LiurenChart } from '../../lib/oracle/liuren'
import { liurenFindings } from '../../lib/oracle/liurenRules'
import { FindingItem } from './MeihuaResult'
import { useT, useTerm } from '../../settingsContext'

export function LiurenResult({ chart, question, onAi, onAgain }: { chart: LiurenChart; question: string; onAi?: () => void; onAgain: () => void }) {
  const t = useT()
  const term = useTerm()
  const [full, setFull] = useState(false)
  const c = chart
  const findings = liurenFindings(c)
  // where a school setting changes the result: 涉害 (how depth is counted), 庚日's 貴人 (two rhymes)
  const shehai = c.gate === '涉害' || c.via === '涉害'
  // the tag beside the name: the gate, or for 返吟 the rule that chose; nothing when it would repeat the name
  const tag = c.lessonName === c.gate ? c.via : c.gate
  const geng = c.day.stem === '庚'
  return (
    <div className="o3-res o3-mh o3-lr">
      {question && (
        <p className="o3-res-q">
          <span>{t('所问')}</span>
          {question}
        </p>
      )}
      <div className="o3-xl-palace">
        <strong className="o3-hexname">{term(c.lessonName)}</strong>
        {tag && <span className="o3-xl-luck good">{term(tag)}</span>}
        {shehai && (
          <span className="o3-lr-bang" title={t('涉害比深浅的细算法各家有分歧（B），见流派说明')}>
            !
          </span>
        )}
      </div>
      <p className="o3-changing o3-later">
        {t('{day}日 {hour}时，{general}将加{hour}', { day: term(`${c.day.stem}${c.day.branch}`), hour: term(c.hour), general: term(c.general.branch) })}
      </p>
      <h3 className="o3-res-h o3-later">
        {t('三传')}
        {geng && (
          <span className="o3-lr-bang" title={t('庚日的贵人有两种口诀（庚取丑未或午寅），天将随之不同，见流派说明')}>
            !
          </span>
        )}
      </h3>
      <ol className="o3-lr-chain o3-later">
        {c.transmissions.map((s, i) => (
          <li key={i} className={s.void ? 'void' : ''}>
            <span className="o3-lr-pos">{t(['初传', '中传', '末传'][i])}</span>
            <b>{term(s.branch)}</b>
            <span>{s.stem ? term(s.stem) : '—'}</span>
            <span>{term(s.kin)}</span>
            <span>{term(s.general)}</span>
            {s.void && <em>{t('旬空')}</em>}
          </li>
        ))}
      </ol>
      <h3 className="o3-res-h o3-later2">{t('四课')}</h3>
      <table className="o3-lr-lessons o3-later2">
        <tbody>
          <tr>
            {[...c.lessons].reverse().map((l, i) => (
              <td key={i}>{term(l.general)}</td>
            ))}
          </tr>
          <tr>
            {[...c.lessons].reverse().map((l, i) => (
              <td key={i}>
                <b>{term(l.upper)}</b>
              </td>
            ))}
          </tr>
          <tr>
            {[...c.lessons].reverse().map((l, i) => (
              <td key={i}>{term(l.lower)}</td>
            ))}
          </tr>
        </tbody>
      </table>
      <p className="o3-note o3-later2">{t('四课自右向左：一课在右，四课在左。取传据《六壬大全》卷一，已和书中课例核对。')}</p>
      <section className="o3-mh-topic o3-later3">
        <h3 className="o3-res-h">{t('毕法')}</h3>
        {findings.length ? (
          <ul>
            {findings.map((f) => (
              <FindingItem key={f.ruleId} f={f} conflicted={false} />
            ))}
          </ul>
        ) : (
          <p className="o3-note">{t('这一课没有程序能直接判定的毕法条目。')}</p>
        )}
        <p className="o3-note">{t('只收《毕法赋》里凭盘面就能判定的条目；要看年命、要看所问之事的，交给 AI 解读。')}</p>
      </section>
      <div className="o3-res-actions o3-later3">
        <button type="button" className="o3-btn" aria-expanded={full} onClick={() => setFull(!full)}>
          {full ? t('收起全盘') : t('看全盘')}
        </button>
        {onAi && (
          <button type="button" className="o3-btn o3-ai" onClick={onAi}>
            {t('请 AI 解读')}
          </button>
        )}
        <button type="button" className="o3-btn" onClick={onAgain}>
          {t('再问一事')}
        </button>
      </div>
      {full && (
        <div className="o3-full o3-mh-calc">
          <table className="o3-lr-plate">
            <thead>
              <tr>
                <th>{t('地盘')}</th>
                {BRANCHES.map((b) => (
                  <th key={b}>{term(b)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr>
                <th>{t('天盘')}</th>
                {c.heaven.map((b, i) => (
                  <td key={i}>{term(b)}</td>
                ))}
              </tr>
              <tr>
                <th>{t('天将')}</th>
                {c.generals.map((g, i) => (
                  <td key={i}>{term(g).slice(0, 1)}</td>
                ))}
              </tr>
            </tbody>
          </table>
          <p>
            {t('月将{general}（{name}）{term}', { general: term(c.general.branch), name: term(c.general.name), term: c.general.term ? t('，{term}后换将', { term: term(c.general.term) }) : '' })}
          </p>
          <p>{t('{when}贵人在{branch}，{dir}', { when: c.daytime ? t('昼') : t('夜'), branch: term(c.noble.branch), dir: c.noble.forward ? t('顺行') : t('逆行') })}</p>
          <p>{t('旬空：{void}', { void: c.void.map((b) => term(b)).join(t('、')) })}</p>
        </div>
      )}
    </div>
  )
}
