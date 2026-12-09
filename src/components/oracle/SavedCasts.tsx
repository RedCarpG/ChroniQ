// The casts kept in this browser, on both 问事 pages (the 2D one, and the 3D table's 记录 panel): each
// with its date, 本卦 → 之卦 and question, a note written afterwards, and delete; below them export to a
// file and import from one (Y5: lib/oracle/yijingBackup), shown as a plan before anything is written.
import { useRef, useState } from 'react'
import { castFromValues } from '../../lib/oracle/yijing'
import { exportCasts, exportFileName, planCastImport, planChanges, readCastsFile, type CastImportPlan, type CastsFileError } from '../../lib/oracle/yijingBackup'
import { LOG_LIMIT, replaceLog, type SavedCast } from '../../lib/oracle/yijingLog'
import { useT, useTerm } from '../../settingsContext'

const FILE_ERRORS: Record<CastsFileError, string> = {
  notJson: '读不了这个文件：不是 JSON。',
  foreign: '这不是问事页导出的记录文件。',
  newer: '这个文件来自更新版本的星曆，请先刷新页面再导入。',
}

/** The day a cast was made, 2026-12-07, in local time: the same in every language and browser (the
 *  browser's own date order is 12/7/2026 in an English browser, whatever the page's language) */
export const shortDate = (at: number) => {
  const d = new Date(at)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function SavedList({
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
