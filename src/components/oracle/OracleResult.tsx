// The result panel beside the table (RFC-oracle-3d §3.1): the 本卦, then the 之卦 coming up after
// it, the changing lines, the rule in plain words with 朱熹's own sentence, the words to read (the
// main one marked) and, on request, the full text of both hexagrams. Plain HTML, so it reads aloud,
// selects and follows the script; it scrolls inside itself when the words run long. At its foot: keep the
// cast (not for one opened from 记录, which says when it was kept), 请 AI 解读 (opens the 解读 drawer) and
// 再问一事 (起新的一卦 for one opened).
import { useState } from 'react'
import { KAOBIANZHAN_SOURCE, lineLabel, passageText, reading, yijingText, type Cast, type Hexagram } from '../../lib/oracle/yijing'
import { plainOf, RIJIANG_SOURCE } from '../../lib/oracle/yijingPlain'
import { useSettings, useT, useTerm } from '../../settingsContext'
import { useRuleSays, useScript } from './readingWords'
import { shortDate } from './SavedCasts'

function HexLines({ hex, changing }: { hex: Hexagram; changing: number[] }) {
  return (
    <span className="o3-hexlines" aria-hidden="true">
      {[6, 5, 4, 3, 2, 1].map((p) => {
        const yang = ((hex.bits >> (p - 1)) & 1) === 1
        const chg = changing.includes(p)
        return (
          <span key={p} className={`o3-line ${yang ? 'yang' : 'yin'}${chg ? ' chg' : ''}`}>
            <span />
            {!yang && <span />}
            {chg && <i>{yang ? '○' : '×'}</i>}
          </span>
        )
      })}
    </span>
  )
}

export function HexFigure({ hex, changing, tag, className }: { hex: Hexagram; changing: number[]; tag: string; className?: string }) {
  const t = useT()
  const term = useTerm()
  return (
    <figure className={`o3-hex${className ? ` ${className}` : ''}`}>
      <HexLines hex={hex} changing={changing} />
      <strong className="o3-hexname">{term(hex.name)}</strong>
      <span className="o3-hexfull">
        {term(hex.fullName)} · {t('第 {n} 卦', { n: hex.number })}
      </span>
      <figcaption className="o3-hextag">{tag}</figcaption>
    </figure>
  )
}

export function OracleResult({
  cast,
  question,
  savedAt,
  saved,
  onSave,
  onAi,
  onAgain,
}: {
  cast: Cast
  question: string
  /** Opened from 记录: when it was kept */
  savedAt?: number
  saved?: boolean
  /** Left out for a cast opened from 记录 */
  onSave?: () => void
  onAi?: () => void
  onAgain: () => void
}) {
  const t = useT()
  const term = useTerm()
  const script = useScript()
  const { language } = useSettings()
  const says = useRuleSays()
  const r = reading(cast)
  const [full, setFull] = useState(false)
  const changes = cast.changing.length > 0
  const lang = script === 'hant' ? 'zh-Hant' : 'zh-Hans'
  return (
    <div className="o3-res">
      {savedAt != null && <p className="o3-res-kept">{t('保存于 {date}', { date: shortDate(savedAt) })}</p>}
      {question && (
        <p className="o3-res-q">
          <span>{t('所问')}</span>
          {question}
        </p>
      )}
      <div className="o3-hexes">
        <HexFigure hex={cast.ben} changing={cast.changing} tag={changes ? t('本卦') : `${t('本卦')} · ${t('六爻都不变')}`} />
        {changes && (
          <>
            <span className="o3-arrow o3-later" aria-hidden="true">
              →
            </span>
            <HexFigure hex={cast.zhi} changing={[]} tag={t('之卦')} className="o3-later" />
          </>
        )}
      </div>
      {changes && (
        <p className="o3-changing o3-later">
          {t('变爻：{lines}', { lines: cast.changing.map((p) => term(lineLabel(p, ((cast.ben.bits >> (p - 1)) & 1) === 1))).join(t('、')) })}
        </p>
      )}
      <div className="o3-rule o3-later2">
        <p className="o3-says">
          {says(cast)}{' '}
          <span className="o3-grade" title={r.grade === 'A' ? t('原文明说') : t('由原文推出，见说明')}>
            {r.grade}
          </span>
        </p>
        <blockquote>
          <span data-no-hant>「{r.quote}」</span>
          <cite>{t('出处：{source}', { source: KAOBIANZHAN_SOURCE })}</cite>
        </blockquote>
        {r.grade === 'B' && <p className="o3-note">{t('原文只说「前十卦主贞，后十卦主悔」；按朱熹卦变图，前十卦正是变爻含初爻的那十个。')}</p>}
      </div>
      <h3 className="o3-res-h o3-later3">{t('要读的经文')}</h3>
      <ol className="o3-pass o3-later3">
        {r.passages.map((p, i) => {
          const hex = p.hex === 'ben' ? cast.ben : cast.zhi
          const { label, text } = passageText(cast, p, script)
          const plain = plainOf(cast, p)
          return (
            <li key={i} className={i === 0 ? 'main' : ''}>
              <h4>
                {p.hex === 'ben' ? t('本卦') : t('之卦')} {term(hex.name)} · {term(label)}
                {i === 0 && r.passages.length > 1 && <em>{t('为主')}</em>}
              </h4>
              {/* the words as the chosen script has them; only they are kept from the page's 繁體 conversion */}
              <p lang={lang} data-no-hant>
                {text}
              </p>
              <div className="o3-plain">
                {/* The commentary is classical Chinese: no help to someone reading in English */}
                {language !== 'en' && (
                  <p>
                    <span>{t('古注')}</span>「{plain.quote}」
                    <cite>{RIJIANG_SOURCE}</cite>
                  </p>
                )}
                <p>
                  <span>{t('大意')}</span>
                  {language === 'en' ? plain.en : plain.zh}
                </p>
              </div>
            </li>
          )
        })}
      </ol>
      <div className="o3-res-actions o3-later3">
        <button type="button" className="o3-btn" aria-expanded={full} onClick={() => setFull(!full)}>
          {full ? t('收起全文') : t('看本卦、之卦全文')}
        </button>
        {onSave && (
          <button type="button" className="o3-btn" disabled={saved} onClick={onSave}>
            {saved ? t('已保存') : t('保存这一卦')}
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
      {full && (
        <div className="o3-full" data-no-hant>
          {(changes ? [cast.ben, cast.zhi] : [cast.ben]).map((hex) => {
            const text = yijingText(hex.number, script)
            return (
              <dl key={hex.number} lang={lang}>
                <dt className="o3-full-title">{text.name}</dt>
                <dd>{text.judgment}</dd>
                {text.lines.map((line, i) => (
                  <div key={i} className={cast.changing.includes(i + 1) && hex === cast.ben ? 'chg' : ''}>
                    <dt>{term(lineLabel(i + 1, ((hex.bits >> i) & 1) === 1))}</dt>
                    <dd>{line}</dd>
                  </div>
                ))}
                {text.extra && (
                  <div>
                    <dt>{text.extra.label}</dt>
                    <dd>{text.extra.text}</dd>
                  </div>
                )}
              </dl>
            )
          })}
        </div>
      )}
    </div>
  )
}
