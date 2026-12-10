// 问事 as a scene (docs/rfc/RFC-oracle-3d.md, steps S1–S2, S5): a table at
// night with three coins on the felt. Write the question and cast six lines, by one of four ways (the
// 起卦方式 overlay under the title): 页面掷, the default, each toss decided first (tossCoins, crypto
// random) and then played out by the scene (scene/tableScene, three.js, loaded on its own); 手里掷, the
// reader's own coins, the table's turned over to show what they showed; 揲蓍, played out in the record
// only for now; or six numbers typed in. The lines gather on the left, 初爻 at the bottom; after the
// sixth the table steps aside and the result panel (OracleResult) shows the 本卦, the 之卦, the rule and
// the words, with 保存, 请 AI 解读 (the 解读 drawer) and 再问一事. 记录, by the title,
// slides the kept casts out from the left (SavedCasts, with Y5's export and import); one opened is laid
// out as the result, without a toss.
//
// Everything said is in the HTML layer: the canvas is only a picture (aria-hidden). With reduced
// motion the coins are simply down; without WebGL the page is the same on a dark ground. While the
// 解读 drawer covers the page (full width, or a narrower window) the scene stops drawing; at half width
// beside it the scene is laid out again in what is left. ?seed=N fixes the coins and their flight.
import '@fontsource/zcool-xiaowei/400.css'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { meihuaPrompt } from '../../ai/meihuaPrompt'
import { xiaoliurenPrompt } from '../../ai/xiaoliurenPrompt'
import { liurenPrompt } from '../../ai/liurenPrompt'
import { BRANCHES, DEFAULT_LIUREN_SCHOOLS, type LiurenChart, type LiurenSchoolSettings } from '../../lib/oracle/liuren'
import { liurenReport, type LiurenInput, type LiurenReport } from '../../lib/oracle/liurenReport'
import { castXiaoliuren, PALACES, type XiaoliurenInput } from '../../lib/oracle/xiaoliuren'
import type { CastTimeSchools } from '../../lib/oracle/castTime'
import { xiaoliurenReport, type XiaoliurenReport } from '../../lib/oracle/xiaoliurenRules'
import type { MeihuaSchoolSettings } from '../../lib/oracle/meihuaSchools'
import { yijingPrompt } from '../../ai/yijingPrompt'
import { castMeihua, type MeihuaInput } from '../../lib/oracle/meihua'
import { meihuaReport, type OracleReport, type Posture, type QuestionType } from '../../lib/oracle/meihuaRules'
import { loadMeihuaSchools } from '../../lib/oracle/meihuaSchools'
import { addEntry, loadOracleLog, lockOf, lockOfLiuren, lockOfXiaoliuren, removeEntry, setOutcome, type LogEntry, type OracleLog } from '../../lib/oracle/oracleLog'
import { castFromValues, tossCoins, tossYarrow, type LineValue, type Random } from '../../lib/oracle/yijing'
import { addCast, loadLog, removeCast, setNote, type CastMethod, type SavedCast } from '../../lib/oracle/yijingLog'
import { seeded } from '../../lib/oracle/tossPlan'
import { useSettings, useT, useTerm, useZhOut } from '../../settingsContext'
import { AiAnalysis } from '../AiAnalysis'
import { RightDrawer, useDrawerWidth } from '../RightDrawer'
import { loadSystem, LR_METHODS, MEIHUA_METHODS, METHODS, XL_METHODS, POSTURES, QUESTION_TYPES, saveSystem, SYSTEMS, type MeihuaWay, type OracleSystem } from './methods'
import { MeihuaReadingCard, MeihuaResult } from './MeihuaResult'
import { OracleLogList } from './OracleLog'
import { XiaoliurenResult } from './XiaoliurenResult'
import { LiurenResult } from './LiurenResult'
import { OracleResult } from './OracleResult'
import { ReadingCard } from './ReadingCard'
import { SavedList } from './SavedCasts'
import type { Backs, PalmProps, RodProps, ShiPanProps, TableScene } from './scene/tableScene'
import './oracle3d.css'

interface Line {
  value: LineValue
  /** The coins' faces (true: 背), for a line cast with coins */
  backs?: Backs
  /** What the yarrow did, for a line cast with stalks */
  stalks?: string
}

const POSITIONS = ['初爻', '二爻', '三爻', '四爻', '五爻', '上爻']
const VALUE_NAME: Record<LineValue, string> = { 6: '老阴', 7: '少阳', 8: '少阴', 9: '老阳' }
const moving = (v: LineValue) => v === 6 || v === 9

/** Three coins showing `n` 背, laid out by `turn` (which coins they are only changes the look) */
export function backsOf(n: number, turn: number): Backs {
  const at = (i: number) => (i + turn) % 3 < n
  return [at(0), at(1), at(2)]
}
/** The coins as they would have fallen for a line: 6 is three 字, 9 three 背 */
const lineBacks = (v: LineValue, i: number) => backsOf(v - 6, i)

const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/** ?seed=N: the same coins and the same flights every time (screenshots); otherwise crypto random */
function seedFromUrl(): number | null {
  if (typeof location === 'undefined') return null
  const s = new URLSearchParams(location.search).get('seed')
  return s && /^\d+$/.test(s) ? Number(s) : null
}

/** Whether the window is wide enough for the 解读 drawer at half width to lie beside the page (styles.css) */
function useWideWindow() {
  const query = '(min-width: 1360px)'
  const [wide, setWide] = useState(() => typeof window.matchMedia === 'function' && window.matchMedia(query).matches)
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return
    const mq = window.matchMedia(query)
    const on = () => setWide(mq.matches)
    mq.addEventListener?.('change', on)
    return () => mq.removeEventListener?.('change', on)
  }, [])
  return wide
}

/** A layer opened by a button: Escape or a press outside folds it, and the focus goes back to the button */
function useLayer(open: boolean, close: () => void, layer: RefObject<HTMLElement | null>, opener: RefObject<HTMLElement | null>) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      close()
      opener.current?.focus()
    }
    const onDown = (e: PointerEvent) => {
      const at = e.target as Node
      if (!layer.current?.contains(at) && !opener.current?.contains(at)) close()
    }
    document.addEventListener('keydown', onKey, true)
    document.addEventListener('pointerdown', onDown)
    return () => {
      document.removeEventListener('keydown', onKey, true)
      document.removeEventListener('pointerdown', onDown)
    }
  }, [open, close, layer, opener])
}

type SceneState = 'loading' | 'ready' | 'flat'

/** How far the 天盤 is turned: 月將 − 占時 */
const p2 = (n: number) => String(n).padStart(2, '0')
const clockLabel = (c: { year: number; month: number; day: number; hour: number; minute: number }) => `${c.year}-${p2(c.month)}-${p2(c.day)} ${p2(c.hour)}:${p2(c.minute)}`
const lrShift = (c: LiurenChart) => (BRANCHES.indexOf(c.general.branch) - BRANCHES.indexOf(c.hour) + 12) % 12

const pad = (n: number) => String(n).padStart(2, '0')
/** Now, as a datetime-local value in the browser's own zone */
function nowLocal(): string {
  const d = new Date()
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function OracleView() {
  const t = useT()
  const term = useTerm()
  // words drawn on the 3D board are not on the page, so the page's 繁體 pass does not reach them
  const zhOut = useZhOut()
  // the record's coin marks are one letter in English (heads, tails do not fit a coin)
  const english = useSettings().language === 'en'
  const [question, setQuestion] = useState('')
  const [asked, setAsked] = useState(false)
  const [method, setMethod] = useState<CastMethod>('coins')
  const [lines, setLines] = useState<Line[]>([])
  const [entered, setEntered] = useState('')
  const [busy, setBusy] = useState(false)
  const [said, setSaid] = useState('')
  const [done, setDone] = useState(false)
  const [state, setState] = useState<SceneState>('loading')
  const [log, setLog] = useState<SavedCast[]>(() => loadLog())
  const [savedId, setSavedId] = useState<string | null>(null)
  /** A kept cast opened from 记录 */
  const [opened, setOpened] = useState<SavedCast | null>(null)
  const [methodsOpen, setMethodsOpen] = useState(false)
  /** A way picked while lines are cast: asked about first */
  const [switching, setSwitching] = useState<CastMethod | null>(null)
  const [recordsOpen, setRecordsOpen] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  /** 占法: 周易 or 梅花 (RFC-oracle-lab §3.1), remembered */
  const [system, setSystem] = useState<OracleSystem>(loadSystem)
  const [systemsOpen, setSystemsOpen] = useState(false)
  /** A 占法 picked while lines are cast: asked about first */
  const [switchingSystem, setSwitchingSystem] = useState<OracleSystem | null>(null)
  const [mhWay, setMhWay] = useState<MeihuaWay>('time')
  const [qType, setQType] = useState<QuestionType>('traveler')
  const [posture, setPosture] = useState<Posture | ''>('')
  const [mhWhen, setMhWhen] = useState(nowLocal)
  const [mhNumbers, setMhNumbers] = useState('')
  const [report, setReport] = useState<OracleReport | null>(null)
  const [oracleLog, setOracleLog] = useState<OracleLog>(() => loadOracleLog())
  /** The 梅花 cast just locked into 占验记录, or one opened from it */
  const [loggedId, setLoggedId] = useState<string | null>(null)
  const [openedLog, setOpenedLog] = useState<LogEntry | null>(null)
  const [recordsTab, setRecordsTab] = useState<'saved' | 'log'>(() => (loadSystem() === 'meihua' ? 'log' : 'saved'))
  const mh = system === 'meihua'
  const xl = system === 'xiaoliuren'
  const lr = system === 'liuren'
  /** The ways read by rules (梅花, 小六壬, 六壬): cast at once from a time or numbers, then a report */
  const ruled = mh || xl || lr
  const [lrChart, setLrChart] = useState<{ chart: LiurenChart; at: string; report: LiurenReport } | null>(null)
  const [xlReport, setXlReport] = useState<XiaoliurenReport | null>(null)
  const [drawerWidth, setDrawerWidth] = useDrawerWidth()
  const wide = useWideWindow()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const backdropRef = useRef<HTMLDivElement>(null)
  const sceneRef = useRef<TableScene | null>(null)
  const sceneMod = useRef<typeof import('./scene/tableScene') | null>(null)
  const systemsRef = useRef<HTMLDivElement>(null)
  const systemsButton = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLElement>(null)
  const methodsRef = useRef<HTMLDivElement>(null)
  const methodsButton = useRef<HTMLButtonElement>(null)
  const recordsRef = useRef<HTMLElement>(null)
  const recordsButton = useRef<HTMLButtonElement>(null)
  const timer = useRef(0)
  const reduce = useMemo(reducedMotion, [])
  // the coins' faces, and each toss's flight: from ?seed= when given
  const dice = useMemo(() => {
    const seed = seedFromUrl()
    if (seed == null) return { random: undefined as Random | undefined, flight: () => (crypto.getRandomValues(new Uint32Array(1))[0] >>> 0) }
    const r = seeded(seed)
    let n = 0
    return { random: ((k: number) => Math.floor(r() * k)) as Random, flight: () => seed * 64 + ++n }
  }, [])

  // the scene: loaded on its own (three.js), made once, gone with the page
  useEffect(() => {
    let gone = false
    import('./scene/tableScene')
      .then((mod) => {
        if (gone || !canvasRef.current) return
        sceneMod.current = mod
        try {
          const scene = mod.createTableScene(canvasRef.current, { reducedMotion: reduce, onLost: () => setState('flat') })
          sceneRef.current = scene
          void scene.ready.then(() => !gone && setState((s) => (s === 'loading' ? 'ready' : s)))
        } catch {
          setState('flat')
        }
      })
      .catch(() => !gone && setState('flat'))
    return () => {
      gone = true
      clearTimeout(timer.current)
      sceneRef.current?.dispose()
      sceneRef.current = null
    }
  }, [reduce])
  // WebGL gone: drop the scene, keep the page
  useEffect(() => {
    if (state !== 'flat' || !sceneRef.current) return
    sceneRef.current.dispose()
    sceneRef.current = null
  }, [state])

  // tell the scene where the result panel lies over it, so the table steps aside into the room left. The
  // scene is as wide as the window, or (the 解读 drawer open at half width beside the page) what it leaves.
  useLayoutEffect(() => {
    const panel = panelRef.current
    const backdrop = backdropRef.current
    if (!panel) return
    const measure = () => {
      const r = panel.getBoundingClientRect()
      const b = backdrop?.getBoundingClientRect()
      const W = b?.width || window.innerWidth || 1
      const H = b?.height || window.innerHeight || 1
      const right = b?.width ? b.right : W
      const topY = b?.top ?? 0
      // the words at the top and the inputs at the bottom, for props that need the room between (梅花, 小六壬)
      const head = panel.parentElement?.querySelector('.o3-head')?.getBoundingClientRect()
      const act = panel.parentElement?.querySelector('.o3-act')?.getBoundingClientRect()
      const words = {
        ...(head?.height ? { top: Math.max(0, Math.min(0.6, (head.bottom - topY) / H)) } : {}),
        ...(act?.height ? { act: Math.max(0, Math.min(0.6, (topY + H - act.top) / H)) } : {}),
      }
      sceneRef.current?.setLayout(
        r.width > W * 0.8
          ? { panel: 'bottom', size: Math.min(1, r.height / H), ...words }
          : { panel: 'side', size: Math.max(0, Math.min(1, (right - r.left) / W)), ...words },
      )
    }
    measure()
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null
    ro?.observe(panel)
    if (backdrop) ro?.observe(backdrop)
    const headEl = panel.parentElement?.querySelector('.o3-head')
    const actEl = panel.parentElement?.querySelector('.o3-act')
    if (headEl) ro?.observe(headEl)
    if (actEl) ro?.observe(actEl)
    window.addEventListener('resize', measure)
    return () => {
      ro?.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [state, system])
  useEffect(() => sceneRef.current?.showResult(done), [done, state])
  // the props on the felt follow the 占法: the coins for 周易, rods and bars for 梅花
  useEffect(() => {
    const scene = sceneRef.current
    const mod = sceneMod.current
    if (!scene || !mod) return
    const want = system === 'meihua' ? 'rods' : system === 'xiaoliuren' ? 'palm' : system === 'liuren' ? 'shipan' : 'coins'
    if (scene.props().kind === want) return
    scene.setProps(
      want === 'rods'
        ? mod.rodProps()
        : want === 'palm'
          ? mod.palmProps(PALACES.map((p) => zhOut(term(p))))
          : want === 'shipan'
            ? mod.shiPanProps(BRANCHES.map((b) => zhOut(term(b))))
            : mod.coinProps(),
    )
    // a 梅花 record opened from 周易: its rods laid at once
    const props = scene.props()
    if (want === 'rods' && report && done && props.kind === 'rods') {
      const c = report.cast
      ;(props as RodProps).settle({ sums: [c.upperStep.sum, c.lowerStep.sum, c.movingStep.sum], ben: c.ben.bits, hu: c.hu.bits, bian: c.bian.bits, moving: c.moving })
    }
    if (want === 'palm' && xlReport && done && props.kind === 'palm') (props as PalmProps).settle(xlReport.cast.counts)
    if (want === 'shipan' && lrChart && done && props.kind === 'shipan') (props as ShiPanProps).settle(lrShift(lrChart.chart))
  }, [system, state, report, xlReport, lrChart, done, term, zhOut])

  // the 解读 drawer over the whole page (full width, or any width on a narrower window): nothing to draw
  const covered = drawerOpen && (drawerWidth === 'full' || !wide)
  useEffect(() => {
    const scene = sceneRef.current
    if (!scene) return
    if (covered) scene.pause()
    else scene.resume()
  }, [covered, state])

  const closeMethods = () => {
    setMethodsOpen(false)
    setSwitching(null)
  }
  useLayer(methodsOpen, closeMethods, methodsRef, methodsButton)
  const closeSystems = () => {
    setSystemsOpen(false)
    setSwitchingSystem(null)
  }
  useLayer(systemsOpen, closeSystems, systemsRef, systemsButton)
  useLayer(recordsOpen, () => setRecordsOpen(false), recordsRef, recordsButton)
  useEffect(() => {
    if (recordsOpen) recordsRef.current?.querySelector<HTMLElement>('button')?.focus()
  }, [recordsOpen])

  /** A line cast: added to the record and said aloud; the sixth brings the result */
  const addLine = (line: Line, coinsSaid: string, after: number) => {
    const next = [...lines, line]
    setLines(next)
    const name = t(VALUE_NAME[line.value])
    const pos = t(POSITIONS[next.length - 1])
    setSaid(moving(line.value) ? t('{pos}：{coins}，{name}，会变', { pos, coins: coinsSaid, name }) : t('{pos}：{coins}，{name}', { pos, coins: coinsSaid, name }))
    if (next.length < 6) return setBusy(false)
    timer.current = window.setTimeout(() => {
      setDone(true)
      setBusy(false)
    }, after)
  }
  const facesSaid = (backs: Backs) => backs.map((b) => (b ? t('背') : t('字'))).join(' ')
  const begin = () => {
    if (busy || lines.length >= 6 || state === 'loading') return false
    setBusy(true)
    setAsked(true)
    setSaid('')
    return true
  }

  // 页面掷: decided first, then played out
  const toss = async () => {
    if (!begin()) return
    const r = tossCoins(dice.random)
    const scene = sceneRef.current
    if (scene) await scene.toss(r.coins, dice.flight())
    addLine({ value: r.value, backs: r.coins }, facesSaid(r.coins), reduce || !scene ? 300 : 1300)
  }
  // 手里掷: the reader's coins showed `n` 背; the table's are turned over to match
  const byHand = async (n: number) => {
    if (!begin()) return
    const backs = backsOf(n, lines.length)
    const scene = sceneRef.current
    if (scene) await scene.flip(backs, dice.flight())
    addLine({ value: (6 + n) as LineValue, backs }, facesSaid(backs), reduce || !scene ? 300 : 900)
  }
  // 揲蓍: in the record only, till the stalks have their own scene (RFC-oracle-3d S7)
  const yarrow = () => {
    if (!begin()) return
    const r = tossYarrow(dice.random)
    const stalks = t('三变去 {a}、{b}、{c} 根', { a: r.removed[0], b: r.removed[1], c: r.removed[2] })
    addLine({ value: r.value, stalks }, stalks, 300)
  }
  // six numbers typed in: the whole record at once, the coins laid as the 上爻 would have fallen
  const digits = entered.replace(/\D/g, '')
  const enteredOk = /^[6-9]{6}$/.test(digits)
  const enter = () => {
    if (!enteredOk || busy || state === 'loading') return
    const values = [...digits].map(Number) as LineValue[]
    setAsked(true)
    setBusy(true)
    setLines(values.map((value) => ({ value })))
    setSaid(t('六爻已成'))
    sceneRef.current?.settle(lineBacks(values[5], 5), dice.flight())
    timer.current = window.setTimeout(() => {
      setDone(true)
      setBusy(false)
    }, reduce || !sceneRef.current ? 300 : 700)
  }

  const clear = () => {
    clearTimeout(timer.current)
    setLines([])
    setEntered('')
    setSaid('')
    setDone(false)
    setBusy(false)
    setSavedId(null)
    setOpened(null)
    setReport(null)
    setXlReport(null)
    setLrChart(null)
    setLoggedId(null)
    setOpenedLog(null)
    sceneRef.current?.reset()
  }
  const again = () => {
    clear()
    setAsked(false)
    setQuestion('')
    setMhWhen(nowLocal())
  }
  const pickSystem = (s: OracleSystem) => {
    if (s === system) return closeSystems()
    if (!ruled && lines.length > 0 && !done && !opened && !switchingSystem) return setSwitchingSystem(s)
    setSystem(s)
    saveSystem(s)
    if (s === 'liuren') setMhWay('time')
    setRecordsTab(s === 'yijing' ? 'saved' : 'log')
    clear()
    setMhWhen(nowLocal())
    closeSystems()
  }
  const pickMhWay = (w: MeihuaWay) => {
    if (w !== mhWay) {
      setMhWay(w)
      clear()
    }
    closeMethods()
  }

  // 梅花: worked out first, then the rods and bars laid on the felt
  const castMh = async () => {
    if (busy || done || state === 'loading') return
    const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(mhWhen)
    const n0 = nowLocal()
    const at = (m ?? /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(n0))!
    const clock = { year: +at[1], month: +at[2], day: +at[3], hour: +at[4], minute: +at[5] }
    if (xl) return void castXl(clock)
    if (lr) return void castLr(clock)
    const input: MeihuaInput = mhWay === 'numbers' ? { method: 'numbers', at: clock, numbers: (mhNumbers.match(/\d+/g) ?? []).map(Number) } : { method: 'time', at: clock }
    let r: OracleReport
    try {
      r = meihuaReport(castMeihua(input, loadMeihuaSchools()), qType, posture || undefined)
    } catch {
      setSaid(t('报一到三个正整数'))
      return
    }
    setBusy(true)
    setAsked(true)
    setSaid('')
    setReport(r)
    const scene = sceneRef.current
    const props = scene?.props()
    const rods = props?.kind === 'rods' ? (props as RodProps) : null
    const c = r.cast
    if (rods) await rods.lay({ sums: [c.upperStep.sum, c.lowerStep.sum, c.movingStep.sum], ben: c.ben.bits, hu: c.hu.bits, bian: c.bian.bits, moving: c.moving })
    setSaid(t('得{ben}，第 {n} 爻动，变{bian}', { ben: c.ben.fullName, n: c.moving, bian: c.bian.fullName }))
    timer.current = window.setTimeout(() => {
      setDone(true)
      setBusy(false)
    }, reduce || !rods ? 300 : 900)
  }
  // 六壬: worked out first, then the 天盤 turns till the 月將 sits on the hour
  const castLr = async (clock: { year: number; month: number; day: number; hour: number; minute: number }) => {
    let report: LiurenReport
    try {
      report = liurenReport({ method: 'time', at: clock }, DEFAULT_LIUREN_SCHOOLS, qType)
    } catch {
      return
    }
    const chart = report.chart
    const at = clockLabel(clock)
    setBusy(true)
    setAsked(true)
    setSaid('')
    setLrChart({ chart, at, report })
    const props = sceneRef.current?.props()
    const pan = props?.kind === 'shipan' ? (props as ShiPanProps) : null
    if (pan) await pan.turn(lrShift(chart))
    setSaid(t('{name}，初传{first}', { name: term(chart.lessonName), first: term(chart.transmissions[0].branch) }))
    timer.current = window.setTimeout(() => {
      setDone(true)
      setBusy(false)
    }, reduce || !pan ? 300 : 700)
  }
  // 小六壬: counted first, then the counter hops the board
  const castXl = async (clock: { year: number; month: number; day: number; hour: number; minute: number }) => {
    let r: XiaoliurenReport
    try {
      const input = mhWay === 'numbers' ? { method: 'numbers' as const, at: clock, numbers: (mhNumbers.match(/\d+/g) ?? []).map(Number) } : { method: 'time' as const, at: clock }
      r = xiaoliurenReport(castXiaoliuren(input, loadMeihuaSchools()), qType)
    } catch {
      setSaid(t('报三个正整数'))
      return
    }
    setBusy(true)
    setAsked(true)
    setSaid('')
    setXlReport(r)
    const props = sceneRef.current?.props()
    const palm = props?.kind === 'palm' ? (props as PalmProps) : null
    if (palm) await palm.count(r.cast.counts)
    setSaid(t('落{palace}', { palace: term(r.cast.palace) }))
    timer.current = window.setTimeout(() => {
      setDone(true)
      setBusy(false)
    }, reduce || !palm ? 300 : 700)
  }
  /** 记入占验: lock the cast shown with the asker's guess */
  const lockReport = async (guess: string) => {
    const locked = lr ? lrChart && lockOfLiuren(lrChart.report, question, guess) : xl ? xlReport && lockOfXiaoliuren(xlReport, question, guess) : report && lockOf(report, question, guess)
    if (!locked || loggedId || openedLog) return
    try {
      const { log: next, entry } = await addEntry(locked)
      setOracleLog(next)
      setLoggedId(entry.id)
    } catch {
      setSaid(t('没能存进浏览器，可能是存储已满或被禁用了。'))
    }
  }
  /** One opened from 占验记录: worked out again from what was locked, laid out without the rods' play */
  const openLog = (e: LogEntry) => {
    let r: OracleReport | null = null
    let x: XiaoliurenReport | null = null
    let l: LiurenReport | null = null
    try {
      if (e.locked.system === 'liuren') l = liurenReport(e.locked.input as LiurenInput, e.locked.schools as LiurenSchoolSettings, e.locked.questionType)
      else if (e.locked.system === 'xiaoliuren') x = xiaoliurenReport(castXiaoliuren(e.locked.input as XiaoliurenInput, e.locked.schools as CastTimeSchools), e.locked.questionType)
      else r = meihuaReport(castMeihua(e.locked.input, e.locked.schools as MeihuaSchoolSettings), e.locked.questionType, e.locked.posture)
    } catch {
      return
    }
    clearTimeout(timer.current)
    if (system !== e.locked.system) {
      setSystem(e.locked.system)
      saveSystem(e.locked.system)
    }
    setXlReport(x)
    setLrChart(l && { chart: l.chart, report: l, at: clockLabel((e.locked.input as LiurenInput).at) })
    setLines([])
    setOpened(null)
    setReport(r)
    setOpenedLog(e)
    setLoggedId(e.id)
    setQuestion(e.locked.question)
    setSaid('')
    setBusy(false)
    setAsked(true)
    setDone(true)
    setRecordsOpen(false)
    const props = sceneRef.current?.props()
    if (x && props?.kind === 'palm') (props as PalmProps).settle(x.cast.counts)
    if (l && props?.kind === 'shipan') (props as ShiPanProps).settle(lrShift(l.chart))
    if (!r) return
    const c = r.cast
    if (props?.kind === 'rods') (props as RodProps).settle({ sums: [c.upperStep.sum, c.lowerStep.sum, c.movingStep.sum], ben: c.ben.bits, hu: c.hu.bits, bian: c.bian.bits, moving: c.moving })
  }
  const pickMethod = (m: CastMethod) => {
    if (m === method && !opened) return closeMethods()
    if (lines.length > 0 && !opened && !switching) return setSwitching(m)
    setMethod(m)
    clear()
    closeMethods()
  }

  const open = (c: SavedCast) => {
    clearTimeout(timer.current)
    const values = c.values as LineValue[]
    setOpened(c)
    setSavedId(null)
    setLines(values.map((value, i) => ({ value, backs: c.method === 'coins' || c.method === 'coinsByHand' ? lineBacks(value, i) : undefined })))
    setSaid('')
    setBusy(false)
    setAsked(true)
    setDone(true)
    setRecordsOpen(false)
    sceneRef.current?.settle(lineBacks(values[5], 5), 1)
  }
  const save = () => {
    if (lines.length < 6 || opened || savedId) return
    const next = addCast({ at: Date.now(), question: question.trim(), method, values: lines.map((l) => l.value) })
    setLog(next)
    setSavedId(next.at(-1)?.id ?? null)
  }

  const cast = useMemo(() => (lines.length === 6 ? castFromValues(lines.map((l) => l.value)) : null), [lines])
  const shownQuestion = opened ? opened.question : question.trim()
  const shownMethod = opened ? opened.method : method
  const aiPrompt = useMemo(
    () =>
      mh
        ? report && done
          ? meihuaPrompt(question.trim(), report)
          : null
        : xl
          ? xlReport && done
            ? xiaoliurenPrompt(question.trim(), xlReport)
            : null
          : lr
            ? lrChart && done
              ? liurenPrompt(question.trim(), lrChart.report, lrChart.at)
              : null
            : cast && done
            ? yijingPrompt(shownQuestion, cast, shownMethod)
            : null,
    [mh, xl, lr, report, xlReport, lrChart, question, cast, done, shownQuestion, shownMethod],
  )
  const n = lines.length
  const current = METHODS.find((m) => m.method === method)!

  const hint =
    state === 'loading'
      ? t('点灯中')
      : lr
        ? t('默念所问，按此刻起课（时间可改）')
      : xl
        ? mhWay === 'time'
          ? t('默念所问，按此刻起课（时间可改）')
          : t('报三个正整数，空格隔开')
      : mh
        ? mhWay === 'time'
          ? t('默念所问，按此刻起卦（时间可改）')
          : t('报一到三个正整数，空格隔开')
      : method === 'entered'
        ? t('从初爻到上爻，填 6、7、8、9')
        : n === 0
          ? method === 'coinsByHand'
            ? t('手里掷一次，点有几个背，得初爻')
            : method === 'yarrow'
              ? t('默念所问，揲第一次，得初爻')
              : t('默念所问，掷第一次，得初爻')
          : n < 6
            ? t('已得 {n} 爻，再掷得{pos}', { n, pos: t(POSITIONS[n]) })
            : ''

  return (
    <div className={`o3${ruled ? ' mh' : ''}${done ? ' done' : ''}${state === 'flat' ? ' flat' : ''}${recordsOpen ? ' records' : ''}`}>
      {createPortal(
        <div ref={backdropRef} className="o3-backdrop" aria-hidden="true">
          <canvas ref={canvasRef} className="o3-canvas" />
          <div className="o3-vignette" />
        </div>,
        document.body,
      )}
      <header className="o3-head">
        <div className="o3-titlerow">
          <h2 className="o3-title">{t('问事')}</h2>
          <button
            ref={recordsButton}
            type="button"
            className="o3-chip o3-records-btn"
            aria-expanded={recordsOpen}
            aria-controls="o3-records"
            onClick={() => setRecordsOpen(!recordsOpen)}
          >
            {t('记录')}
            {(ruled ? oracleLog.entries.length : log.length) > 0 && <span className="o3-count">{ruled ? oracleLog.entries.length : log.length}</span>}
          </button>
        </div>
        <p className="o3-sub">{lr ? t('月将加时，四课三传') : xl ? t('掌上六宫，数月日时') : mh ? t('按时或报数起卦，看体用与何时何方') : t('三枚铜钱，六掷成卦')}</p>
        <div className="o3-way o3-systems-way">
          <button
            ref={systemsButton}
            type="button"
            className="o3-chip o3-system-btn"
            aria-label={`${t('占法')} ${t(SYSTEMS.find((x) => x.system === system)!.short)}`}
            aria-haspopup="dialog"
            aria-expanded={systemsOpen}
            onClick={() => (systemsOpen ? closeSystems() : setSystemsOpen(true))}
          >
            <span>{t('占法')}</span>
            {t(SYSTEMS.find((x) => x.system === system)!.short)}
          </button>
          {systemsOpen && (
            <div ref={systemsRef} className="o3-methods" role="dialog" aria-label={t('占法')}>
              {switchingSystem ? (
                <div className="o3-switch" role="alertdialog" aria-label={t('换一种占卜')}>
                  <p>{t('换占卜方式会清掉已起的 {n} 爻。', { n })}</p>
                  <div>
                    <button type="button" className="o3-btn" autoFocus onClick={() => pickSystem(switchingSystem)}>
                      {t('换成{way}', { way: t(SYSTEMS.find((x) => x.system === switchingSystem)!.short) })}
                    </button>
                    <button type="button" className="o3-btn" onClick={() => setSwitchingSystem(null)}>
                      {t('不换')}
                    </button>
                  </div>
                </div>
              ) : (
                <div role="radiogroup" aria-label={t('占法')}>
                  {SYSTEMS.map((x) => (
                    <button
                      key={x.system}
                      type="button"
                      role="radio"
                      aria-checked={system === x.system}
                      className={system === x.system ? 'on' : ''}
                      autoFocus={system === x.system}
                      onClick={() => pickSystem(x.system)}
                    >
                      <b>{t(x.short)}</b>
                      <span>{t(x.note)}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
        <div className="o3-way">
          <button
            ref={methodsButton}
            type="button"
            className="o3-chip o3-method-btn"
            aria-haspopup="dialog"
            aria-expanded={methodsOpen}
            onClick={() => (methodsOpen ? closeMethods() : setMethodsOpen(true))}
          >
            <span>{t('起卦方式')}</span>
            {t(ruled ? (lr ? LR_METHODS : xl ? XL_METHODS : MEIHUA_METHODS).find((m) => m.method === mhWay)!.short : current.short)}
          </button>
          {methodsOpen && (
            <div ref={methodsRef} className="o3-methods" role="dialog" aria-label={t('起卦方式')}>
              {switching ? (
                <div className="o3-switch" role="alertdialog" aria-label={t('换起卦方式')}>
                  <p>{t('换方式会清掉已起的 {n} 爻。', { n })}</p>
                  <div>
                    <button type="button" className="o3-btn" autoFocus onClick={() => pickMethod(switching)}>
                      {t('换成{way}', { way: t(METHODS.find((m) => m.method === switching)!.short) })}
                    </button>
                    <button type="button" className="o3-btn" onClick={() => setSwitching(null)}>
                      {t('不换')}
                    </button>
                  </div>
                </div>
              ) : ruled ? (
                <div role="radiogroup" aria-label={t('起卦方式')}>
                  {(lr ? LR_METHODS : xl ? XL_METHODS : MEIHUA_METHODS).map((m) => (
                    <button
                      key={m.method}
                      type="button"
                      role="radio"
                      aria-checked={mhWay === m.method}
                      className={mhWay === m.method ? 'on' : ''}
                      autoFocus={mhWay === m.method}
                      onClick={() => pickMhWay(m.method)}
                    >
                      <b>{t(m.short)}</b>
                      <span>{t(m.note)}</span>
                    </button>
                  ))}
                </div>
              ) : (
                <div role="radiogroup" aria-label={t('起卦方式')}>
                  {METHODS.map((m) => (
                    <button
                      key={m.method}
                      type="button"
                      role="radio"
                      aria-checked={method === m.method}
                      className={method === m.method ? 'on' : ''}
                      autoFocus={method === m.method}
                      onClick={() => pickMethod(m.method)}
                    >
                      <b>{t(m.short)}</b>
                      <span>{t(m.note)}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
        {asked ? (
          <p className="o3-asked">
            <span>{t('所问')}</span>
            {shownQuestion || t('（没写，心中默念）')}
          </p>
        ) : (
          <form
            className="o3-ask"
            autoComplete="off"
            onSubmit={(e) => {
              e.preventDefault()
              if (ruled) void castMh()
              else if (method === 'coins') void toss()
              else if (method === 'yarrow') yarrow()
            }}
          >
            <input value={question} maxLength={60} aria-label={t('想问的事')} placeholder={t('心中所问（可不写）')} onChange={(e) => setQuestion(e.target.value)} />
          </form>
        )}
        <p className="o3-caution">{t('仅供参考，不要用它推测或打听别人的行踪。')}</p>
      </header>

      {!ruled && (
        <ol className="o3-rec" aria-label={t('六爻记录，初爻在下')}>
          {POSITIONS.map((pos, i) => {
            const l = lines[i]
            return (
              <li key={pos} className={l ? `on${moving(l.value) ? ' chg' : ''}` : i === n ? 'next' : ''}>
                <span className="o3-pos">{t(pos)}</span>
                <span className={`o3-line${l ? (l.value % 2 ? ' yang' : ' yin') : ''}`} aria-hidden="true">
                  <span />
                  {l && l.value % 2 === 0 && <span />}
                </span>
                <span className="o3-val">
                  {l && (
                    <>
                      <b>{t(VALUE_NAME[l.value])}</b>
                      {moving(l.value) && <i>{l.value === 9 ? '○' : '×'}</i>}
                    </>
                  )}
                </span>
                {l?.stalks ? (
                  <span className="o3-stalks">{l.stalks}</span>
                ) : (
                  <span className="o3-coins" role={l?.backs ? 'img' : undefined} aria-label={l?.backs ? facesSaid(l.backs) : undefined}>
                    {l?.backs?.map((b, k) => (
                      <span key={k} className={b ? 'b' : ''} aria-hidden="true">
                        {english ? (b ? 'T' : 'H') : b ? t('背') : t('字')}
                      </span>
                    ))}
                  </span>
                )}
              </li>
            )
          })}
        </ol>
      )}

      {!ruled && (
        <div className="o3-legend">
          {n > 0 && n < 6 && !opened && (
            <button type="button" className="o3-chip o3-restart" onClick={clear}>
              {t('重来')}
            </button>
          )}
          <p>
            {t('字面计二，背面计三')}
            <br />
            {t('三背为老阳')} <b>○</b>　{t('三字为老阴')} <b>×</b>　{t('这两种会变')}
          </p>
        </div>
      )}

      <div className="o3-act">
        <p className="o3-say" aria-live="polite">
          {said}
        </p>
        {ruled ? (
          <form
            className="o3-mh-in"
            autoComplete="off"
            onSubmit={(e) => {
              e.preventDefault()
              void castMh()
            }}
          >
            <div className="o3-mh-types" role="radiogroup" aria-label={t('问题类型')}>
              {QUESTION_TYPES.map((q) => (
                <button key={q.type} type="button" role="radio" aria-checked={qType === q.type} className={qType === q.type ? 'on' : ''} title={t(q.note)} onClick={() => setQType(q.type)}>
                  {t(q.short)}
                </button>
              ))}
            </div>
            <div className="o3-mh-row">
              <input type="datetime-local" value={mhWhen} aria-label={t('起卦时间')} onChange={(e) => setMhWhen(e.target.value)} />
              {mhWay === 'numbers' && !lr && (
                <input className="o3-mh-nums" value={mhNumbers} inputMode="numeric" maxLength={40} aria-label={t('报数')} placeholder={xl ? t('如 3 5 7') : t('如 7 8')} onChange={(e) => setMhNumbers(e.target.value)} />
              )}
              {mh && (
                <select value={posture} aria-label={t('起卦时你在')} onChange={(e) => setPosture(e.target.value as Posture | '')}>
                  <option value="">{t('起卦时你在…（可不选）')}</option>
                  {POSTURES.map((p) => (
                    <option key={p.posture} value={p.posture}>
                      {t(p.short)}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <button type="submit" className="o3-toss" disabled={busy || state === 'loading' || done}>
              {xl || lr ? t('起课') : t('起卦')}
            </button>
          </form>
        ) : method === 'coinsByHand' ? (
          <div className="o3-backs" role="group" aria-label={t('第 {n} 爻有几个背', { n: Math.min(6, n + 1) })}>
            <span>{t('几个背')}</span>
            {[0, 1, 2, 3].map((k) => (
              <button key={k} type="button" disabled={busy || state === 'loading' || n >= 6} onClick={() => void byHand(k)}>
                {k}
              </button>
            ))}
          </div>
        ) : method === 'entered' ? (
          <form
            className="o3-enter"
            autoComplete="off"
            onSubmit={(e) => {
              e.preventDefault()
              enter()
            }}
          >
            <input value={entered} inputMode="numeric" maxLength={11} aria-label={t('六个数，初爻在前')} placeholder="7 8 9 7 6 8" disabled={n >= 6} onChange={(e) => setEntered(e.target.value)} />
            <button type="submit" className="o3-btn" disabled={!enteredOk || busy || state === 'loading' || n >= 6}>
              {t('成卦')}
            </button>
          </form>
        ) : (
          <button type="button" className="o3-toss" disabled={busy || state === 'loading' || n >= 6} onClick={() => (method === 'yarrow' ? yarrow() : void toss())}>
            {method === 'yarrow' ? t('揲') : t('掷')}
          </button>
        )}
        <p className="o3-hint">{hint}</p>
        {state === 'flat' && <p className="o3-flat-note">{t('这台设备画不了三维画面，照样可以起卦。')}</p>}
      </div>

      <section ref={panelRef} className="o3-result" aria-label={ruled ? t('卦象和断语') : t('卦象和经文')} aria-hidden={!done} inert={!done}>
        {lr ? (
          lrChart && (
            <LiurenResult
              report={lrChart.report}
              question={question.trim()}
              savedAt={openedLog?.locked.at}
              logged={!!loggedId}
              onLog={openedLog ? undefined : (g) => void lockReport(g)}
              onAi={() => setDrawerOpen(true)}
              onAgain={again}
            />
          )
        ) : xl ? (
          xlReport && (
            <XiaoliurenResult
              report={xlReport}
              question={question.trim()}
              savedAt={openedLog?.locked.at}
              logged={!!loggedId}
              onLog={openedLog ? undefined : (g) => void lockReport(g)}
              onAi={() => setDrawerOpen(true)}
              onAgain={again}
            />
          )
        ) : mh ? (
          report && (
            <MeihuaResult
              report={report}
              question={question.trim()}
              savedAt={openedLog?.locked.at}
              logged={!!loggedId}
              onLog={openedLog ? undefined : (g) => void lockReport(g)}
              onAi={() => setDrawerOpen(true)}
              onAgain={again}
            />
          )
        ) : cast && (
          <OracleResult
            cast={cast}
            question={shownQuestion}
            savedAt={opened?.at}
            saved={!!savedId}
            onSave={opened ? undefined : save}
            onAi={() => setDrawerOpen(true)}
            onAgain={again}
          />
        )}
      </section>

      <aside ref={recordsRef} id="o3-records" className={`o3-records${recordsOpen ? ' open' : ''}`} aria-label={t('记录')} inert={!recordsOpen}>
        <button type="button" className="o3-records-close" aria-label={t('关闭')} title={t('关闭')} onClick={() => setRecordsOpen(false)}>
          ✕
        </button>
        <div className="o3-tabs" role="tablist" aria-label={t('记录')}>
          <button type="button" role="tab" aria-selected={recordsTab === 'saved'} className={recordsTab === 'saved' ? 'on' : ''} onClick={() => setRecordsTab('saved')}>
            {t('保存的卦')}
          </button>
          <button type="button" role="tab" aria-selected={recordsTab === 'log'} className={recordsTab === 'log' ? 'on' : ''} onClick={() => setRecordsTab('log')}>
            {t('占验记录')}
          </button>
        </div>
        {recordsTab === 'log' ? (
          <OracleLogList
            log={oracleLog}
            openedId={openedLog?.id ?? null}
            onOpen={openLog}
            onOutcome={(id, o) => setOracleLog(setOutcome(id, o))}
            onRemove={(id) => {
              setOracleLog(removeEntry(id))
              if (openedLog?.id === id || loggedId === id) again()
            }}
            onImported={setOracleLog}
          />
        ) : (
        <SavedList
          log={log}
          openedId={opened?.id ?? null}
          onOpen={open}
          onNote={(id, note) => setLog(setNote(id, note))}
          onRemove={(id) => {
            setLog(removeCast(id))
            if (opened?.id === id) again()
            if (savedId === id) setSavedId(null)
          }}
          onImported={(next) => {
            setLog(next)
            if (opened && !next.some((c) => c.id === opened.id)) again()
            if (savedId && !next.some((c) => c.id === savedId)) setSavedId(null)
          }}
        />
        )}
      </aside>

      <RightDrawer label={t('解读')} open={drawerOpen} onOpenChange={setDrawerOpen} width={drawerWidth} onWidthChange={setDrawerWidth}>
        {mh && report && done ? (
          <MeihuaReadingCard report={report} />
        ) : xl && xlReport && done ? (
          <MeihuaReadingCard report={xlReport} rough />
        ) : lr && lrChart && done ? (
          <section className="card chart-reading">
            <h3 className="section-title">{t('大六壬')}</h3>
            <p>
              {t('{name}，三传 {chain}', { name: term(lrChart.chart.lessonName), chain: lrChart.chart.transmissions.map((s) => term(s.branch)).join(' → ') })}
            </p>
            <p className="muted">{t('毕法条目只收凭盘面能判定的；AI 只解释盘面和这些条目，不另起课。')}</p>
          </section>
        ) : !ruled && cast && done ? (
          <ReadingCard cast={cast} />
        ) : (
          <section className="card chart-reading">
            <p className="muted">{t('起好一卦后，这里会说明该读哪几句经文，也可以请 AI 解读。')}</p>
          </section>
        )}
        <AiAnalysis id={mh ? 'oracle-meihua-ai' : xl ? 'oracle-xiaoliuren-ai' : lr ? 'oracle-liuren-ai' : 'oracle-ai'} prompt={aiPrompt} />
      </RightDrawer>
    </div>
  )
}
