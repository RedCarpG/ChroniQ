// A star's colour and its point of light, shared by the 天象 page's sky (skyPaint) and the 太阳系's
// backdrop: kept apart so the 太阳系 can use them without loading the sky's painter.

/** The stars' colours by B−V, soft as the eye sees them: blue-white to pale orange */
export const PALETTE = ['#bccdff', '#d6e1ff', '#f2f4ff', '#fff6e8', '#ffe9cf', '#ffd9b3', '#ffc79a']
export const colourIndex = (bv: number) =>
  bv < -0.1 ? 0 : bv < 0.15 ? 1 : bv < 0.45 ? 2 : bv < 0.75 ? 3 : bv < 1.1 ? 4 : bv < 1.5 ? 5 : 6
export const starColour = (bv: number) => PALETTE[colourIndex(bv)]
/**
 * A star as a point of light rather than a disc: brightest at the centre and falling off into a
 * glow, as a star looks through the air (the eye's, or a lens's, spread of a point). As gradient
 * stops: offset, how much white in the colour, opacity. The SVG's named stars use the same.
 */
export const PSF: [number, number, number][] = [
  [0, 1, 1],
  [0.1, 0.6, 1],
  [0.2, 0.25, 0.75],
  [0.34, 0, 0.3],
  [0.55, 0, 0.09],
  [0.8, 0, 0.025],
  [1, 0, 0],
]

/** A colour ('#rrggbb') mixed with an amount of white */
export function mixWhite(hex: string, white: number) {
  const n = parseInt(hex.slice(1), 16)
  const mix = (c: number) =>
    Math.round(c + (255 - c) * white)
      .toString(16)
      .padStart(2, '0')
  return `#${mix(n >> 16)}${mix((n >> 8) & 255)}${mix(n & 255)}`
}
