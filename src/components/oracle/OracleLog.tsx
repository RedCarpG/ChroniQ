// 占验记录 in the 问事 table's 记录 panel (RFC-oracle-lab §4.6): the 梅花, 小六壬 and 六壬 casts locked before the
// event, each with its date, 本卦 → 变卦, question and the digest's first 8 characters (marked when the
// locked part no longer matches), filled in afterwards with what happened; the counts against chance and
// against the asker's own guesses at the top; export and import at the foot.
import { useEffect, useRef, useState } from 'react'
import { castMeihua } from '../../lib/oracle/meihua'
import type { MeihuaSchoolSettings } from '../../lib/oracle/meihuaSchools'
import { castXiaoliuren, type XiaoliurenInput } from '../../lib/oracle/xiaoliuren'
import { castLiuren, type LiurenSchoolSettings } from '../../lib/oracle/liuren'
import type { LiurenInput } from '../../lib/oracle/liurenReport'
import type { CastTimeSchools } from '../../lib/oracle/castTime'
import { PLACE_CATEGORIES, type PlaceCategory } from '../../lib/oracle/meihuaRules'
import {
  DIRECTIONS,
  exportOracleLog,
  intact,
  oracleLogFileName,
  planOracleImport,
  replaceOracleLog,
  statsOf,
  type Direction,
  type ItemStats,
  type LogEntry,
  type LogSystem,
  type OracleLog,
  type OracleLogFileError,
  type OracleLogImportPlan,
  type Outcome,
} from '../../lib/oracle/oracleLog'
import { useT, useTerm } from '../../settingsContext'
import { shortDate } from './SavedCasts'

const FILE_ERRORS: Record<OracleLogFileError, string> = {
  notJson: '读不了这个文件：不是 JSON。',
  foreign: '这不是占验记录导出的文件。',
  newer: '这个文件来自更新版本的星曆，请先刷新页面再导入。',
}

const SYSTEM_NAMES: Record<LogSystem, string> = { meihua: '梅花', xiaoliuren: '小六壬', liuren: '六壬' }

/** What the entry came to: 本卦 → 变卦 for 梅花, the palace for 小六壬, 课名 and 初传 for 六壬 (worked out again) */
function entryNames(e: LogEntry): string[] | null {
  try {
    if (e.locked.system === 'xiaoliuren') return [castXiaoliuren(e.locked.input as XiaoliurenInput, e.locked.schools as CastTimeSchools).palace]
    if (e.locked.system === 'liuren') {
      const c = castLiuren((e.locked.input as LiurenInput).at, e.locked.schools as LiurenSchoolSettings)
      return [c.lessonName, c.transmissions.map((s) => s.branch).join('')]
    }
    const c = castMeihua(e.locked.input, e.locked.schools as MeihuaSchoolSettings)
    return [c.ben.name, c.bian.name]
  } catch {
    return null
  }
}

const tri = (v: boolean | null) => (v === null ? '' : v ? 'yes' : 'no')
const fromTri = (v: string) => (v === '' ? null : v === 'yes')

function OutcomeForm({ entry, onSave, onCancel }: { entry: LogEntry; onSave: (o: Outcome) => void; onCancel: () => void }) {
  const t = useT()
  const o = entry.outcome
  const [moved, setMoved] = useState(tri(o?.moved ?? null))
  const [time, setTime] = useState(o?.time ?? '')
  const [direction, setDirection] = useState<string>(o?.direction ?? '')
  const [place, setPlace] = useState<string>(o?.place ?? '')
  const [guessRight, setGuessRight] = useState(tri(o?.guessRight ?? null))
  const [note, setNote] = useState(o?.note ?? '')
  return (
    <form
      className="oracle-outcome"
      onSubmit={(e) => {
        e.preventDefault()
        onSave({
          moved: fromTri(moved),
          time: /^\d{2}:\d{2}$/.test(time) ? time : null,
          direction: (direction || null) as Direction | '不确定' | null,
          place: (place || null) as PlaceCategory | null,
          guessRight: fromTri(guessRight),
          note: note.trim(),
          at: Date.now(),
        })
      }}
    >
      <label>
        {t('出门了吗')}
        <select value={moved} onChange={(e) => setMoved(e.target.value)}>
          <option value="">{t('不知道')}</option>
          <option value="yes">{t('出门了')}</option>
          <option value="no">{t('没出门')}</option>
        </select>
      </label>
      <label>
        {t('实际时间')}
        <input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
      </label>
      <label>
        {t('实际方向')}
        <select value={direction} onChange={(e) => setDirection(e.target.value)}>
          <option value="">{t('不知道')}</option>
          {DIRECTIONS.map((d) => (
            <option key={d} value={d}>
              {t(d)}
            </option>
          ))}
          <option value="不确定">{t('不确定')}</option>
        </select>
      </label>
      <label>
        {t('实际场所')}
        <select value={place} onChange={(e) => setPlace(e.target.value)}>
          <option value="">{t('不知道')}</option>
          {PLACE_CATEGORIES.map((p) => (
            <option key={p} value={p}>
              {t(p)}
            </option>
          ))}
        </select>
      </label>
      <label>
        {t('事前猜对了吗')}
        <select value={guessRight} onChange={(e) => setGuessRight(e.target.value)}>
          <option value="">{t('不好说')}</option>
          <option value="yes">{t('猜对了')}</option>
          <option value="no">{t('没猜对')}</option>
        </select>
      </label>
      <input className="oracle-note" value={note} aria-label={t('备注')} placeholder={t('备注')} onChange={(e) => setNote(e.target.value)} />
      <div className="oracle-backup">
        <button type="submit" className="primary">
          {t('保存结果')}
        </button>
        <button type="button" className="ghost" onClick={onCancel}>
          {t('取消')}
        </button>
      </div>
    </form>
  )
}

function StatLine({ label, s, enough }: { label: string; s: ItemStats; enough: boolean }) {
  const t = useT()
  if (s.filled === 0) return null
  return (
    <li>
      {t('{label}：命中 {hits} / {filled}，随机猜中约 {chance}', { label: t(label), hits: s.hits, filled: s.filled, chance: s.chance.toFixed(1) })}
      {enough && ` ${t('（{rate}%，随机约 {base}%）', { rate: Math.round((s.hits / s.filled) * 100), base: Math.round((s.chance / s.filled) * 100) })}`}
    </li>
  )
}

export function OracleLogList({
  log,
  openedId,
  onOpen,
  onOutcome,
  onRemove,
  onImported,
}: {
  log: OracleLog
  openedId: string | null
  onOpen: (e: LogEntry) => void
  onOutcome: (id: string, o: Outcome) => void
  onRemove: (id: string) => void
  onImported: (log: OracleLog) => void
}) {
  const t = useT()
  const term = useTerm()
  const fileRef = useRef<HTMLInputElement>(null)
  const [editing, setEditing] = useState<string | null>(null)
  const [plan, setPlan] = useState<OracleLogImportPlan | null>(null)
  const [message, setMessage] = useState('')
  const [broken, setBroken] = useState<Set<string>>(new Set())
  useEffect(() => {
    let gone = false
    void Promise.all(log.entries.map(async (e) => [e.id, await intact(e).catch(() => false)] as const)).then((r) => {
      if (!gone) setBroken(new Set(r.filter(([, ok]) => !ok).map(([id]) => id)))
    })
    return () => {
      gone = true
    }
  }, [log])
  const st = statsOf(log)
  // counted apart by 占法 (Q4), in the order they first appear
  const systems = [...new Set(log.entries.filter((e) => e.outcome).map((e) => e.locked.system))]

  const download = () => {
    const now = new Date()
    const url = URL.createObjectURL(new Blob([JSON.stringify(exportOracleLog(log, now), null, 2)], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = oracleLogFileName(now)
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
    setPlan(null)
    setMessage(t('已导出 {n} 条。文件里有问题原文和事前猜测，请自己保管好。', { n: log.entries.length }))
  }
  const pick = async (file: File) => {
    const next = planOracleImport(await file.text(), log)
    if ('error' in next) {
      setPlan(null)
      return setMessage(t(FILE_ERRORS[next.error]))
    }
    if (next.add.length === 0 && next.filled === 0) {
      setPlan(null)
      return setMessage(t('没有新的记录可以导入：{same} 条已经有了，{invalid} 条格式不对。', { same: next.same, invalid: next.invalid }))
    }
    setPlan(next)
    setMessage('')
  }
  const apply = () => {
    if (!plan) return
    if (!replaceOracleLog(plan.result)) return setMessage(t('没能存进浏览器，可能是存储已满或被禁用了。'))
    onImported(plan.result)
    setMessage(t('已导入 {n} 条。', { n: plan.add.length }))
    setPlan(null)
  }

  return (
    <section className="card oracle-saved oracle-log">
      <h3 className="section-title">{t('占验记录')}</h3>
      <p className="muted">
        {log.entries.length > 0
          ? t('起卦前锁定的推断，事后回填实际情况，看它比随机和你自己的猜测准不准。只存在这个浏览器里。')
          : t('还没有占验记录。起卦后点「记入占验」，先写下自己的猜测再锁定。')}
      </p>
      {st.filledIn > 0 && (
        <div className="oracle-stats" aria-label={t('命中统计')}>
          {systems.map((sys) => {
            const ss = statsOf(log, sys)
            return (
              <ul key={sys}>
                {systems.length > 1 && <li className="oracle-stats-h">{t('{system}（{n} 条）', { system: term(SYSTEM_NAMES[sys]), n: ss.filledIn })}</li>}
                <StatLine label="时辰" s={ss.hour} enough={ss.enough} />
                <StatLine label="方位" s={ss.direction} enough={ss.enough} />
                <StatLine label="场所" s={ss.place} enough={ss.enough} />
                <StatLine label="动静" s={ss.move} enough={ss.enough} />
              </ul>
            )
          })}
          {st.guess.judged > 0 && (
            <ul>
              <li>{t('事前猜测：猜对 {right} / {judged}', st.guess)}</li>
            </ul>
          )}
          <p className="muted">
            {t('已回填 {n} 条', { n: st.filledIn })}
            {st.deleted > 0 && `，${t('已删除 {n} 条', { n: st.deleted })}`}
            {!st.enough && `。${t('不到 {n} 条只看次数，不算比例。', { n: 30 })}`}
          </p>
          <p className="muted">{t('借用的方位、时辰也计入统计，正好检验借用的规则灵不灵。')}</p>
        </div>
      )}
      {log.entries.length > 0 && (
        <ul>
          {[...log.entries].reverse().map((e) => {
            const names = entryNames(e)
            return (
              <li key={e.id} className={e.id === openedId ? 'on' : ''}>
                <button type="button" className="ghost oracle-saved-open" onClick={() => onOpen(e)}>
                  <span>
                    {shortDate(e.locked.at)} · {e.digest.slice(0, 8)}
                    {broken.has(e.id) && <em className="oracle-broken"> {t('记录被改动')}</em>}
                  </span>
                  <strong>
                    {term(SYSTEM_NAMES[e.locked.system])} · {names ? names.map((n) => term(n)).join(' → ') : '—'}
                  </strong>
                  <span className="muted">{e.locked.question || t('（没写问题）')}</span>
                  <span className="muted">{e.outcome ? t('已回填') : t('待回填')}</span>
                </button>
                <button type="button" className="ghost" aria-label={t('删除')} title={t('删除')} onClick={() => onRemove(e.id)}>
                  ✕
                </button>
                {editing === e.id ? (
                  <OutcomeForm
                    entry={e}
                    onCancel={() => setEditing(null)}
                    onSave={(o) => {
                      onOutcome(e.id, o)
                      setEditing(null)
                    }}
                  />
                ) : (
                  <button type="button" className="ghost oracle-fill" onClick={() => setEditing(e.id)}>
                    {e.outcome ? t('改回填') : t('回填结果')}
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      )}
      <div className="oracle-backup">
        <button type="button" className="ghost" disabled={log.entries.length === 0} onClick={download}>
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
          <p>{t('会新加 {add} 条，{same} 条已经有了（跳过），其中 {filled} 条用文件里的结果补上。', { add: plan.add.length, same: plan.same, filled: plan.filled })}</p>
          {plan.invalid > 0 && <p className="muted">{t('格式不对、不导入的：{n} 条。', { n: plan.invalid })}</p>}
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
