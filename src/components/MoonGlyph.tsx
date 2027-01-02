import { useId } from 'react'
import { litPath, type MoonDay } from '../lib/moon'
import { bloomStops } from './bloom'

const R = 5
/** How far the bloom reaches, in the disc's radius */
const RING = 1.45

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
      {/* glow (今日's scene): the Moon's bloom round the whole disc (bloom.ts, as on 观月), fainter at a new
          moon, and the lit part's own light, a blurred copy of it under it, past the disc */}
      {glow && (
        <>
          <radialGradient id={`${id}-bloom`}>
            {bloomStops(R, R * RING).map((s) => (
              <stop key={s.offset} offset={s.offset} stopColor="rgb(255 244 222)" stopOpacity={s.opacity * (d ? 0.5 : 0.22)} />
            ))}
          </radialGradient>
          <circle className="moon-bloom" r={R * RING} fill={`url(#${id}-bloom)`} />
        </>
      )}
      {glow && d && (
        <>
          <filter id={id} x="-60%" y="-60%" width="220%" height="220%">
            <feGaussianBlur stdDeviation="0.9" />
          </filter>
          <path className="moon-glow" d={d} filter={`url(#${id})`} />
        </>
      )}
      {d && <path className="moon-lit" d={d} />}
    </svg>
  )
}
