import { useEffect, useRef, useState, type ReactNode } from 'react'

/**
 * A row of buttons kept on one line: what does not fit scrolls sideways, without a scrollbar, and the
 * edge with more beyond it fades out to say so.
 */
export function ScrollRow({ className = '', children }: { className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const [more, setMore] = useState({ left: false, right: false })
  const measure = () => {
    const el = ref.current
    if (!el) return
    const left = el.scrollLeft > 1
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 1
    setMore((m) => (m.left === left && m.right === right ? m : { left, right }))
  }
  // after every render (the buttons change with the conversation), and when the row is resized
  useEffect(measure)
  useEffect(() => {
    const el = ref.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return (
    <div ref={ref} className={`scroll-row${more.left ? ' more-left' : ''}${more.right ? ' more-right' : ''} ${className}`} onScroll={measure}>
      {children}
    </div>
  )
}
