// A chart page following the AI 解读 beside it (docs/rfc/RFC-ai-date-sync.md §3, §4): what the 八字 and
// 紫微 pages share. The page says how it shows a time (its own picks) and how it keeps and gets back its
// picks; this keeps the time shown, the picks from before the first time it followed, 详细 opened for a
// while from 简洁, the drawer folded where it lies over the page with a bar at the foot to get back, and
// whether the reader has picked a 运 by hand (after which a reading just asked moves nothing). All of it in
// memory only: nothing is written to storage, the 简洁 / 详细 switch included.
import { useEffect, useRef, useState } from 'react'
import type { GoToLevel, ChartGoTo } from '../lib/chartTime'
import { useT } from '../settingsContext'
import { useGoToText } from './AiSteps'
import type { TempFull } from './ChartViewSwitch'
import { drawerCovers, useDrawerWidth } from './RightDrawer'

const LEVELS: GoToLevel[] = ['decade', 'year', 'month', 'day']

export function useChartFollow<P>({
  chart,
  section,
  block = 'nearest',
  full,
  tempFull,
  picks,
  show,
  restore,
}: {
  /** The chart shown: another one ends the following, and what was picked by hand */
  chart: unknown
  /** The id of the page's 岁运 (运限) section, scrolled to */
  section: string
  /** Where it is scrolled to beside the drawer, in 详细: as near as will show it (八字), or to its top
   *  (紫微, whose five rows run below the screen) */
  block?: ScrollLogicalPosition
  /** 详细 as the switch shows it (the reader's or for a while) */
  full: boolean
  tempFull: TempFull
  /** The page's picks now, kept to go back to */
  picks: () => P
  /** Sets the page's picks for a time */
  show: (g: ChartGoTo) => void
  restore: (p: P) => void
}) {
  const t = useT()
  const goToText = useGoToText()
  // The time shown, and the picks from before the first time (kept however often it shows another)
  const [follow, setFollow] = useState<{ goTo: ChartGoTo; before: P; tempFull: boolean } | null>(null)
  // Where the drawer lies over the page: a bar at the foot of the screen, back to the reading
  const [bar, setBar] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  // The drawer's width, held here as its open state is: a time shown from a full drawer narrows it first
  const [drawerWidth, setDrawerWidth] = useDrawerWidth()
  // Back to 简洁 from 详细 for a while: the scene is shown at once, not cast again
  const [quietScene, setQuietScene] = useState(false)
  const scrollTo = useRef<ScrollLogicalPosition | null>(null)
  // A 运 picked by hand since this chart was opened: a reading just asked no longer moves the page (§3.1)
  const touched = useRef(false)

  /** A 运 picked by hand: the reader has taken over */
  const takeOver = () => {
    touched.current = true
    setFollow(null)
    setBar(false)
  }
  /**
   * Shows a time the 解读 names. `auto`, the time of a reading just asked: only beside the drawer (a wide
   * screen, the drawer not full), in 详细 chosen by the reader, and while no 运 has been picked by hand
   * (§3.1; RFC-ai-followup §1.4). Asked for from a full drawer, the drawer goes back to half first, so on a
   * wide screen the page is beside it again (RFC-ai-followup §2.3)
   */
  const goTo = (g: ChartGoTo, how?: 'auto') => {
    if (how === 'auto' && (drawerCovers(drawerWidth) || !full || tempFull.on || touched.current)) return
    if (drawerWidth === 'full') setDrawerWidth('half')
    const covers = drawerCovers('half')
    setFollow((f) => ({ goTo: g, before: f?.before ?? picks(), tempFull: f?.tempFull ?? tempFull.on }))
    show(g)
    // 简洁 has no 岁运: 详细 for now, not kept (§4.3)
    if (!full) tempFull.set(true)
    if (covers) {
      setDrawerOpen(false)
      setBar(true)
    }
    scrollTo.current = covers || !full ? 'start' : block
  }
  /** Back to the picks from before the 解读 was followed, and to 简洁 if it was */
  const goBack = () => {
    setFollow(null)
    setBar(false)
    if (!follow) return
    restore(follow.before)
    tempFull.set(follow.tempFull)
    // back to the scene of 简洁, which is the first screen
    if (tempFull.on && !follow.tempFull) {
      setQuietScene(true)
      window.scrollTo?.({ top: 0 })
    }
  }
  const backToReading = () => {
    setBar(false)
    setDrawerOpen(true)
  }
  /** The 简洁 / 详细 switch pressed: the reader's own choice, so going back no longer returns to 简洁 */
  const switched = () => {
    if (follow) setFollow({ ...follow, tempFull: false })
    setQuietScene(false)
  }
  // Brought into view once shown (the 岁运 may only now be there, in 详细 for a while)
  useEffect(() => {
    const how = scrollTo.current
    if (!how || !follow) return
    scrollTo.current = null
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    document.getElementById(section)?.scrollIntoView?.({ block: how, behavior: reduce ? 'auto' : 'smooth' })
  }, [follow, section])
  // The bar goes once the reader scrolls the 岁运 out of view (it stays as the tag by the 岁运)
  useEffect(() => {
    if (!bar || typeof IntersectionObserver !== 'function') return
    const el = document.getElementById(section)
    if (!el) return
    let seen = false
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) seen = true
      else if (seen) setBar(false)
    })
    io.observe(el)
    return () => io.disconnect()
  }, [bar, section])
  // Another chart: nothing followed, nothing picked by hand
  useEffect(() => {
    setFollow(null)
    setBar(false)
    setQuietScene(false)
    touched.current = false
  }, [chart])

  const shown = follow?.goTo ?? null
  return {
    /** The time the page shows from the 解读, if it follows one (AiAsk.shown) */
    shown,
    goTo,
    goBack,
    takeOver,
    switched,
    quietScene,
    /** Whether a level's pick was brought by the 解读: the level gone to and those above it */
    followed: (level: GoToLevel) => !!shown && LEVELS.indexOf(level) <= LEVELS.indexOf(shown.level),
    /** The drawer, opened and folded and its width set by the page too */
    drawer: { open: drawerOpen, onOpenChange: setDrawerOpen, width: drawerWidth, onWidthChange: setDrawerWidth },
    /** 「跟着解读：… · 回到原来的」 by the 岁运 */
    tag: shown && (
      <span className="follow-tag" role="status">
        <span>{t('跟着解读：{what}', { what: goToText(shown) })}</span>
        <button type="button" className="ghost" onClick={goBack}>
          {t('回到原来的')}
        </button>
      </span>
    ),
    /** The bar at the foot of a narrow screen, the drawer folded */
    bar: bar && shown && (
      <div className="follow-bar" role="status">
        <span className="follow-bar-what">{goToText(shown)}</span>
        <button type="button" className="ghost" onClick={backToReading}>
          ‹ {t('回到解读')}
        </button>
        <button type="button" className="ghost" onClick={goBack}>
          {t('回到原来的')}
        </button>
      </div>
    ),
  }
}
