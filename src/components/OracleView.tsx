// 问事 (第一步: 周易筮占): write the question, cast six lines (coins tossed here, coins tossed by hand,
// yarrow stalks played out here, or six numbers typed in), and read the 本卦 and 之卦 by 朱熹's
// 考變占. The 經 shows in the script of the interface; AI 解读 sits in the right drawer, as on the
// 命理 pages. Casts can be kept, with a note, in this browser only (lib/oracle/yijingLog), and
// exported to a file or imported from one (lib/oracle/yijingBackup).

import { useMemo, useRef, useState } from 'react'
import { yijingPrompt } from '../ai/yijingPrompt'
import {
  castFromValues,
  KAOBIANZHAN_SOURCE,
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
import { exportCasts, exportFileName, planCastImport, planChanges, readCastsFile, type CastImportPlan, type CastsFileError } from '../lib/oracle/yijingBackup'
import { addCast, loadLog, LOG_LIMIT, removeCast, replaceLog, setNote, type CastMethod, type SavedCast } from '../lib/oracle/yijingLog'
import { useSettings, useT, useTerm } from '../settingsContext'
import { AiAnalysis } from './AiAnalysis'
import { RightDrawer } from './RightDrawer'
import './oracle.css'

const METHODS: { method: CastMethod; label: string; note: string }[] = [
  { method: 'coins', label: '页面抛硬币', note: '点一次抛一爻，三枚硬币，字为 2、背为 3，相加得 6–9。' },
  { method: 'coinsByHand', label: '自己抛硬币', note: '手里抛三枚硬币，每次点选有几个「背」（没有字的一面），从下往上共六次。' },
  { method: 'yarrow', label: '揲蓍', note: '按「大衍之数五十」模拟分蓍、挂一、揲四、归奇，每爻三变。' },
  { method: 'entered', label: '输入六个数', note: '已用蓍草或别的方式起好卦：从初爻到上爻填 6、7、8、9。' },
]

const VALUE_NOTE: Record<LineValue, string> = { 6: '老阴', 7: '少阳', 8: '少阴', 9: '老阳' }

/** The reading rule in plain words, through t() (Reading.says, as interface text) */
function useRuleSays(): (cast: Cast) => string {
  const t = useT()
  return (cast) => {
    const r = reading(cast)
    switch (r.ruleId) {
      case 'ZX-0':
        return t('六爻都不变：读本卦卦辞（内卦为贞，外卦为悔）。')
      case 'ZX-1':
        return t('一爻变：读本卦这一变爻的爻辞。')
      case 'ZX-2':
        return t('二爻变：读本卦两个变爻的爻辞，以上面那一爻为主。')
      case 'ZX-3':
        return r.lead === 'ben'
          ? t('三爻变：读本卦和之卦的卦辞。变爻含初爻，属前十卦，以本卦（贞）为主。')
          : t('三爻变：读本卦和之卦的卦辞。变爻不含初爻，属后十卦，以之卦（悔）为主。')
      case 'ZX-4':
        return t('四爻变：读之卦里两个不变爻的爻辞，以下面那一爻为主。')
      case 'ZX-5':
        return t('五爻变：读之卦里那个不变爻的爻辞。')
      default:
        return cast.ben.number === 1
          ? t('六爻全变：乾卦读「用九」。')
          : cast.ben.number === 2
            ? t('六爻全变：坤卦读「用六」。')
            : t('六爻全变：读之卦的卦辞。')
    }
  }
}

/** The script the 經 shows in: 繁體 for the 繁體 interface, the 专有名词 setting in English */
function useScript(): 'hans' | 'hant' {
  const { language, script } = useSettings()
  if (language === 'zh-Hant') return 'hant'
  if (language === 'en') return script === 'trad' ? 'hant' : 'hans'
  return 'hans'
}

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
      <ol className="oracle-passages" data-no-hant>
        {r.passages.map((p, i) => {
          const hex = p.hex === 'ben' ? cast.ben : cast.zhi
          const { label, text } = passageText(cast, p, script)
          return (
            <li key={i} className={i === 0 ? 'main' : ''}>
              <span className="oracle-passage-where">
                {p.hex === 'ben' ? t('本卦') : t('之卦')} {term(hex.name)} · {term(label)}
                {i === 0 && r.passages.length > 1 && <em>{t('为主')}</em>}
              </span>
              <q lang={script === 'hant' ? 'zh-Hant' : 'zh-Hans'}>{text}</q>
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

/** In the 解读 drawer, above AI 解读: which words to read and why, by the rule, offline */
function ReadingCard({ cast }: { cast: Cast }) {
  const t = useT()
  const r = reading(cast)
  const says = useRuleSays()
  return (
    <section className="card chart-reading">
      <h3 className="section-title">{t('读卦规则')}</h3>
      <p>{says(cast)}</p>
      <blockquote className="oracle-quote" data-no-hant>
        {r.quote}
      </blockquote>
      <p className="muted">
        {t('出处：{source}', { source: KAOBIANZHAN_SOURCE })}
        {r.grade === 'B' && ` ${t('原文只说「前十卦主贞，后十卦主悔」；按朱熹卦变图，前十卦正是变爻含初爻的那十个。')}`}
      </p>
    </section>
  )
}

const FILE_ERRORS: Record<CastsFileError, string> = {
  notJson: '读不了这个文件：不是 JSON。',
  foreign: '这不是问事页导出的记录文件。',
  newer: '这个文件来自更新版本的星曆，请先刷新页面再导入。',
}

const shortDate = (at: number) => new Date(at).toLocaleDateString()

function SavedList({
  log,
  openedId,
  onOpen,
  onNote,
  onRemove,
  onImported,
}: {
  log: SavedCast[]
  openedId: string | null
  onOpen: (c: SavedCast) => void
  onNote: (id: string, note: string) => void
  onRemove: (id: string) => void
  onImported: (log: SavedCast[]) => void
}) {
  const t = useT()
  const term = useTerm()
  const fileRef = useRef<HTMLInputElement>(null)
  const [plan, setPlan] = useState<CastImportPlan | null>(null)
  const [message, setMessage] = useState('')

  const download = () => {
    const now = new Date()
    const url = URL.createObjectURL(new Blob([JSON.stringify(exportCasts(log, now), null, 2)], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = exportFileName(now)
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
    setPlan(null)
    setMessage(t('已导出 {n} 卦。文件里有问题原文和备注，请自己保管好。', { n: log.length }))
  }
  const pick = async (file: File) => {
    const read = readCastsFile(await file.text())
    if ('error' in read) {
      setPlan(null)
      return setMessage(t(FILE_ERRORS[read.error]))
    }
    const next = planCastImport(log, read.casts)
    if (!planChanges(next)) {
      setPlan(null)
      return setMessage(
        next.invalid > 0
          ? t('没有新的卦可以导入：{same} 卦已经有了，{invalid} 卦格式不对。', { same: next.same, invalid: next.invalid })
          : t('没有新的卦可以导入：{same} 卦已经有了。', { same: next.same }),
      )
    }
    setPlan(next)
    setMessage('')
  }
  const apply = () => {
    if (!plan) return
    if (!replaceLog(plan.result)) return setMessage(t('没能存进浏览器，可能是存储已满或被禁用了。'))
    onImported(plan.result)
    setMessage(t('已导入 {n} 卦。', { n: plan.add.length }))
    setPlan(null)
  }

  return (
    <section className="card oracle-saved">
      <h3 className="section-title">{t('保存的卦')}</h3>
      <p className="muted">
        {log.length > 0
          ? t('只存在这个浏览器里。可以事后写下结果，看看当时的卦怎么说。')
          : t('还没有保存的卦。以前导出过记录文件的，可以在这里导入。')}
      </p>
      {log.length > 0 && (
        <ul>
          {[...log].reverse().map((c) => {
            const cast = castFromValues(c.values)
            return (
              <li key={c.id} className={c.id === openedId ? 'on' : ''}>
                <button type="button" className="ghost oracle-saved-open" onClick={() => onOpen(c)}>
                  <span>{shortDate(c.at)}</span>
                  <strong>
                    {term(cast.ben.name)}
                    {cast.changing.length > 0 && ` → ${term(cast.zhi.name)}`}
                  </strong>
                  <span className="muted">{c.question || t('（没写问题）')}</span>
                </button>
                <input
                  className="oracle-note"
                  defaultValue={c.note}
                  aria-label={t('后来怎样')}
                  placeholder={t('后来怎样')}
                  onBlur={(e) => e.target.value !== c.note && onNote(c.id, e.target.value)}
                />
                <button type="button" className="ghost" aria-label={t('删除')} title={t('删除')} onClick={() => onRemove(c.id)}>
                  ✕
                </button>
              </li>
            )
          })}
        </ul>
      )}
      <div className="oracle-backup">
        <button type="button" className="ghost" disabled={log.length === 0} onClick={download} title={t('存成一个 JSON 文件，用来备份或搬到别的浏览器')}>
          {t('导出记录')}
        </button>
        <button type="button" className="ghost" onClick={() => fileRef.current?.click()}>
          {t('导入记录')}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          hidden
          aria-label={t('导入记录')}
          onChange={(e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (file) void pick(file)
          }}
        />
      </div>
      {plan && (
        <div className="oracle-import-plan" role="group" aria-label={t('导入前看一下')}>
          <p>
            {t('会新加 {add} 卦，{same} 卦已经有了（跳过）。', { add: plan.add.length, same: plan.same })}
            {plan.noted > 0 && ` ${t('其中 {n} 卦这里没写备注，用文件里的补上。', { n: plan.noted })}`}
          </p>
          {plan.invalid > 0 && <p className="muted">{t('格式不对、不导入的：{n} 条。', { n: plan.invalid })}</p>}
          {plan.dropped.length > 0 && (
            <p className="oracle-import-warn">
              {t('合起来超过 {limit} 卦，最早的 {n} 卦（{from} 到 {to}）会被删掉。要留着，先导出一份。', {
                limit: LOG_LIMIT,
                n: plan.dropped.length,
                from: shortDate(plan.dropped[0].at),
                to: shortDate(plan.dropped[plan.dropped.length - 1].at),
              })}
            </p>
          )}
          <div className="oracle-backup">
            <button type="button" className="primary" onClick={apply}>
              {t('确定导入')}
            </button>
            <button type="button" className="ghost" onClick={() => setPlan(null)}>
              {t('取消')}
            </button>
          </div>
        </div>
      )}
      {message && (
        <p className="muted oracle-backup-note" role="status">
          {message}
        </p>
      )}
    </section>
  )
}
