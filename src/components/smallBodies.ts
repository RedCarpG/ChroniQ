// The small bodies of the 太阳系 page: the asteroid belt, Jupiter's Trojans and the Kuiper belt, as
// a few thousand made-up members spread the way the real ones are (not a catalogue): the main belt
// between 2.1 and 3.3 AU with the Kirkwood gaps where Jupiter clears it, the Trojans gathered 60°
// ahead of and behind Jupiter, the Kuiper belt past Neptune with the plutinos at 39.4 AU. Each goes
// round at its own rate (Kepler's third law), so in playback the inner belt overtakes the outer.
import { gaussian, seeded } from '../lib/galaxy'

const RAD = Math.PI / 180
const DAY = 86400000
const J2000 = Date.UTC(2000, 0, 1, 12)
/** Mean motion of a body at 1 AU, degrees a day */
const N1 = 0.9856076686

/** Which group a body belongs to */
export const Group = { Belt: 0, Trojan: 1, Kuiper: 2 } as const
export type Group = (typeof Group)[keyof typeof Group]

/** Orbital elements: a (AU), e, i, Ω, ω, mean anomaly at J2000 (degrees), and for a Trojan its
 *  place ahead of (or, negative, behind) Jupiter (degrees) */
const FIELDS = 7
const elements: number[] = []
const groups: Group[] = []

const random = seeded(20261210)
const add = (group: Group, a: number, e: number, i: number) => {
  elements.push(a, e, i, random() * 360, random() * 360, random() * 360, 0)
  groups.push(group)
}
/** The main belt's density by semi-major axis: thinning outwards, nearly empty in the Kirkwood gaps
 *  (the 3:1, 5:2, 7:3 and 2:1 resonances with Jupiter) */
const GAPS = [2.502, 2.825, 2.958, 3.279]
function beltDensity(a: number) {
  if (a < 2.06 || a > 3.3) return 0
  if (GAPS.some((g) => Math.abs(a - g) < 0.022)) return 0.06
  return a < 2.5 ? 1 : a < 2.82 ? 0.85 : a < 3.05 ? 0.5 : 0.62
}
for (let n = 0; n < 1600; ) {
  const a = 2.06 + random() * 1.24
  if (random() > beltDensity(a)) continue
  add(Group.Belt, a, Math.min(0.3, Math.abs(gaussian(random)) * 0.08), Math.min(30, Math.abs(gaussian(random)) * 7))
  n++
}
for (let n = 0; n < 440; n++) {
  add(Group.Trojan, 5.2 + gaussian(random) * 0.12, 0, Math.min(35, Math.abs(gaussian(random)) * 11))
  // 60° ahead (L4) or behind (L5), spread along the orbit as they swing about the point
  elements[elements.length - 1] = (n % 2 ? 60 : -60) + gaussian(random) * 11
}
for (let n = 0; n < 160; n++) add(Group.Kuiper, 39.4 + gaussian(random) * 0.3, 0.1 + random() * 0.2, Math.min(30, Math.abs(gaussian(random)) * 11))
for (let n = 0; n < 520; n++) add(Group.Kuiper, 42 + random() * 5.5, Math.abs(gaussian(random)) * 0.05, Math.min(20, Math.abs(gaussian(random)) * 4))
for (let n = 0; n < 160; n++) add(Group.Kuiper, 30 + random() * 25, 0.1 + random() * 0.3, Math.min(40, Math.abs(gaussian(random)) * 14))

export const SMALL_BODY_COUNT = groups.length
export const SMALL_BODY_GROUP: readonly Group[] = groups

/**
 * Where each small body is at a moment: heliocentric ecliptic x, y, z (AU), packed in threes, as
 * PlanetPosition's. Trojans keep their place about Jupiter (its heliocentric longitude, degrees).
 */
export function smallBodiesAt(ms: number, jupiterLon: number, out = new Float32Array(SMALL_BODY_COUNT * 3)) {
  const days = (ms - J2000) / DAY
  for (let b = 0; b < SMALL_BODY_COUNT; b++) {
    const o = b * FIELDS
    const [a, e, i, node, peri, m0, lead] = [elements[o], elements[o + 1], elements[o + 2] * RAD, elements[o + 3] * RAD, elements[o + 4] * RAD, elements[o + 5], elements[o + 6]]
    let r = a
    let u: number
    if (groups[b] === Group.Trojan) {
      // Its longitude Jupiter's and its lead; u from the node along its tilted orbit
      u = (jupiterLon + lead) * RAD - node
    } else {
      const m = (m0 + (N1 / Math.pow(a, 1.5)) * days) * RAD
      // To first order in e: the distance, and the true anomaly ahead of the mean
      r = a * (1 - e * Math.cos(m))
      u = peri + m + 2 * e * Math.sin(m)
    }
    const [cu, su, ci, si, cn, sn] = [Math.cos(u), Math.sin(u), Math.cos(i), Math.sin(i), Math.cos(node), Math.sin(node)]
    out[b * 3] = r * (cn * cu - sn * su * ci)
    out[b * 3 + 1] = r * (sn * cu + cn * su * ci)
    out[b * 3 + 2] = r * su * si
  }
  return out
}
