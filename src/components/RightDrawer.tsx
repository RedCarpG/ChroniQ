import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useT } from '../settingsContext'

/** The card at the top of the drawer (白话解读): open or folded, and folded by the AI card once a reading starts */
interface DrawerLead {
  open: boolean
  setOpen: (open: boolean) => void
}
const LeadContext = createContext<DrawerLead | null>(null)
/** The drawer's lead card state; null outside a drawer (the card then has no fold) */
export const useDrawerLead = () => useContext(LeadContext)
/**
 * How wide the drawer is (docs/rfc/RFC-ai-followup.md §2): `half`, beside the page on a wide window (about
 * half of it, the page keeping 780px) and 440px over it on a narrower one; `full`, the whole window over the
 * page. Below 861px there is no choice (styles.css): the drawer is all but the whole screen anyway.
 */
export type DrawerWidth = 'half' | 'full'
/** Where the width is kept: one choice for every page, as the drawer is one drawer to the reader */
export const DRAWER_WIDTH_KEY = 'chroniq-ai-drawer-width'
/** The width kept; anything else (nothing yet, a value from elsewhere) is `half` */
export function readDrawerWidth(): DrawerWidth {
  try {
    return localStorage.getItem(DRAWER_WIDTH_KEY) === 'full' ? 'full' : 'half'
  } catch {
    return 'half'
  }
}
/** The drawer's width, kept across visits */
export function useDrawerWidth() {
  const [width, set] = useState<DrawerWidth>(readDrawerWidth)
  const setWidth = useCallback((w: DrawerWidth) => {
    set(w)
    try {
      localStorage.setItem(DRAWER_WIDTH_KEY, w)
    } catch {
      // private mode: kept for this visit only
    }
  }, [])
  return [width, setWidth] as const
}

/** The drawer itself, open or folded: what is in it can fold it (to show the page it lies over) */
interface DrawerState {
  open: boolean
  setOpen: (open: boolean) => void
  width: DrawerWidth
  setWidth: (width: DrawerWidth) => void
}
const DrawerContext = createContext<DrawerState | null>(null)
/** The drawer's own open state and width; null outside a drawer */
export const useDrawer = () => useContext(DrawerContext)
/** A window wide enough for the drawer at `half` to lie beside the page (1360px, styles.css) */
export const windowWide = () => typeof window.matchMedia === 'function' && window.matchMedia('(min-width: 1360px)').matches
/**
 * Whether the drawer at this width lies over the page rather than beside it: a window narrower than
 * 1360px, or the drawer at `full`. A function of the width rather than of the drawer, for the chart page,
 * which holds the width (useChartFollow) but is outside the drawer.
 */
export const drawerCovers = (width: DrawerWidth) => typeof window.matchMedia === 'function' && (!windowWide() || width === 'full')
/** Whether the drawer around lies over the page (outside a drawer: as `half` would) */
export function useDrawerCovers() {
  const drawer = useContext(DrawerContext)
  return drawerCovers(drawer?.width ?? 'half')
}

/** Folds the lead card (白话解读): once an AI reading starts, the reader is past it */
export function useFoldLead() {
  const lead = useContext(LeadContext)
  return useCallback(() => lead?.setOpen(false), [lead])
}

/**
 * A panel at the right edge: a small tab opens it, the tab, its ✕ or Escape folds it again. On a
 * wide screen the page moves left to make room for it (`right-open` on <html>, see styles.css); on a
 * narrow one it lies over the page. What it holds stays mounted while folded, so a running answer
 * carries on. It is put at the end of the page's body, outside .app, as the 命盘 drawer is: it takes
 * the 显示大小 zoom itself, which inside .app it would take twice. A button by its ✕ makes it full or half
 * width (`full` on <html> too, so the page does not move left for it); Escape folds it either way.
 */
export function RightDrawer({
  label,
  children,
  open: given,
  onOpenChange,
  width: givenWidth,
  onWidthChange,
}: {
  label: string
  children: ReactNode
  /** Opened and folded by the page too (left out: by itself alone) */
  open?: boolean
  onOpenChange?: (open: boolean) => void
  /** Its width held by the page too (left out: by itself, kept all the same) */
  width?: DrawerWidth
  onWidthChange?: (width: DrawerWidth) => void
}) {
  const t = useT()
  const [own, setOwn] = useState(false)
  const open = given ?? own
  const setOpen = useCallback((v: boolean) => (onOpenChange ? onOpenChange(v) : setOwn(v)), [onOpenChange])
  const [ownWidth, setOwnWidth] = useDrawerWidth()
  const width = givenWidth ?? ownWidth
  const setWidth = onWidthChange ?? setOwnWidth
  const drawer = useMemo(() => ({ open, setOpen, width, setWidth }), [open, setOpen, width, setWidth])
  const [leadOpen, setLeadOpen] = useState(true)
  const lead = useMemo(() => ({ open: leadOpen, setOpen: setLeadOpen }), [leadOpen])
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('keydown', onKey)
    const root = document.documentElement
    root.classList.add('right-open')
    return () => {
      document.removeEventListener('keydown', onKey)
      root.classList.remove('right-open')
    }
  }, [open, setOpen])
  useEffect(() => {
    if (!open || width !== 'full') return
    const root = document.documentElement
    root.classList.add('right-full')
    return () => root.classList.remove('right-full')
  }, [open, width])
  const full = width === 'full'
  // 半屏 where it lies beside the page, 还原 where it lies over it at either width
  const widthLabel = full ? (windowWide() ? t('半屏') : t('还原')) : t('全屏')
  return createPortal(
    <div className={`right-drawer${open ? ' open' : ''}${full ? ' full' : ''}`}>
      <button type="button" className="right-drawer-handle" aria-expanded={open} data-sound={open ? 'unpick' : 'pick'} onClick={() => setOpen(!open)}>
        <span className="drawer-handle-text">{label}</span>
      </button>
      <div className="right-drawer-panel" inert={!open}>
        <button
          type="button"
          className="ghost right-drawer-width"
          aria-label={widthLabel}
          title={widthLabel}
          onClick={() => setWidth(full ? 'half' : 'full')}
        >
          {full ? '⤡' : '⤢'}
        </button>
        <button type="button" className="ghost right-drawer-close" aria-label={t('关闭')} title={t('关闭')} onClick={() => setOpen(false)}>
          ✕
        </button>
        <DrawerContext.Provider value={drawer}>
          <LeadContext.Provider value={lead}>{children}</LeadContext.Provider>
        </DrawerContext.Provider>
      </div>
    </div>,
    document.body,
  )
}
