// The 梅花 props: counting rods for the three sums of the reckoning, then 本卦, 互卦, 變卦 laid as
// wooden bars, line by line, the moving line in vermilion. Where each piece goes and when is
// rodPlan.ts; this only draws it.
import { BoxGeometry, Mesh, MeshStandardMaterial } from 'three'
import { piecePose, planRods, ROD, BAR, type RodInput, type RodPlan, type PieceKind } from '../../../lib/oracle/rodPlan'
import type { StageContext, TableProps } from './props'

export interface RodProps extends TableProps {
  /** Lay the pieces one by one; resolves when the last is down */
  lay(input: RodInput): Promise<void>
  /** Put them all down at once (a record opened, reduced motion) */
  settle(input: RodInput): void
}

export function rodProps(): RodProps {
  let ctx: StageContext | null = null
  const box = new BoxGeometry(1, 1, 1)
  const mats: Record<PieceKind, MeshStandardMaterial> = {
    rod: new MeshStandardMaterial({ color: 0xd8bf8a, roughness: 0.7, metalness: 0, envMapIntensity: 0.1 }),
    bar: new MeshStandardMaterial({ color: 0x8a5a32, roughness: 0.55, metalness: 0.02, envMapIntensity: 0.15 }),
    moving: new MeshStandardMaterial({ color: 0xc0402a, roughness: 0.5, emissive: 0x4a0c04, emissiveIntensity: 0.6, envMapIntensity: 0.15 }),
    changed: new MeshStandardMaterial({ color: 0xc89a52, roughness: 0.5, emissive: 0x2a1804, emissiveIntensity: 0.4, envMapIntensity: 0.2 }),
  }
  let meshes: Mesh[] = []
  let plan: RodPlan | null = null
  let playing: { start: number; done: () => void } | null = null

  const clear = () => {
    if (meshes.length) ctx?.scene.remove(...meshes)
    meshes = []
    plan = null
  }
  const build = (input: RodInput) => {
    clear()
    plan = planRods(input)
    meshes = plan.pieces.map((p) => {
      const m = new Mesh(box, mats[p.kind])
      m.scale.set(p.sx, p.kind === 'rod' ? ROD.thick : BAR.height, p.sz)
      m.position.set(...p.p)
      m.castShadow = m.receiveShadow = true
      return m
    })
    if (meshes.length) ctx?.scene.add(...meshes)
  }
  const pose = (t: number) => {
    if (!plan) return
    plan.pieces.forEach((p, i) => {
      const at = piecePose(p, t)
      meshes[i].visible = at.visible
      meshes[i].position.set(...at.p)
    })
  }

  const api: RodProps = {
    kind: 'rods',
    // the sums' rods at z −1.9, the bars down to z 2.5, ±4.4 across (rodPlan.ts)
    frame: { width: 9.6, depth: 4.9, z: 0.3 },
    mount(c) {
      ctx = c
      if (meshes.length) c.scene.add(...meshes)
    },
    tick(t) {
      if (!playing || !plan) return false
      const s = t - playing.start
      pose(s)
      if (s >= plan.duration) {
        const p = playing
        playing = null
        p.done()
      }
      return true
    },
    cut() {
      if (!playing || !plan) return
      pose(plan.duration)
      const p = playing
      playing = null
      p.done()
    },
    reset() {
      api.cut()
      clear()
      ctx?.requestFrame()
    },
    lay(input) {
      api.cut()
      build(input)
      if (!ctx || ctx.still()) {
        pose(plan!.duration)
        ctx?.requestFrame()
        return new Promise((r) => setTimeout(r, 300))
      }
      pose(0)
      const c = ctx
      return new Promise<void>((done) => {
        playing = { start: c.now(), done }
        c.requestFrame()
      })
    },
    settle(input) {
      api.cut()
      build(input)
      pose(plan!.duration)
      ctx?.requestFrame()
    },
    unmount() {
      api.cut()
      clear()
      ctx = null
      box.dispose()
      for (const m of Object.values(mats)) m.dispose()
    },
  }
  return api
}
