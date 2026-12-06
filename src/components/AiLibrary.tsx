// The 命理库 in the AI 解读 panel (docs/rfc/RFC-ai-steps.md §6.5): the layers read so far, by chart;
// delete one or a chart's all, export (birth information only when ticked) and import (shown first,
// written on 确定); and on each written layer a note and whether it came true.
import { useEffect, useState } from 'react'
import type { BaziInput } from '../lib/bazi'
import { applyImport, exportLibrary, planImport, type ImportPlan } from '../lib/library/exportImport'
import { LIBRARY_WARN_BYTES, libraryUsage, openLibrary } from '../lib/library/idb'
import { OUTCOMES, type LibraryChart, type Outcome, type ReadingRecord } from '../lib/library/schema'
import { useT } from '../settingsContext'

/** A note and an outcome on a layer kept in the library */
export function RecordNote({ record, onSaved }: { record: ReadingRecord; onSaved: (r: ReadingRecord) => void }) {
  const t = useT()
  const [open, setOpen] = useState(false)
  const [note, setNote] = useState(record.note ?? '')
  const [outcome, setOutcome] = useState<Outcome | ''>(record.outcome ?? '')
  if (!open)
    return (
      <button type="button" className="ghost ai-note-btn" onClick={() => setOpen(true)} title={t('记一句备注，以后回看应验没有')}>
        {record.note || record.outcome ? `✎ ${record.outcome ? t(record.outcome) : t('备注')}` : `✎ ${t('备注')}`}
      </button>
    )
  return (
    <form
      className="ai-note-form"
      onSubmit={async (e) => {
        e.preventDefault()
        const next: ReadingRecord = { ...record, note: note.trim() || undefined, outcome: outcome || undefined, notedAt: new Date().toISOString() }
        await (await openLibrary()).put(next)
        onSaved(next)
        setOpen(false)
      }}
    >
      <input value={note} placeholder={t('备注')} aria-label={t('备注')} onChange={(e) => setNote(e.target.value)} />
      <select value={outcome} aria-label={t('应验没有')} onChange={(e) => setOutcome(e.target.value as Outcome | '')}>
        <option value="">{t('还没看')}</option>
        {OUTCOMES.map((o) => (
          <option key={o} value={o}>
            {t(o)}
          </option>
        ))}
      </select>
      <button type="submit" className="primary">
        {t('保存')}
      </button>
    </form>
  )
}

const day = (iso: string) => iso.slice(0, 10)

/** The library's list, export and import */
export function LibraryPanel({ current }: { current?: { chart: string; name: string; input?: BaziInput } }) {
  const t = useT()
  const [records, setRecords] = useState<ReadingRecord[]>([])
  const [charts, setCharts] = useState<LibraryChart[]>([])
  const [withBirth, setWithBirth] = useState(false)
  const [onlyThis, setOnlyThis] = useState(true)
  const [plan, setPlan] = useState<ImportPlan | null>(null)
  const [message, setMessage] = useState('')
  const [big, setBig] = useState(false)

  const reload = async () => {
    const store = await openLibrary()
    setRecords((await store.list()).sort((a, b) => a.chart.localeCompare(b.chart) || (a.range?.from ?? '').localeCompare(b.range?.from ?? '') || a.key.localeCompare(b.key)))
    setCharts(await store.charts())
  }
  useEffect(() => {
    void reload()
    void libraryUsage().then((u) => setBig((u ?? 0) > LIBRARY_WARN_BYTES))
  }, [])

  const groups = new Map<string, ReadingRecord[]>()
  for (const r of records) groups.set(r.chart, [...(groups.get(r.chart) ?? []), r])
  const nameOf = (chart: string) => charts.find((c) => c.chart === chart)?.name ?? (chart === current?.chart ? current.name : chart)

  const download = () => {
    const named = charts.map((c) => (current && c.chart === current.chart && withBirth ? { ...c, input: current.input } : c))
    const data = exportLibrary(records, named, { chart: onlyThis && current ? current.chart : undefined, withBirth })
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `chroniq-library-${day(data.exportedAt)}.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  const pick = async (file: File | undefined) => {
    if (!file) return
    try {
      setPlan(planImport(records, JSON.parse(await file.text())))
      setMessage('')
    } catch (err) {
      setPlan(null)
      setMessage(t('读不了这个文件：{why}', { why: err instanceof Error ? err.message : String(err) }))
    }
  }

  return (
    <div className="ai-library">
      {big && <p className="ai-error">{t('命理库占用已超过 50 MB，可以导出后清理一些。')}</p>}
      {records.length === 0 && <p className="muted">{t('还没有推演记录。写过的每一层都会存在这里，下次直接沿用。')}</p>}
      {[...groups].map(([chart, list]) => (
        <details key={chart} className="ai-library-chart" open={chart === current?.chart}>
          <summary>
            {nameOf(chart)} <span className="muted">· {t('{n} 条', { n: list.length })}</span>
          </summary>
          <ul>
            {list.map((r) => (
              <li key={r.key}>
                <span>
                  {t(r.layer)} {r.period !== 'natal' ? r.period : ''} · {t(r.aspect)}
                  {r.layer !== '本命' && ` · ${t(r.basis.verdict)}`}
                </span>
                <span className="muted">
                  {day(r.createdAt)} · {r.model}
                  {r.note ? ` · ✎ ${r.note}` : ''}
                  {r.outcome ? ` · ${t(r.outcome)}` : ''}
                </span>
                <button
                  type="button"
                  className="ghost"
                  aria-label={t('删除这一条')}
                  title={t('删除这一条')}
                  onClick={async () => {
                    await (await openLibrary()).delete(r.key)
                    void reload()
                  }}
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
          <button
            type="button"
            className="ghost"
            onClick={async () => {
              if (!window.confirm(t('删除「{name}」的全部推演记录？删了就没有了。', { name: nameOf(chart) }))) return
              await (await openLibrary()).deleteChart(chart)
              void reload()
            }}
          >
            {t('删除这张盘的全部')}
          </button>
        </details>
      ))}
      <div className="ai-library-io">
        {current && (
          <label>
            <input type="checkbox" checked={onlyThis} onChange={(e) => setOnlyThis(e.target.checked)} /> {t('只导出这张盘')}
          </label>
        )}
        {current?.input && (
          <label>
            <input type="checkbox" checked={withBirth} onChange={(e) => setWithBirth(e.target.checked)} /> {t('连出生信息一起导出')}
          </label>
        )}
        <p className="muted row-note">{t('不带出生信息时文件里只有名字和推演文字，但文字里有四柱和大运，仍能大致看出出生年月。')}</p>
        <div className="ai-actions">
          <button type="button" className="ghost" disabled={records.length === 0} onClick={download}>
            {t('导出命理库')}
          </button>
          <label className="ghost button-like">
            {t('导入命理库')}
            <input type="file" accept="application/json,.json" hidden onChange={(e) => void pick(e.target.files?.[0])} />
          </label>
        </div>
        {plan && (
          <div className="ai-import-plan">
            <p>{t('会新加 {add} 条，更新 {change} 条，{same} 条已经有了。', { add: plan.add.length, change: plan.change.length, same: plan.same })}</p>
            {plan.dropped > 0 && <p className="muted">{t('{n} 条格式不对，不导入。', { n: plan.dropped })}</p>}
            <div className="ai-actions">
              <button
                type="button"
                className="primary"
                onClick={async () => {
                  await applyImport(await openLibrary(), plan)
                  setPlan(null)
                  setMessage(t('已导入。'))
                  void reload()
                }}
              >
                {t('确定')}
              </button>
              <button type="button" className="ghost" onClick={() => setPlan(null)}>
                {t('取消')}
              </button>
            </div>
          </div>
        )}
        {message && <p className="muted">{message}</p>}
      </div>
    </div>
  )
}
