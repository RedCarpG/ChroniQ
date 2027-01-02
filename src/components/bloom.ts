// The glow round a bright body as a camera sees it against the night (电影感, from 观月's Moon): a light
// close along the edge of the disc that falls off quickly outwards. One curve for every picture of the
// Moon and the Sun, so they glow alike (MoonSky, SkyDome, SkyView, MoonGlyph)

/** From the edge (0) out to the end of the glow (1): how much of its light is left */
export const BLOOM: readonly (readonly [number, number])[] = [
  [0, 1],
  [0.1, 0.55],
  [0.22, 0.25],
  [0.33, 0.08],
  [0.6, 0.015],
  [1, 0],
]

/** The stops of a canvas gradient that runs from the edge to the end of the glow */
export function addBloomStops(g: CanvasGradient, rgb: string, alpha: number) {
  for (const [t, f] of BLOOM) g.addColorStop(t, `rgba(${rgb},${alpha * f})`)
}

/** The same as SVG stops, for a radial gradient over a circle of radius `reach` round a disc of radius
 * `edge`: nothing inside the disc, the glow beyond it */
export function bloomStops(edge: number, reach: number): { offset: number; opacity: number }[] {
  const from = edge / reach
  return [{ offset: 0, opacity: 0 }, { offset: Math.max(0, from - 0.001), opacity: 0 }, ...BLOOM.map(([t, f]) => ({ offset: from + (1 - from) * t, opacity: f }))]
}
