// The table is the stage; each way of asking brings its own props onto the felt (RFC-oracle-lab
// §3.2): the 周易 coins, the 梅花 rods and hexagram bars, later the 小六壬 board and the 六壬 式盘.
// The stage owns the renderer, the room, the camera and the frame loop; a set of props owns its
// meshes and animations. Like the stage, props know nothing of React or settings.
import type { Scene } from 'three'

export interface StageContext {
  scene: Scene
  /** Reduced motion: nothing is played, things are simply put down */
  reducedMotion: boolean
  /** Nothing should be played now (reduced motion, the page covered or the tab hidden) */
  still(): boolean
  /** Seconds, the clock the frame loop passes to tick() */
  now(): number
  /** Something changed: draw a frame (and keep drawing while tick() says it moves) */
  requestFrame(): void
  /** Resolves once the inscription font has loaded (or been given up on) */
  fontReady: Promise<void>
}

export interface TableProps {
  /** Which set this is, for the page's checks */
  readonly kind: string
  /** The part of the felt the props use (width along x, depth along z, centred at z), when it is
   *  wider or deeper than the coins': on a tall screen the camera steps back to show all of it
   *  between the page's header and its lower panel. Left out, the camera is as for the coins */
  readonly frame?: { width: number; depth: number; z: number }
  mount(ctx: StageContext): void
  /** Advance what is in play; true while anything still moves */
  tick(t: number): boolean
  /** Finish at once whatever is in play (the page covered, a new act, a reset) */
  cut(): void
  /** Back as they lay when first put down */
  reset(): void
  /** Take everything off the felt and free geometry, materials and textures */
  unmount(): void
}
