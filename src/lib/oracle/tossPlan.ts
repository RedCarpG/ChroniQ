// How three coins are seen to fall (问事, the 3D table; docs/rfc/RFC-oracle-3d.md §1.2). The cast is
// decided first (tossCoins, by the browser's crypto random), and this only plays it out: given the
// face each coin must land on and a seed, it plans every coin's flight — gathered to the hand, tossed
// and turning in the air, landing on the felt, two bounces and a wobble — so that each lands on the
// face it was given, and no two coins ever pass through one another. Pure and without three.js, so it
// can be tested on its own; the scene (components/oracle/scene) reads poses from it each frame.

/** A point on the table: x to the right, y up, z towards the one casting */
export type Vec3 = [number, number, number]
/** A rotation as a unit quaternion [x, y, z, w] */
export type Quat = [number, number, number, number]

/** The coins' size, in the table's units: radius 1, as thick as 0.11 */
export const COIN_RADIUS = 1
export const COIN_THICK = 0.11
/** The felt's top, and the height a coin's centre rests at on it */
export const MAT_Y = 0.04
export const REST_Y = MAT_Y + COIN_THICK / 2
/** The least distance between two coins' centres at any time: they are disks of radius 1, so two
 *  bounding spheres apart with a little room */
export const CLEARANCE = 2 * COIN_RADIUS + 0.1

/** One coin's part in a toss */
export interface CoinPath {
  /** Seconds after the toss begins that this coin starts to move */
  t0: number
  from: Vec3
  qFrom: Quat
  /** Where the hand holds it before the toss */
  hand: Vec3
  /** Where it comes to rest, and how: qEnd puts the given face up */
  to: Vec3
  qEnd: Quat
  /** The axis it turns about in the air, and the one it wobbles about on landing */
  axis: Vec3
  wob: Vec3
  gather: number
  flight: number
  peak: number
  turns: number
  /** It lands short by this much and slides the rest of the way */
  slide: Vec3
  b1: number
  h1: number
  b2: number
  h2: number
  settle: number
}

export interface TossPlan {
  backs: [boolean, boolean, boolean]
  coins: [CoinPath, CoinPath, CoinPath]
  /** When to say the coins have landed (the last wobble is still dying away) */
  doneAt: number
  /** When every coin is at rest */
  duration: number
  /** The moments each coin touches the felt: the landing and the two bounces (for the sound) */
  hits: { at: number; coin: number; strength: number }[]
}

/** A coin at rest: where, and which way up */
export interface Rest {
  p: Vec3
  q: Quat
}

/** A small seeded random generator (mulberry32): the same seed gives the same toss */
export function seeded(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// ── quaternions, just what is needed ─────────────────────────────────────────────────────────────

export function axisAngle(axis: Vec3, angle: number): Quat {
  const s = Math.sin(angle / 2)
  return [axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(angle / 2)]
}

export function mul(a: Quat, b: Quat): Quat {
  const [ax, ay, az, aw] = a
  const [bx, by, bz, bw] = b
  return [
    ax * bw + aw * bx + ay * bz - az * by,
    ay * bw + aw * by + az * bx - ax * bz,
    az * bw + aw * bz + ax * by - ay * bx,
    aw * bw - ax * bx - ay * by - az * bz,
  ]
}

export function slerp(a: Quat, b0: Quat, u: number): Quat {
  let b = b0
  let cos = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]
  if (cos < 0) {
    b = [-b[0], -b[1], -b[2], -b[3]]
    cos = -cos
  }
  if (cos > 0.9995) {
    const q: Quat = [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u, a[3] + (b[3] - a[3]) * u]
    const n = Math.hypot(...q)
    return [q[0] / n, q[1] / n, q[2] / n, q[3] / n]
  }
  const th = Math.acos(cos)
  const s = Math.sin(th)
  const ka = Math.sin((1 - u) * th) / s
  const kb = Math.sin(u * th) / s
  return [a[0] * ka + b[0] * kb, a[1] * ka + b[1] * kb, a[2] * ka + b[2] * kb, a[3] * ka + b[3] * kb]
}

/** A vector turned by a quaternion */
export function rotate(q: Quat, v: Vec3): Vec3 {
  const [x, y, z, w] = q
  const [vx, vy, vz] = v
  // t = 2 q.xyz × v; v' = v + w t + q.xyz × t
  const tx = 2 * (y * vz - z * vy)
  const ty = 2 * (z * vx - x * vz)
  const tz = 2 * (x * vy - y * vx)
  return [vx + w * tx + (y * tz - z * ty), vy + w * ty + (z * tx - x * tz), vz + w * tz + (x * ty - y * tx)]
}

const Y: Vec3 = [0, 1, 0]
const X: Vec3 = [1, 0, 0]

/** A coin lying flat, turned `yaw` about the vertical; the inscribed side (字) is its +y face, so 背
 *  lies with that face down */
export function restQuat(back: boolean, yaw: number): Quat {
  const q = axisAngle(Y, yaw)
  return back ? mul(q, axisAngle(X, Math.PI)) : q
}

/** Is the coin's inscribed side up? (+1 字 up, −1 背 up, between while it turns) */
export function faceUp(q: Quat): number {
  return rotate(q, Y)[1]
}

// ── where the coins lie before the first toss ───────────────────────────────────────────────────

/** The coins as the page opens: in a loose row on the felt, the middle one 背 up */
export function startRest(): [Rest, Rest, Rest] {
  return [0, 1, 2].map((i) => ({
    p: [-2.3 + i * 2.3, REST_Y, 1.4 + (i % 2) * 0.5] as Vec3,
    q: restQuat(i === 1, 0.7 + i * 1.9),
  })) as [Rest, Rest, Rest]
}

// ── the plan ─────────────────────────────────────────────────────────────────────────────────────

const easeIO = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2)
const dist = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
const unitXZ = (r: () => number): Vec3 => {
  const a = r() * Math.PI * 2
  return [Math.cos(a), 0, Math.sin(a)]
}

/** The felt, where the coins may come to rest (their centres) */
const MAT = { x: 3.9, z0: 0.2, z: 2.9 }

/** Three resting spots on the felt, far enough apart, around a random turn */
function landings(r: () => number): Vec3[] | null {
  for (let k = 0; k < 60; k++) {
    const rot = r() * Math.PI * 2
    const pts = [0, 1, 2].map((i): Vec3 => {
      const a = rot + i * 2.094 + (r() - 0.5) * 0.7
      const d = 1.45 + r() * 0.9
      return [Math.cos(a) * d + (r() - 0.5) * 0.8, REST_Y, 0.1 + Math.sin(a) * d * 0.8]
    })
    const ok = pts.every((p, i) => Math.abs(p[0]) < MAT.x && Math.abs(p[2] - MAT.z0) < MAT.z && pts.every((o, j) => i >= j || dist(p, o) > 2.3))
    if (ok) return pts.sort((a, b) => a[0] - b[0])
  }
  return null
}

function coinPath(r: () => number, back: boolean, from: Rest, hand: Vec3, to: Vec3, t0: number, same?: CoinPath): CoinPath {
  const yaw = r() * Math.PI * 2
  return {
    t0,
    from: from.p,
    qFrom: from.q,
    hand,
    to,
    qEnd: restQuat(back, yaw),
    axis: unitXZ(r),
    wob: unitXZ(r),
    gather: same?.gather ?? 0.42,
    flight: same?.flight ?? 0.98 + r() * 0.12,
    peak: same?.peak ?? 3.3 + r() * 0.9,
    turns: 3 + Math.floor(r() * 3),
    slide: same ? [0, 0, 0] : [(to[0] - hand[0]) * 0.05, 0, (to[2] - hand[2]) * 0.05],
    b1: 0.34,
    h1: same?.h1 ?? 0.42 + r() * 0.12,
    b2: 0.18,
    h2: 0.09,
    settle: 0.75,
  }
}

function finish(backs: [boolean, boolean, boolean], coins: [CoinPath, CoinPath, CoinPath]): TossPlan {
  const land = (c: CoinPath) => c.t0 + c.gather + c.flight
  const hits = coins.flatMap((c, coin) => [
    { at: land(c), coin, strength: 1 },
    { at: land(c) + c.b1, coin, strength: 0.45 },
    { at: land(c) + c.b1 + c.b2, coin, strength: 0.18 },
  ])
  hits.sort((a, b) => a.at - b.at)
  return {
    backs,
    coins,
    doneAt: Math.max(...coins.map((c) => land(c) + c.b1 + c.b2 + c.settle * 0.6)),
    duration: Math.max(...coins.map((c) => land(c) + c.b1 + c.b2 + c.settle)),
    hits,
  }
}

/** Do the three paths keep the coins apart all the way? (sampled every 1/240 s) */
export function clearOfEachOther(plan: TossPlan, clearance = CLEARANCE): boolean {
  for (let t = 0; t <= plan.duration + 1e-9; t += 1 / 240) {
    const ps = plan.coins.map((_, i) => coinPose(plan, i, t).p)
    if (dist(ps[0], ps[1]) < clearance || dist(ps[0], ps[2]) < clearance || dist(ps[1], ps[2]) < clearance) return false
  }
  return true
}

/**
 * Plan a toss of three coins that land on the given faces (true: 背 up). `from` is where they lie
 * now (startRest() before the first toss, else the last plan's rests). Tries lively paths — each coin
 * its own landing spot, its own height and timing — and keeps the first that never brings two coins
 * closer than CLEARANCE; if none does, the coins rise together, turn and fall back onto their own
 * spots, which keeps them as far apart as they were.
 */
export function planToss(backs: [boolean, boolean, boolean], seed: number, from: [Rest, Rest, Rest] = startRest()): TossPlan {
  const r = seeded(seed)
  // the coins go to the hand from left to right as they lie
  const order = [0, 1, 2].sort((a, b) => from[a].p[0] - from[b].p[0])
  for (let k = 0; k < 24; k++) {
    const to = landings(r)
    if (!to) break
    const coins = [0, 1, 2].map(() => null as unknown as CoinPath) as [CoinPath, CoinPath, CoinPath]
    order.forEach((coin, slot) => {
      const hand: Vec3 = [-2.3 + slot * 2.3, 1.15 + (slot % 2) * 0.35, 2.9 + (slot - 1) * 0.25]
      coins[coin] = coinPath(r, backs[coin], from[coin], hand, to[slot], slot * 0.07)
    })
    const plan = finish(backs, coins)
    if (clearOfEachOther(plan)) return plan
  }
  // all together, each straight up and back down where it lay: their distances never change
  const lift: Vec3 = [0, 1.15, 0.6]
  let first: CoinPath | undefined
  const coins = [0, 1, 2].map((i) => {
    const p = from[i].p
    const to: Vec3 = [p[0], REST_Y, p[2]]
    const c = coinPath(r, backs[i], from[i], [p[0] + lift[0], REST_Y + lift[1], p[2] + lift[2]], to, 0, first)
    first ??= c
    return c
  }) as [CoinPath, CoinPath, CoinPath]
  return finish(backs, coins)
}

/** Where each coin rests once the toss is over (to plan the next one from) */
export function restsAfter(plan: TossPlan): [Rest, Rest, Rest] {
  return plan.coins.map((c) => ({ p: [...c.to] as Vec3, q: c.qEnd })) as [Rest, Rest, Rest]
}

/** The coins laid straight down on the given faces, without a toss (reduced motion, a cast laid out) */
export function planSettle(backs: [boolean, boolean, boolean], seed: number): [Rest, Rest, Rest] {
  const r = seeded(seed)
  const to = landings(r) ?? startRest().map((s) => s.p)
  return to.map((p, i) => ({ p, q: restQuat(backs[i], r() * Math.PI * 2) })) as [Rest, Rest, Rest]
}

/** Coin `i` at `t` seconds into the toss */
export function coinPose(plan: TossPlan, i: number, t: number): { p: Vec3; q: Quat; flying: boolean } {
  const a = plan.coins[i]
  let s = t - a.t0
  if (s <= 0) return { p: a.from, q: a.qFrom, flying: false }
  if (s < a.gather) {
    // gathered from the felt to the hand, lifted a little on the way
    const u = easeIO(s / a.gather)
    const p: Vec3 = [a.from[0] + (a.hand[0] - a.from[0]) * u, a.from[1] + (a.hand[1] - a.from[1]) * u + Math.sin(u * Math.PI) * 0.35, a.from[2] + (a.hand[2] - a.from[2]) * u]
    return { p, q: a.qFrom, flying: true }
  }
  s -= a.gather
  if (s < a.flight) {
    // thrown up and turning: a true parabola from the hand to just short of its spot
    const u = s / a.flight
    const y0 = a.hand[1]
    const y1 = REST_Y
    const g = (2 * (Math.sqrt(a.peak - y0) + Math.sqrt(a.peak - y1)) ** 2) / a.flight ** 2
    const v0 = (y1 - y0 + 0.5 * g * a.flight ** 2) / a.flight
    const p: Vec3 = [
      a.hand[0] + (a.to[0] - a.slide[0] - a.hand[0]) * u,
      y0 + v0 * s - 0.5 * g * s * s,
      a.hand[2] + (a.to[2] - a.slide[2] - a.hand[2]) * u,
    ]
    const spin = (u + 0.18 * Math.sin(u * Math.PI)) * a.turns * Math.PI * 2
    const q = mul(axisAngle(a.axis, spin), slerp(a.qFrom, a.qEnd, easeIO(u)))
    return { p, q, flying: true }
  }
  s -= a.flight
  // on the felt: two bounces, a slide into place and a wobble dying away
  const settle = a.b1 + a.b2 + a.settle
  let lift = 0
  if (s < a.b1) {
    const u = s / a.b1
    lift = a.h1 * 4 * u * (1 - u)
  } else if (s < a.b1 + a.b2) {
    const u = (s - a.b1) / a.b2
    lift = a.h2 * 4 * u * (1 - u)
  }
  if (s >= settle) return { p: a.to, q: a.qEnd, flying: false }
  const k = s / settle
  const amp = 0.38 * Math.exp(-s * 4.2)
  const phi = amp * Math.sin(s * 18 + s * s * 26) * (1 - k ** 4)
  const sl = 1 - (1 - Math.min(1, s / 0.5)) ** 3
  const p: Vec3 = [a.to[0] - a.slide[0] * (1 - sl), REST_Y + lift + COIN_RADIUS * Math.abs(Math.sin(phi)) * 0.92, a.to[2] - a.slide[2] * (1 - sl)]
  return { p, q: mul(axisAngle(a.wob, phi), a.qEnd), flying: true }
}

// ── turned over where they lie (手里掷: the coins only show what the hand's coins showed) ─────────

/** The coins turned over in place to the given faces: each that must change lifts a little and makes
 *  half a turn about a level axis; the others stay. They do not move across the felt, so they never meet. */
export interface FlipPlan {
  from: [Rest, Rest, Rest]
  to: [Rest, Rest, Rest]
  /** The level axis each coin turns about (null: it stays as it lies) */
  axes: [Vec3 | null, Vec3 | null, Vec3 | null]
  /** Seconds after the start each coin begins to turn */
  t0: [number, number, number]
  turn: number
  duration: number
}

export function planFlip(from: [Rest, Rest, Rest], backs: [boolean, boolean, boolean], seed: number): FlipPlan {
  const r = seeded(seed)
  const turn = 0.55
  const axes = from.map((rest, i) => {
    const up = faceUp(rest.q) > 0
    if (up === !backs[i]) return null
    const a = r() * Math.PI * 2
    return [Math.cos(a), 0, Math.sin(a)] as Vec3
  }) as FlipPlan['axes']
  let k = 0
  const t0 = axes.map((ax) => (ax ? 0.09 * k++ : 0)) as FlipPlan['t0']
  const to = from.map((rest, i) => ({ p: [...rest.p] as Vec3, q: axes[i] ? mul(axisAngle(axes[i]!, Math.PI), rest.q) : rest.q })) as FlipPlan['to']
  return { from, to, axes, t0, turn, duration: k ? 0.09 * (k - 1) + turn : 0 }
}

/** Coin `i` at `t` seconds into a flip */
export function flipPose(plan: FlipPlan, i: number, t: number): Rest {
  const ax = plan.axes[i]
  const a = plan.from[i]
  if (!ax) return a
  const u = Math.max(0, Math.min(1, (t - plan.t0[i]) / plan.turn))
  if (u >= 1) return plan.to[i]
  const e = easeIO(u)
  // high enough at the half turn for the rim to clear the felt
  const lift = (COIN_RADIUS + 0.12) * Math.sin(Math.PI * u)
  return { p: [a.p[0], a.p[1] + lift, a.p[2]], q: mul(axisAngle(ax, Math.PI * e), a.q) }
}
