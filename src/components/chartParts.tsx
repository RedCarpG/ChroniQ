// What 天书's round charts share (八字, 紫微, 七政, 星盘): the plate they are drawn on, a star's point of light,
// and keeping what is drawn outside a wheel off the words beside it. Inside a chart everything is one flat
// colour and a fine line; only the plate's rim and the light outside it fall off (docs/DESIGN.md).
import { useId, useLayoutEffect, type RefObject } from 'react'
import plateUrl from '../assets/sky/plate.webp'

/** A disc of dark glass the galaxy shows dimly through, light along its edge: violet, with a little gold
 * where it is lit from the upper left. A picture (the glass and the light round it) and a hair of a rim. The light reaches well past
 * the disc, over the buttons round the scene, so the picture lets the pointer through */
export function ChartPlate({ c, r }: { c: number; r: number }) {
  const id = `plate-rim-${useId().replace(/[^\w-]/g, '')}`
  return (
    <g className="chart-plate" aria-hidden="true">
      <linearGradient id={id} x1="0.15" y1="0.1" x2="0.7" y2="0.8">
        <stop offset="0" stopColor="#ffe3ab" stopOpacity="0.95" />
        <stop offset="0.45" stopColor="#dcd4fb" stopOpacity="0.55" />
        <stop offset="1" stopColor="#cfc8f8" stopOpacity="0.34" />
      </linearGradient>
      <image href={plateUrl} x={c - 1.7 * r} y={c - 1.7 * r} width={3.4 * r} height={3.4 * r} style={{ pointerEvents: 'none' }} />
      <circle cx={c} cy={c} r={r} fill="none" stroke={`url(#${id})`} strokeWidth={r / 260} />
    </g>
  )
}

/** A body or a point of a figure: a small star, a point and four hairs, in `colour` (currentColor) */
export function Spark({ x, y, size = 1, className }: { x: number; y: number; size?: number; className?: string }) {
  const arm = 6.5 * size
  return (
    <g className={`spark${className ? ` ${className}` : ''}`}>
      <path d={`M${(x - arm).toFixed(1)} ${y.toFixed(1)}h${(2 * arm).toFixed(1)}M${x.toFixed(1)} ${(y - arm).toFixed(1)}v${(2 * arm).toFixed(1)}`} strokeWidth={0.55 * size} />
      <circle cx={x} cy={y} r={2 * size} />
    </g>
  )
}

/**
 * Hides the marks drawn outside a wheel (`selector`, in `scene`) that would run through the words set round
 * it, or past the scene's edges: looked at again whenever the scene changes its size or the chart changes (`key`).
 */
export function useClearOfWords(scene: RefObject<HTMLElement | null>, selector: string, key: unknown) {
  useLayoutEffect(() => {
    const el = scene.current
    if (!el) return
    const look = () => {
      const words: DOMRect[] = []
      const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
      for (let n = walk.nextNode(); n; n = walk.nextNode()) {
        if (!n.textContent?.trim() || n.parentElement?.closest('svg')) continue
        const range = document.createRange()
        range.selectNodeContents(n)
        words.push(...(range.getClientRects?.() ?? []))
      }
      const room = 12
      const box = el.getBoundingClientRect()
      el.querySelectorAll<SVGElement>(selector).forEach((mark) => {
        const b = mark.getBoundingClientRect()
        const hit = words.some((w) => w.width > 0 && b.left < w.right + room && b.right > w.left - room && b.top < w.bottom + room && b.bottom > w.top - room)
        const off = b.left < box.left || b.right > box.right || b.top < box.top || b.bottom > box.bottom
        mark.style.visibility = hit || off ? 'hidden' : ''
      })
    }
    look()
    document.fonts?.ready.then(look).catch(() => {})
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(look)
    ro.observe(el)
    return () => ro.disconnect()
  }, [scene, selector, key])
}
