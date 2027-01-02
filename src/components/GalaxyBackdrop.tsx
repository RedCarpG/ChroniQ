// 天书's night: the Milky Way behind the 命理 and 历法 pages, the same sky and colouring as the 天象 pages
// (galaxyPaint), each page facing a part of it of its own. The chart leads and the sky stays behind it:
// the galaxy is dimmed (tianshu.css .gx-sky), and a veil centred on the page's dial leaves its light only
// close round the dial and darkens with the distance from it. Painted once for a page and window size;
// scrolling only slides the veil along with the dial.
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { galacticCamera, paintGalaxy } from './galaxyPaint'
import { useParallax } from './useParallax'

/** Where each page looks: galactic longitude and latitude, turn and width in degrees, and how bright */
const VIEWS: Record<string, [l: number, b: number, roll: number, fov: number, strength: number]> = {
  bazi: [4, -3, 52, 105, 1],
  ziwei: [112, 30, 18, 120, 1],
  qizheng: [330, -8, -40, 110, 0.35],
  star: [75, 4, 35, 100, 1],
  calendar: [75, 4, 35, 100, 1],
  today: [20, -10, 20, 120, 0.6],
  timeline: [20, -10, 20, 120, 0.6],
}
/** What the veil is centred on: the scene's dial (none in 详细, on 今日 or the 日历: an even veil) */
const DIAL = 'main :is(.bazi-hero-dial, .st-wheel)'

export function GalaxyBackdrop({ page }: { page: string }) {
  useParallax(true)
  const sky = useRef<HTMLCanvasElement>(null)
  const veil = useRef<HTMLDivElement>(null)
  const meteor = useMeteors()

  useEffect(() => {
    const draw = () => {
      const canvas = sky.current
      if (!canvas) return
      const [l, b, roll, fov, strength] = VIEWS[page] ?? VIEWS.bazi
      // Its own box: the window and a little over, so its edge never shows as it moves (useParallax)
      const again = () => sky.current === canvas && paintGalaxy(canvas, canvas.clientWidth, canvas.clientHeight, galacticCamera(l, b, roll, fov), { strength, again })
      again()
    }
    draw()
    let size = [window.innerWidth, window.innerHeight]
    let timer = 0
    const onResize = () => {
      const [w, h] = size
      // A phone's address bar coming and going: not worth a new sky
      if (window.innerWidth === w && Math.abs(window.innerHeight - h) < 120) return
      size = [window.innerWidth, window.innerHeight]
      clearTimeout(timer)
      timer = window.setTimeout(draw, 120)
    }
    window.addEventListener('resize', onResize)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('resize', onResize)
    }
  }, [page])

  useEffect(() => {
    const el = veil.current
    const main = document.querySelector('main')
    if (!el || !main) return
    let frame = 0
    // The dial's middle on the page (not the screen) and its radius
    let dial: { y: number } | null = null
    const slide = () => {
      frame = 0
      // Two screens away it is out of sight and the veil even: no further
      const y = dial ? Math.max(-2 * window.innerHeight, dial.y - window.scrollY) : 0
      el.style.transform = `translateY(${y.toFixed(1)}px)`
    }
    const measure = () => {
      const box = document.querySelector(DIAL)?.getBoundingClientRect()
      dial = box && box.width ? { y: box.top + box.height / 2 + window.scrollY } : null
      el.classList.toggle('even', !dial)
      if (box && dial) {
        el.style.setProperty('--gx-x', `${(box.left + box.width / 2).toFixed(1)}px`)
        el.style.setProperty('--gx-r', `${((box.width * 300) / 648).toFixed(1)}px`)
      }
      slide()
    }
    const onScroll = () => (frame ||= requestAnimationFrame(slide))
    measure()
    const resized = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
    resized?.observe(main)
    // 简洁 and 详细 swap the dial in and out without always changing the page's size
    const swapped = new MutationObserver((list) => list.some((m) => m.type === 'childList') && measure())
    swapped.observe(main, { childList: true, subtree: true })
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', measure)
    return () => {
      cancelAnimationFrame(frame)
      resized?.disconnect()
      swapped.disconnect()
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', measure)
    }
  }, [page])

  return createPortal(
    <div className={`gx gx-${page}`} aria-hidden="true">
      <canvas key={page} ref={sky} className="gx-sky" />
      <div ref={veil} className="gx-veil" />
      {/* now and then, a shooting star */}
      {meteor && <i key={meteor.id} className="gx-meteor" style={{ left: `${meteor.x}%`, top: `${meteor.y}%` }} />}
    </div>,
    document.body,
  )
}

/** A shooting star every 30 to 60 seconds, somewhere in the upper sky: none while the tab is hidden or
 * with 减少动态效果. Each is an element with a CSS animation, there only while it flies */
function useMeteors() {
  const [meteor, setMeteor] = useState<{ id: number; x: number; y: number } | null>(null)
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let timer = 0
    let id = 0
    const next = (first = false) => {
      timer = window.setTimeout(() => {
        if (!document.hidden) setMeteor({ id: ++id, x: 8 + Math.random() * 60, y: 3 + Math.random() * 30 })
        window.setTimeout(() => setMeteor(null), 1400)
        next()
      }, first ? 6000 + Math.random() * 6000 : 30000 + Math.random() * 30000)
    }
    next(true)
    return () => clearTimeout(timer)
  }, [])
  return meteor
}
