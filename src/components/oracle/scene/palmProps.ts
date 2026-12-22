// The 小六壬 props: a wooden board of six cells set out as the fingers hold the palaces, and a
// vermilion counter that hops the month, the day and the hour. The cell reached lights up. Where the
// counter is when is palmPlan.ts; this only draws it.
import { BoxGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial, type CanvasTexture } from 'three'
import { BOARD, CELL, CELLS, cellPos, planPalm, tokenPose, type PalmPlan } from '../../../lib/oracle/palmPlan'
import { MAT_Y } from '../../../lib/oracle/tossPlan'
import type { StageContext, TableProps } from './props'
import { canvas, texture } from './textures'

export interface PalmProps extends TableProps {
  /** Hop the three counts; resolves when the counter rests on the last cell */
  count(counts: [number, number, number]): Promise<void>
  /** Put the counter straight on the cell those counts reach */
  settle(counts: [number, number, number]): void
}

const FONT = '600 120px "Noto Serif SC", "Songti SC", serif'

/** One cell's top: its name, written on wood */
function cellCanvas(name: string, lit: boolean) {
  return canvas(512, 416, (g, w, h) => {
    g.fillStyle = lit ? '#6a3a1c' : '#3a2616'
    g.fillRect(0, 0, w, h)
    g.strokeStyle = lit ? '#e8b070' : 'rgba(220,188,124,0.45)'
    g.lineWidth = 10
    g.strokeRect(14, 14, w - 28, h - 28)
    g.fillStyle = lit ? '#fff0d0' : '#d8c08a'
    g.font = FONT
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(name, w / 2, h / 2 + 6)
  })
}

/** `names`: the six palaces as the page shows them (繁體 or 简体) */
export function palmProps(names: string[]): PalmProps {
  let ctx: StageContext | null = null
  let gone = false
  const group = new Group()
  const boardGeo = new BoxGeometry(BOARD.w, BOARD.h, BOARD.d)
  const boardMat = new MeshStandardMaterial({ color: 0x4a2e1a, roughness: 0.6, envMapIntensity: 0.12 })
  const board = new Mesh(boardGeo, boardMat)
  board.position.set(0, MAT_Y + BOARD.h / 2, BOARD.z)
  board.receiveShadow = true
  group.add(board)
  const cellGeo = new BoxGeometry(CELL.w, 0.05, CELL.d)
  const side = new MeshStandardMaterial({ color: 0x3a2616, roughness: 0.6 })
  let faces: { plain: CanvasTexture; lit: CanvasTexture }[] = []
  const tops: MeshStandardMaterial[] = []
  const cells = CELLS.map(([x, z], i) => {
    const top = new MeshStandardMaterial({ roughness: 0.55, envMapIntensity: 0.12 })
    tops.push(top)
    const m = new Mesh(cellGeo, [side, side, top, side, side, side])
    m.position.set(x, MAT_Y + BOARD.h + 0.025, z)
    m.receiveShadow = true
    m.userData.i = i
    group.add(m)
    return m
  })
  const paint = () => {
    for (const f of faces) {
      f.plain.dispose()
      f.lit.dispose()
    }
    faces = names.map((n) => ({ plain: texture(cellCanvas(n, false)), lit: texture(cellCanvas(n, true)) }))
    tops.forEach((m, i) => {
      m.map = faces[i].plain
      m.needsUpdate = true
    })
  }
  paint()
  const tokenGeo = new CylinderGeometry(0.3, 0.32, 0.16, 32)
  const tokenMat = new MeshStandardMaterial({ color: 0xb8402a, roughness: 0.4, metalness: 0.1, emissive: 0x3a0804, emissiveIntensity: 0.5 })
  const token = new Mesh(tokenGeo, tokenMat)
  token.castShadow = true
  token.position.set(...cellPos(0))
  group.add(token)

  let lit = -1
  const light = (cell: number) => {
    if (lit === cell) return
    if (lit >= 0) tops[lit].map = faces[lit].plain
    lit = cell
    if (cell >= 0) tops[cell].map = faces[cell].lit
    ctx?.requestFrame()
  }
  let plan: PalmPlan | null = null
  let playing: { start: number; done: () => void } | null = null

  const api: PalmProps = {
    kind: 'palm',
    frame: { width: 8.2, depth: 4.4, z: 0.5 },
    mount(c) {
      ctx = c
      c.scene.add(group)
      void c.fontReady.then(() => {
        if (gone) return
        paint()
        if (lit >= 0) tops[lit].map = faces[lit].lit
        ctx?.requestFrame()
      })
    },
    tick(t) {
      if (!playing || !plan) return false
      const s = t - playing.start
      token.position.set(...tokenPose(plan, s))
      if (s >= plan.duration) {
        light(plan.stages[2].cell)
        const p = playing
        playing = null
        p.done()
      }
      return true
    },
    cut() {
      if (!playing || !plan) return
      token.position.set(...tokenPose(plan, plan.duration))
      light(plan.stages[2].cell)
      const p = playing
      playing = null
      p.done()
    },
    reset() {
      api.cut()
      plan = null
      light(-1)
      token.position.set(...cellPos(0))
      ctx?.requestFrame()
    },
    count(counts) {
      api.cut()
      light(-1)
      plan = planPalm(counts)
      if (!ctx || ctx.still()) {
        api.settle(counts)
        return new Promise((r) => setTimeout(r, 300))
      }
      token.position.set(...cellPos(0))
      const c = ctx
      return new Promise<void>((done) => {
        playing = { start: c.now(), done }
        c.requestFrame()
      })
    },
    settle(counts) {
      api.cut()
      plan = planPalm(counts)
      const cell = plan.stages[2].cell
      token.position.set(...cellPos(cell))
      light(cell)
      ctx?.requestFrame()
    },
    unmount() {
      api.cut()
      gone = true
      ctx?.scene.remove(group)
      ctx = null
      for (const g of [boardGeo, cellGeo, tokenGeo]) g.dispose()
      for (const m of [boardMat, side, tokenMat, ...tops]) m.dispose()
      for (const f of faces) {
        f.plain.dispose()
        f.lit.dispose()
      }
      cells.length = 0
    },
  }
  return api
}
