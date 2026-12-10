import { useId } from 'react'
import { litPath, type MoonDay } from '../lib/moon'

const R = 5

/**
 * The Moon as it looks on a day: the dark disc, and its lit part over it. On the day of a
 * 朔, 上弦, 望 or 下弦 it is marked (class quarter) and the full moon glows (styles.css .moon).
 * A picture only, for the eye: title is its hover tip, and the day panel says it in words.
 */
export function MoonGlyph({ moon, className, title, glow }: { moon: MoonDay; className?: string; title?: string; glow?: boolean }) {
  const d = litPath(moon.angle, R)
  const id = useId()
  return (
    <svg
      className={['moon', moon.time && 'quarter', moon.time && moon.angle === 180 && 'full', className]
        .filter(Boolean)
        .join(' ')}
      viewBox="-6 -6 12 12"
      aria-hidden="true"
    >
      {title && <title>{title}</title>}
      <circle className="moon-shade" r={R} />
      {/* glow: moonlight hugging the lit part (今日's scene), a blurred copy of it under it, past the disc */}
      {glow && d && (
        <>
          <filter id={id} x="-60%" y="-60%" width="220%" height="220%">
            <feGaussianBlur stdDeviation="1.3" />
          </filter>
          <path className="moon-glow" d={d} filter={`url(#${id})`} />
        </>
      )}
      {d && <path className="moon-lit" d={d} />}
    </svg>
  )
}
