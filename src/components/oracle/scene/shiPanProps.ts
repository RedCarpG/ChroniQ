// The 大六壬 props (RFC-daliuren §5): a 式盤, a square 地盤 with the twelve branches round its edge and a
// round 天盤 above it that turns until the 月將 sits on the hour. The turn is the 起課; what the 課 is
// comes from liuren.ts, worked out first.
import { CircleGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial, PlaneGeometry, type CanvasTexture } from 'three'
import { MAT_Y } from '../../../lib/oracle/tossPlan'
import type { StageContext, TableProps } from './props'
import { canvas, texture } from './textures'

export interface ShiPanProps extends TableProps {
  /** Turn the 天盤 by `shift` places (月將 − 占時); resolves when it rests */
  turn(shift: number): Promise<void>
  /** Set it there at once */
  settle(shift: number): void
}

const FONT = (px: number) => `600 ${px}px "Noto Serif SC", "Songti SC", serif`
const BOARD = 6.4
const DISC = 2.5
const TURN_SECONDS = 1.4

/** The 地盤: wood, a border, the twelve branches round the edge (子 at the bottom, towards the viewer) */
function earthCanvas(names: string[]) {
  return canvas(1024, 1024, (g, w, h) => {
    g.fillStyle = '#3a2616'
    g.fillRect(0, 0, w, h)
    g.strokeStyle = 'rgba(220,188,124,0.55)'
    g.lineWidth = 8
    g.strokeRect(24, 24, w - 48, h - 48)
    g.strokeRect(150, 150, w - 300, h - 300)
    g.fillStyle = '#d8c08a'
    g.font = FONT(72)
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    for (let i = 0; i < 12; i++) {
      // 子 at the bottom middle, then 丑 寅 … going clockwise as seen from above (towards the left at the bottom)
      const a = Math.PI / 2 + (i * Math.PI) / 6
      const r = 425
      const x = w / 2 + Math.cos(a) * r * 1.02
      const y = h / 2 + Math.sin(a) * r * 1.02
      g.fillText(names[i], Math.max(90, Math.min(w - 90, x)), Math.max(90, Math.min(h - 90, y)))
    }
  })
}

/** The 天盤: a disc with the branches on its rim, 子 at the bottom when not turned */
function heavenCanvas(names: string[]) {
  return canvas(1024, 1024, (g, w, h) => {
    g.fillStyle = '#5a3a20'
    g.beginPath()
    g.arc(w / 2, h / 2, w / 2, 0, Math.PI * 2)
    g.fill()
    g.strokeStyle = 'rgba(232,176,112,0.7)'
    g.lineWidth = 8
    for (const r of [490, 330]) {
      g.beginPath()
      g.arc(w / 2, h / 2, r, 0, Math.PI * 2)
      g.stroke()
    }
    g.fillStyle = '#f0dcb0'
    g.font = FONT(84)
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    for (let i = 0; i < 12; i++) {
      const a = Math.PI / 2 + (i * Math.PI) / 6
      g.fillText(names[i], w / 2 + Math.cos(a) * 410, h / 2 + Math.sin(a) * 410)
    }
    g.fillStyle = '#c0402a'
    g.beginPath()
    g.arc(w / 2, h / 2, 40, 0, Math.PI * 2)
    g.fill()
  })
}

/** `names`: the twelve branches as the page shows them (繁體 or 简体) */
export function shiPanProps(names: string[]): ShiPanProps {
  let ctx: StageContext | null = null
  let gone = false
  const group = new Group()
  const boardGeo = new PlaneGeometry(BOARD, BOARD)
  const boardMat = new MeshStandardMaterial({ roughness: 0.6, envMapIntensity: 0.12 })
  const board = new Mesh(boardGeo, boardMat)
  board.rotation.x = -Math.PI / 2
  board.position.set(0, MAT_Y + 0.02, 0.4)
  board.receiveShadow = true
  const discGeo = new CylinderGeometry(DISC, DISC, 0.08, 64)
  const discSide = new MeshStandardMaterial({ color: 0x4a2e1a, roughness: 0.55 })
  const discTopGeo = new CircleGeometry(DISC, 64)
  const discTopMat = new MeshStandardMaterial({ roughness: 0.5, envMapIntensity: 0.15 })
  const disc = new Mesh(discGeo, discSide)
  disc.castShadow = true
  const top = new Mesh(discTopGeo, discTopMat)
  top.rotation.x = -Math.PI / 2
  top.position.y = 0.041
  const turner = new Group()
  turner.add(disc, top)
  turner.position.set(0, MAT_Y + 0.08, 0.4)
  group.add(board, turner)
  let maps: CanvasTexture[] = []
  const paint = () => {
    for (const m of maps) m.dispose()
    maps = [texture(earthCanvas(names)), texture(heavenCanvas(names))]
    boardMat.map = maps[0]
    discTopMat.map = maps[1]
    boardMat.needsUpdate = discTopMat.needsUpdate = true
  }
  paint()

  // 天盤 branch x sits over 地盤 x − shift: each label moves back `shift` places round the rim, which is a
  // turn of +shift × 30° about the vertical (three's rotation.y turns the rim's angle the other way)
  const angleOf = (shift: number) => (shift * Math.PI) / 6
  let angle = 0
  let playing: { from: number; to: number; start: number; done: () => void } | null = null
  const set = (a: number) => {
    angle = a
    turner.rotation.y = a
  }

  const api: ShiPanProps = {
    kind: 'shipan',
    frame: { width: 6.8, depth: 6.6, z: 0.4 },
    mount(c) {
      ctx = c
      c.scene.add(group)
      void c.fontReady.then(() => {
        if (gone) return
        paint()
        ctx?.requestFrame()
      })
    },
    tick(t) {
      if (!playing) return false
      const u = Math.min(1, (t - playing.start) / TURN_SECONDS)
      const k = u < 0.5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2
      set(playing.from + (playing.to - playing.from) * k)
      if (u >= 1) {
        const p = playing
        playing = null
        p.done()
      }
      return true
    },
    cut() {
      if (!playing) return
      const p = playing
      playing = null
      set(p.to)
      p.done()
    },
    reset() {
      api.cut()
      set(0)
      ctx?.requestFrame()
    },
    turn(shift) {
      api.cut()
      // a full turn and a bit, so the 起課 is seen even when the 天盤 is already near its place
      const to = angleOf(shift) + Math.PI * 2
      if (!ctx || ctx.still()) {
        api.settle(shift)
        return new Promise((r) => setTimeout(r, 300))
      }
      const c = ctx
      return new Promise<void>((done) => {
        playing = { from: angle % (Math.PI * 2), to, start: c.now(), done }
        c.requestFrame()
      })
    },
    settle(shift) {
      api.cut()
      set(angleOf(shift))
      ctx?.requestFrame()
    },
    unmount() {
      api.cut()
      gone = true
      ctx?.scene.remove(group)
      ctx = null
      for (const g of [boardGeo, discGeo, discTopGeo]) g.dispose()
      for (const m of [boardMat, discSide, discTopMat]) m.dispose()
      for (const m of maps) m.dispose()
    },
  }
  return api
}
