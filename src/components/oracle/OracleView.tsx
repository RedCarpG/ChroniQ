// 问事 as a scene (docs/rfc/RFC-oracle-3d.md, step S1; only in the preview build until S5): a table at
// night with three coins on the felt. Write the question, press 掷 six times; each toss is decided
// first (tossCoins, crypto random) and then played out by the scene (scene/tableScene, three.js,
// loaded on its own). The lines gather on the left, 初爻 at the bottom; after the sixth the table
// steps aside and the result panel (OracleResult) shows the 本卦, the 之卦, the rule and the words.
//
// Everything said is in the HTML layer: the canvas is only a picture (aria-hidden). With reduced
// motion the coins are simply down; without WebGL the page is the same on a dark ground.
// ?seed=N fixes the coins and their flight (for screenshots).
import '@fontsource/zcool-xiaowei/400.css'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { castFromValues, tossCoins, type LineValue, type Random } from '../../lib/oracle/yijing'
import { seeded } from '../../lib/oracle/tossPlan'
import { useT } from '../../settingsContext'
import { OracleResult } from './OracleResult'
import type { Backs, TableScene } from './scene/tableScene'
import './oracle3d.css'

interface Line {
  value: LineValue
  backs: Backs
}

const POSITIONS = ['初爻', '二爻', '三爻', '四爻', '五爻', '上爻']
const VALUE_NAME: Record<LineValue, string> = { 6: '老阴', 7: '少阳', 8: '少阴', 9: '老阳' }
const moving = (v: LineValue) => v === 6 || v === 9

const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/** ?seed=N: the same coins and the same flights every time (screenshots); otherwise crypto random */
function seedFromUrl(): number | null {
  if (typeof location === 'undefined') return null
  const s = new URLSearchParams(location.search).get('seed')
  return s && /^\d+$/.test(s) ? Number(s) : null
}

type SceneState = 'loading' | 'ready' | 'flat'

export function OracleView() {
  const t = useT()
  const [question, setQuestion] = useState('')
  const [asked, setAsked] = useState(false)
  const [lines, setLines] = useState<Line[]>([])
  const [busy, setBusy] = useState(false)
  const [said, setSaid] = useState('')
  const [done, setDone] = useState(false)
  const [state, setState] = useState<SceneState>('loading')
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const sceneRef = useRef<TableScene | null>(null)
  const panelRef = useRef<HTMLElement>(null)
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
      .then(({ createTableScene }) => {
        if (gone || !canvasRef.current) return
        try {
          const scene = createTableScene(canvasRef.current, { reducedMotion: reduce, onLost: () => setState('flat') })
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

  // tell the scene where the result panel lies, so the table steps aside into the room left
  useLayoutEffect(() => {
    const panel = panelRef.current
    if (!panel) return
    const measure = () => {
      const r = panel.getBoundingClientRect()
      const W = window.innerWidth || 1
      const H = window.innerHeight || 1
      sceneRef.current?.setLayout(r.width > W * 0.8 ? { panel: 'bottom', size: Math.min(1, r.height / H) } : { panel: 'side', size: Math.min(1, (W - r.left) / W) })
    }
    measure()
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null
    ro?.observe(panel)
    window.addEventListener('resize', measure)
    return () => {
      ro?.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [state])
  useEffect(() => sceneRef.current?.showResult(done), [done, state])

  const toss = async () => {
    if (busy || lines.length >= 6 || state === 'loading') return
    setBusy(true)
    setAsked(true)
    setSaid('')
    const r = tossCoins(dice.random) // decided first…
    const scene = sceneRef.current
    if (scene) await scene.toss(r.coins, dice.flight()) // …then played out
    const next = [...lines, { value: r.value, backs: r.coins }]
    setLines(next)
    const coins = r.coins.map((b) => (b ? t('背') : t('字'))).join(' ')
    const name = t(VALUE_NAME[r.value])
    setSaid(
      moving(r.value)
        ? t('{pos}：{coins}，{name}，会变', { pos: t(POSITIONS[next.length - 1]), coins, name })
        : t('{pos}：{coins}，{name}', { pos: t(POSITIONS[next.length - 1]), coins, name }),
    )
    if (next.length < 6) return setBusy(false)
    timer.current = window.setTimeout(() => {
      setDone(true)
      setBusy(false)
    }, reduce || !scene ? 300 : 1300)
  }

  const again = () => {
    clearTimeout(timer.current)
    setLines([])
    setSaid('')
    setDone(false)
    setBusy(false)
    setAsked(false)
    setQuestion('')
    sceneRef.current?.reset()
  }

  const cast = useMemo(() => (lines.length === 6 ? castFromValues(lines.map((l) => l.value)) : null), [lines])
  const n = lines.length

  return (
    <div className={`o3${done ? ' done' : ''}${state === 'flat' ? ' flat' : ''}`}>
      {createPortal(
        <div className="o3-backdrop" aria-hidden="true">
          <canvas ref={canvasRef} className="o3-canvas" />
          <div className="o3-vignette" />
        </div>,
        document.body,
      )}
      <header className="o3-head">
        <h2 className="o3-title">{t('问事')}</h2>
        <p className="o3-sub">{t('三枚铜钱，六掷成卦')}</p>
        {asked ? (
          <p className="o3-asked">
            <span>{t('所问')}</span>
            {question.trim() || t('（没写，心中默念）')}
          </p>
        ) : (
          <form
            className="o3-ask"
            autoComplete="off"
            onSubmit={(e) => {
              e.preventDefault()
              void toss()
            }}
          >
            <input value={question} maxLength={60} aria-label={t('想问的事')} placeholder={t('心中所问，写下一句（可不写）')} onChange={(e) => setQuestion(e.target.value)} />
          </form>
        )}
        <p className="o3-caution">{t('仅供参考，不要用它推测或打听别人的行踪。')}</p>
      </header>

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
              <span className="o3-coins">
                {l?.backs.map((b, k) => (
                  <span key={k} className={b ? 'b' : ''}>
                    {b ? t('背') : t('字')}
                  </span>
                ))}
              </span>
            </li>
          )
        })}
      </ol>

      <p className="o3-legend">
        {t('字面计二，背面计三')}
        <br />
        {t('三背为老阳')} <b>○</b>　{t('三字为老阴')} <b>×</b>　{t('这两种会变')}
      </p>

      <div className="o3-act">
        <p className="o3-say" aria-live="polite">
          {said}
        </p>
        <button type="button" className="o3-toss" disabled={busy || state === 'loading' || n >= 6} onClick={() => void toss()}>
          {t('掷')}
        </button>
        <p className="o3-hint">
          {state === 'loading'
            ? t('点灯中')
            : n === 0
              ? t('默念所问，掷第一次，得初爻')
              : n < 6
                ? t('已得 {n} 爻，再掷得{pos}', { n, pos: t(POSITIONS[n]) })
                : ''}
        </p>
        {state === 'flat' && <p className="o3-flat-note">{t('这台设备画不了三维画面，照样可以起卦。')}</p>}
      </div>

      <section ref={panelRef} className="o3-result" aria-label={t('卦象和经文')} aria-hidden={!done} inert={!done}>
        {cast && <OracleResult cast={cast} question={question.trim()} onAgain={again} />}
      </section>
    </div>
  )
}
