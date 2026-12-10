// The Milky Way's shape on the sky, shared by the 天象 page's model of it (lib/sky) and the 太阳系's
// backdrop: the galactic frame, and how bright and how wide the band is along its length, with its
// dust. Kept apart from lib/sky so the 太阳系 can paint the band without loading the sky's model.

// The galactic frame: the north galactic pole and the galactic longitude of the north celestial pole (J2000)
const NGP_RA = 192.85948
const NGP_DEC = 27.12825
const NCP_L = 122.93192
const RAD = Math.PI / 180

/** Galactic longitude and latitude (degrees) → J2000 RA / Dec (degrees) */
export function galacticToEquatorial(l: number, b: number): [number, number] {
  const [sb, cb] = [Math.sin(b * RAD), Math.cos(b * RAD)]
  const [sd, cd] = [Math.sin(NGP_DEC * RAD), Math.cos(NGP_DEC * RAD)]
  const dl = (NCP_L - l) * RAD
  const dec = Math.asin(sb * sd + cb * cd * Math.cos(dl))
  const ra = NGP_RA * RAD + Math.atan2(cb * Math.sin(dl), sb * cd - cb * sd * Math.cos(dl))
  return [((ra / RAD) % 360 + 360) % 360, dec / RAD]
}

/** J2000 RA / Dec (degrees) → galactic longitude and latitude (degrees) */
export function equatorialToGalactic(ra: number, dec: number): [number, number] {
  const [sd, cd] = [Math.sin(dec * RAD), Math.cos(dec * RAD)]
  const [sp, cp] = [Math.sin(NGP_DEC * RAD), Math.cos(NGP_DEC * RAD)]
  const da = (ra - NGP_RA) * RAD
  const b = Math.asin(sd * sp + cd * cp * Math.cos(da))
  const l = NCP_L * RAD - Math.atan2(cd * Math.sin(da), sd * cp - cd * sp * Math.cos(da))
  return [((l / RAD) % 360 + 360) % 360, b / RAD]
}

/** A small seeded random generator (mulberry32): the same Milky Way every time */
export function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let x = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296
  }
}
/** Roughly normal, mean 0, spread 1 */
export const gaussian = (rand: () => number) => (rand() + rand() + rand() + rand() + rand() + rand() - 3) * 1.41
/** Degrees between two galactic longitudes */
export const apart = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180)
const bump = (l: number, at: number, width: number) => Math.exp(-((apart(l, at) / width) ** 2))

/** How bright the Milky Way is along its length: most towards the centre (Sagittarius), with Cygnus, Carina and Norma */
export const bandBrightness = (l: number) =>
  0.2 + 0.8 * ((Math.cos(l * RAD) + 1) / 2) ** 1.8 + 0.45 * bump(l, 78, 14) + 0.35 * bump(l, 287, 16) + 0.25 * bump(l, 330, 14)
/** How far it spreads from the plane (degrees): thickest in the central bulge */
export const bandSpread = (l: number) => 2.6 + 6.5 * ((Math.cos(l * RAD) + 1) / 2) ** 2.5
/** Its dust: the Great Rift (Cygnus to Sagittarius, just north of the plane), the Coalsack, a lane through the centre */
export function dustAt(l: number, b: number) {
  let clear = 1
  if (l > 6 && l < 86 && Math.abs(b - 1.8) < 2.4) clear *= 0.15 + 0.85 * (Math.abs(b - 1.8) / 2.4) ** 2
  if (apart(l, 303) < 4 && Math.abs(b + 0.5) < 3) clear *= 0.2
  if (apart(l, 0) < 22 && Math.abs(b) < 0.9) clear *= 0.45
  return clear
}
