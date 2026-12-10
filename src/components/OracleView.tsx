// 问事 (第一步: 周易筮占): write the question, cast six lines (coins tossed here, coins tossed by hand,
// yarrow stalks played out here, or six numbers typed in), and read the 本卦 and 之卦 by 朱熹's
// 考變占. The 經 shows in the script of the interface; AI 解读 sits in the right drawer, as on the
// 命理 pages. Casts can be kept, with a note, in this browser only (lib/oracle/yijingLog), and
// exported to a file or imported from one (lib/oracle/yijingBackup).

import { useMemo, useState } from 'react'
import { yijingPrompt } from '../ai/yijingPrompt'
import {
  castFromValues,
  lineLabel,
  passageText,
  reading,
  tossCoins,
  tossYarrow,
  yijingText,
  type Cast,
  type Hexagram,
  type LineValue,
} from '../lib/oracle/yijing'
import { addCast, loadLog, removeCast, setNote, type CastMethod, type SavedCast } from '../lib/oracle/yijingLog'
import { useT, useTerm } from '../settingsContext'
import { AiAnalysis } from './AiAnalysis'
import { RightDrawer } from './RightDrawer'
import { METHODS } from './oracle/methods'
import { ReadingCard } from './oracle/ReadingCard'
import { useRuleSays, useScript } from './oracle/readingWords'
import { SavedList } from './oracle/SavedCasts'
import './oracle.css'

const VALUE_NOTE: Record<LineValue, string> = { 6: '老阴', 7: '少阳', 8: '少阴', 9: '老阳' }

export function OracleView() {
  const t = useT()
  const [question, setQuestion] = useState('')
  const [method, setMethod] = useState<CastMethod>('coins')
  /** The lines cast so far, 初爻 first */
  const [values, setValues] = useState<LineValue[]>([])
  /** What each toss looked like, for the line it made (coins: 背 count; yarrow: stalks set aside) */
  const [shows, setShows] = useState<string[]>([])
  const [entered, setEntered] = useState('')
  const [log, setLog] = useState<SavedCast[]>(() => loadLog())
  const [savedId, setSavedId] = useState<string | null>(null)
  /** A saved cast opened again from the list */
  const [opened, setOpened] = useState<SavedCast | null>(null)

  const cast = useMemo<Cast | null>(() => {
    const v = opened ? opened.values : values
    return v.length === 6 ? castFromValues(v) : null
  }, [opened, values])
  const shownQuestion = opened ? opened.question : question
  const shownMethod = opened ? opened.method : method
  const aiPrompt = useMemo(() => (cast ? yijingPrompt(shownQuestion, cast, shownMethod) : null), [cast, shownQuestion, shownMethod])

  const restart = () => {
    setValues([])
    setShows([])
    setEntered('')
    setSavedId(null)
    setOpened(null)
  }
  const pickMethod = (m: CastMethod) => {
    setMethod(m)
    restart()
  }
  const addLine = (value: LineValue, show: string) => {
    if (values.length >= 6) return
    setValues([...values, value])
    setShows([...shows, show])
  }
  const tossHere = () => {
    if (method === 'yarrow') {
      const r = tossYarrow()
      addLine(r.value, t('三变去 {a}、{b}、{c} 根', { a: r.removed[0], b: r.removed[1], c: r.removed[2] }))
    } else {
      const r = tossCoins()
      addLine(r.value, r.coins.map((back) => (back ? t('背') : t('字'))).join(' '))
    }
  }
  const enterValues = () => {
    const v = [...entered.replace(/\D/g, '')].map(Number)
    if (v.length !== 6 || v.some((x) => x < 6 || x > 9)) return
    setValues(v as LineValue[])
    setShows(v.map(() => ''))
  }
  const save = () => {
    if (!cast || opened) return
    const next = addCast({ at: Date.now(), question, method, values })
    setLog(next)
    setSavedId(next.at(-1)?.id ?? null)
  }

  const enteredOk = /^[6-9]{6}$/.test(entered.replace(/\D/g, ''))

  return (
    <div className="oracle-page">
      <section className="card oracle-ask">
        <h2 className="section-title">{t('问事')}</h2>
        <p className="muted oracle-caution">{t('用《周易》起一卦，读卦辞和爻辞。结果是传统文化的说法，仅供参考；不要用它推测或打听别人的行踪。')}</p>
        <label className="oracle-question">
          <span>{t('想问的事')}</span>
          <textarea
            value={shownQuestion}
            readOnly={!!opened}
            rows={2}
            placeholder={t('写具体一些，比如「这周找他谈合作合不合适」')}
            onChange={(e) => setQuestion(e.target.value)}
          />
        </label>
        {!opened && (
          <>
            <div className="oracle-methods" role="radiogroup" aria-label={t('起卦方式')}>
              {METHODS.map((m) => (
                <button key={m.method} type="button" role="radio" aria-checked={method === m.method} className={method === m.method ? 'on' : ''} onClick={() => pickMethod(m.method)}>
                  {t(m.label)}
                </button>
              ))}
            </div>
            <p className="muted">{t(METHODS.find((m) => m.method === method)!.note)}</p>
            {values.length < 6 && (
              <div className="oracle-toss">
                {method === 'coins' || method === 'yarrow' ? (
                  <button type="button" className="primary" onClick={tossHere}>
                    {t('起第 {n} 爻', { n: values.length + 1 })}
                  </button>
                ) : method === 'coinsByHand' ? (
                  <div className="oracle-backs" role="group" aria-label={t('第 {n} 爻有几个背', { n: values.length + 1 })}>
                    <span>{t('第 {n} 爻：几个背？', { n: values.length + 1 })}</span>
                    {[0, 1, 2, 3].map((backs) => (
                      <button key={backs} type="button" onClick={() => addLine((6 + backs) as LineValue, t('{n} 个背', { n: backs }))}>
                        {backs}
                      </button>
                    ))}
                  </div>
                ) : (
                  <form
                    className="oracle-enter"
                    onSubmit={(e) => {
                      e.preventDefault()
                      enterValues()
                    }}
                  >
                    <input value={entered} inputMode="numeric" maxLength={11} aria-label={t('六个数，初爻在前')} placeholder="7 8 9 7 6 8" onChange={(e) => setEntered(e.target.value)} />
                    <button type="submit" disabled={!enteredOk}>
                      {t('成卦')}
                    </button>
                  </form>
                )}
              </div>
            )}
          </>
        )}
        {(values.length > 0 || opened) && (
          <div className="oracle-actions">
            {cast && !opened && (
              <button type="button" onClick={save} disabled={!!savedId}>
                {savedId ? t('已保存') : t('保存这一卦')}
              </button>
            )}
            <button type="button" className="ghost" onClick={restart}>
              {opened ? t('起新的一卦') : t('重新起卦')}
            </button>
          </div>
        )}
        {!cast && values.length > 0 && <Lines values={values} shows={shows} />}
      </section>

      {cast && <CastResult cast={cast} />}

      <SavedList
        log={log}
        openedId={opened?.id ?? null}
        onOpen={(c) => {
          setOpened(c)
          setSavedId(null)
        }}
        onNote={(id, note) => setLog(setNote(id, note))}
        onRemove={(id) => {
          setLog(removeCast(id))
          if (opened?.id === id) restart()
        }}
        onImported={(next) => {
          setLog(next)
          if (opened && !next.some((c) => c.id === opened.id)) restart()
          if (savedId && !next.some((c) => c.id === savedId)) setSavedId(null)
        }}
      />

      <RightDrawer label={t('解读')}>
        {cast ? (
          <ReadingCard cast={cast} />
        ) : (
          <section className="card chart-reading">
            <p className="muted">{t('起好一卦后，这里会说明该读哪几句经文，也可以请 AI 解读。')}</p>
          </section>
        )}
        <AiAnalysis id="oracle-ai" prompt={aiPrompt} />
      </RightDrawer>
    </div>
  )
}

/** The lines so far, drawn from the top (上爻) down, with what each toss showed */
function Lines({ values, shows }: { values: LineValue[]; shows: string[] }) {
  const t = useT()
  const term = useTerm()
  return (
    <ol className="oracle-lines" aria-label={t('已起的爻')}>
      {values
        .map((v, i) => ({ v, i }))
        .reverse()
        .map(({ v, i }) => (
          <li key={i}>
            <span className="oracle-line-name">{term(lineLabel(i + 1, v === 7 || v === 9))}</span>
            <HexLine yang={v === 7 || v === 9} moving={v === 6 || v === 9} />
            <span className="muted">
              {v} {t(VALUE_NOTE[v])}
              {shows[i] && ` · ${shows[i]}`}
            </span>
          </li>
        ))}
    </ol>
  )
}

function HexLine({ yang, moving }: { yang: boolean; moving?: boolean }) {
  return (
    <span className={`hex-line${yang ? ' yang' : ' yin'}${moving ? ' moving' : ''}`} aria-hidden="true">
      <span />
      {!yang && <span />}
    </span>
  )
}

function HexFigure({ hex, changing, caption }: { hex: Hexagram; changing: number[]; caption: string }) {
  const t = useT()
  const term = useTerm()
  return (
    <figure className="oracle-hex">
      <figcaption className="muted">{caption}</figcaption>
      <div className="hex-lines" aria-hidden="true">
        {[6, 5, 4, 3, 2, 1].map((p) => (
          <HexLine key={p} yang={((hex.bits >> (p - 1)) & 1) === 1} moving={changing.includes(p)} />
        ))}
      </div>
      <div className="oracle-hex-name">
        <strong>{term(hex.fullName)}</strong>
        <span className="muted">{t('第 {n} 卦', { n: hex.number })}</span>
      </div>
    </figure>
  )
}

function CastResult({ cast }: { cast: Cast }) {
  const t = useT()
  const term = useTerm()
  const script = useScript()
  const r = reading(cast)
  const says = useRuleSays()
  const [full, setFull] = useState(false)
  const changes = cast.changing.length > 0
  return (
    <section className="card oracle-result">
      <div className="oracle-hexes">
        <HexFigure hex={cast.ben} changing={cast.changing} caption={t('本卦')} />
        {changes && (
          <>
            <span className="oracle-arrow" aria-hidden="true">
              →
            </span>
            <HexFigure hex={cast.zhi} changing={[]} caption={t('之卦')} />
          </>
        )}
      </div>
      <p className="oracle-rule">
        {changes
          ? t('变爻：{lines}', { lines: cast.changing.map((p) => term(lineLabel(p, ((cast.ben.bits >> (p - 1)) & 1) === 1))).join(t('、')) })
          : t('六爻都不变')}
      </p>
      <h3 className="section-title">{t('要读的经文')}</h3>
      <ol className="oracle-passages">
        {r.passages.map((p, i) => {
          const hex = p.hex === 'ben' ? cast.ben : cast.zhi
          const { label, text } = passageText(cast, p, script)
          return (
            <li key={i} className={i === 0 ? 'main' : ''}>
              <span className="oracle-passage-where">
                {p.hex === 'ben' ? t('本卦') : t('之卦')} {term(hex.name)} · {term(label)}
                {i === 0 && r.passages.length > 1 && <em>{t('为主')}</em>}
              </span>
              <q lang={script === 'hant' ? 'zh-Hant' : 'zh-Hans'} data-no-hant>
                {text}
              </q>
            </li>
          )
        })}
      </ol>
      <p className="muted oracle-why">
        {says(cast)}{' '}
        <span className="oracle-grade" title={r.grade === 'A' ? t('原文明说') : t('由原文推出，见说明')}>
          {r.grade}
        </span>
      </p>
      <button type="button" className="ghost" aria-expanded={full} onClick={() => setFull(!full)}>
        {full ? t('收起全文') : t('看本卦、之卦全文')}
      </button>
      {full && (
        <div className="oracle-fulltext" data-no-hant>
          {(changes ? [cast.ben, cast.zhi] : [cast.ben]).map((hex) => {
            const text = yijingText(hex.number, script)
            return (
              <dl key={hex.number} lang={script === 'hant' ? 'zh-Hant' : 'zh-Hans'}>
                <dt className="oracle-full-title">{text.name}</dt>
                <dd>{text.judgment}</dd>
                {text.lines.map((line, i) => (
                  <div key={i} className={cast.changing.includes(i + 1) && hex === cast.ben ? 'moving' : ''}>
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
    </section>
  )
}
