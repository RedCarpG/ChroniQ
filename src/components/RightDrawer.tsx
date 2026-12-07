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
/** The drawer itself, open or folded: what is in it can fold it (to show the page it lies over) */
interface DrawerState {
  open: boolean
  setOpen: (open: boolean) => void
}
const DrawerContext = createContext<DrawerState | null>(null)
/** The drawer's own open state; null outside a drawer */
export const useDrawer = () => useContext(DrawerContext)
/** Whether the drawer lies over the page (narrower than 1360px, styles.css) rather than beside it */
export const drawerCovers = () => typeof window.matchMedia === 'function' && !window.matchMedia('(min-width: 1360px)').matches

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
 * the 显示大小 zoom itself, which inside .app it would take twice.
 */
export function RightDrawer({
  label,
  children,
  open: given,
  onOpenChange,
}: {
  label: string
  children: ReactNode
  /** Opened and folded by the page too (left out: by itself alone) */
  open?: boolean
  onOpenChange?: (open: boolean) => void
}) {
  const t = useT()
  const [own, setOwn] = useState(false)
  const open = given ?? own
  const setOpen = useCallback((v: boolean) => (onOpenChange ? onOpenChange(v) : setOwn(v)), [onOpenChange])
  const drawer = useMemo(() => ({ open, setOpen }), [open, setOpen])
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
  return createPortal(
    <div className={`right-drawer${open ? ' open' : ''}`}>
      <button type="button" className="right-drawer-handle" aria-expanded={open} data-sound={open ? 'unpick' : 'pick'} onClick={() => setOpen(!open)}>
        <span className="drawer-handle-text">{label}</span>
      </button>
      <div className="right-drawer-panel" inert={!open}>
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
