// The 周易 props: three 方孔 coins on the felt, tossed (页面掷), laid down (records, reduced motion)
// or turned over where they lie (手里掷). Moved out of tableScene.ts unchanged in behaviour.
import { Mesh, type Material, type MeshStandardMaterial } from 'three'
import { coinPose, flipPose, planFlip, planSettle, planToss, restsAfter, startRest, type FlipPlan, type Rest, type TossPlan } from '../../../lib/oracle/tossPlan'
import { coinGeometry, coinMaterials } from './coin'
import type { StageContext, TableProps } from './props'
import { grain } from './textures'

export type Backs = [boolean, boolean, boolean]

export interface CoinProps extends TableProps {
  toss(backs: Backs, seed: number): Promise<void>
  settle(backs: Backs, seed: number): void
  flip(backs: Backs, seed: number): Promise<void>
}

function disposeMaterials(ms: Material[]) {
  for (const m of ms) {
    const sm = m as MeshStandardMaterial
    sm.map?.dispose()
    sm.bumpMap?.dispose()
    m.dispose()
  }
}

export function coinProps(): CoinProps {
  let ctx: StageContext | null = null
  const geo = coinGeometry()
  let mats = coinMaterials(grain(7))
  let gone = false
  const coins = [0, 1, 2].map(() => {
    const m = new Mesh(geo, mats)
    m.castShadow = m.receiveShadow = true
    return m
  })
  let rests: [Rest, Rest, Rest] = startRest()
  const place = (rs: [Rest, Rest, Rest]) =>
    rs.forEach((r, i) => {
      coins[i].position.set(...r.p)
      coins[i].quaternion.set(...r.q)
    })
  place(rests)

  let playing: { plan: TossPlan; start: number; done: () => void; resolved: boolean } | null = null
  let flipping: { plan: FlipPlan; start: number; done: () => void } | null = null

  const api: CoinProps = {
    kind: 'coins',
    mount(c) {
      ctx = c
      c.scene.add(...coins)
      // the inscription waits for its font
      void c.fontReady.then(() => {
        if (gone) return
        const old = mats
        mats = coinMaterials(grain(11))
        coins.forEach((m) => (m.material = mats))
        disposeMaterials(old)
        ctx?.requestFrame()
      })
    },
    tick(t) {
      let moving = false
      if (playing) {
        const s = t - playing.start
        coins.forEach((c, i) => {
          const pose = coinPose(playing!.plan, i, s)
          c.position.set(...pose.p)
          c.quaternion.set(...pose.q)
        })
        if (!playing.resolved && s >= playing.plan.doneAt) {
          playing.resolved = true
          playing.done()
        }
        if (s >= playing.plan.duration) playing = null
        moving = true
      }
      if (flipping) {
        const s = t - flipping.start
        coins.forEach((c, i) => {
          const pose = flipPose(flipping!.plan, i, s)
          c.position.set(...pose.p)
          c.quaternion.set(...pose.q)
        })
        if (s >= flipping.plan.duration) {
          const f = flipping
          flipping = null
          f.done()
        }
        moving = true
      }
      return moving
    },
    cut() {
      if (flipping) {
        const f = flipping
        flipping = null
        place(f.plan.to)
        f.done()
      }
      if (!playing) return
      const p = playing
      playing = null
      place(restsAfter(p.plan))
      if (!p.resolved) p.done()
    },
    reset() {
      api.cut()
      rests = startRest()
      place(rests)
      ctx?.requestFrame()
    },
    toss(backs, seed) {
      api.cut()
      if (!ctx || ctx.still()) {
        api.settle(backs, seed)
        return new Promise((r) => setTimeout(r, 300))
      }
      const plan = planToss(backs, seed, rests)
      rests = restsAfter(plan)
      const c = ctx
      return new Promise<void>((done) => {
        playing = { plan, start: c.now(), done, resolved: false }
        c.requestFrame()
      })
    },
    settle(backs, seed) {
      api.cut()
      rests = planSettle(backs, seed)
      place(rests)
      ctx?.requestFrame()
    },
    flip(backs, seed) {
      api.cut()
      const plan = planFlip(rests, backs, seed)
      rests = plan.to
      if (!ctx || ctx.still() || plan.duration === 0) {
        place(rests)
        ctx?.requestFrame()
        return Promise.resolve()
      }
      const c = ctx
      return new Promise<void>((done) => {
        flipping = { plan, start: c.now(), done }
        c.requestFrame()
      })
    },
    unmount() {
      api.cut()
      gone = true
      ctx?.scene.remove(...coins)
      ctx = null
      geo.dispose()
      disposeMaterials(mats)
    },
  }
  return api
}
