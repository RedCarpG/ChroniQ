// The 问事 scene (docs/rfc/RFC-oracle-3d.md §9): a low table at night, a candle, an incense burner
// and its smoke, a felt mat and three 方孔 coins, drawn with three.js. No React and no settings here:
// the page passes in what it needs (reduced motion) and calls toss / settle / showResult; the scene
// tells it only when the coins are down (each toss's promise) and when WebGL has gone (onLost).
//
// The canvas is fixed over the whole screen outside the zoomed .app (like the 观月 backdrop), so the
// display size (--ui-zoom) never scales it: its size is its own client size × devicePixelRatio, and a
// drag's pointer coordinates are used as they come (RFC §7, 显示大小).
import {
  ACESFilmicToneMapping,
  AdditiveBlending,
  BoxGeometry,
  CircleGeometry,
  Color,
  ColorManagement,
  CylinderGeometry,
  DirectionalLight,
  FogExp2,
  Group,
  HemisphereLight,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  PointLight,
  RepeatWrapping,
  Scene,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  Vector2,
  WebGLRenderer,
  DoubleSide,
  type Material,
  type Object3D,
  type Texture,
} from 'three'
import { coinPose, flipPose, planFlip, planSettle, planToss, restsAfter, startRest, MAT_Y, type FlipPlan, type Rest, type TossPlan } from '../../../lib/oracle/tossPlan'
import { coinGeometry, coinMaterials } from './coin'
import { frameGuard } from './frameGuard'
import { COIN_FONT, COIN_WORDS, feltCanvas, grain, smokeCanvas, softCanvas, texture, woodCanvas } from './textures'

export type Backs = [boolean, boolean, boolean]

export interface TableSceneOptions {
  /** prefers-reduced-motion: no toss played (the coins are simply down), no breathing camera, still flame and smoke */
  reducedMotion: boolean
  /** WebGL went away (the context was lost) */
  onLost?: () => void
}

/** Where the page's result panel lies over the scene, as a share of the canvas */
export interface SceneLayout {
  panel: 'side' | 'bottom'
  size: number
}

export interface TableScene {
  /** Resolves once the coins' faces are drawn (the inscription's font loaded, or given up on) */
  ready: Promise<void>
  /** Play a toss landing on the given faces (true: 背); resolves when the coins are down */
  toss(backs: Backs, seed: number): Promise<void>
  /** Lay the coins straight down on the given faces, no toss */
  settle(backs: Backs, seed: number): void
  /** Turn the coins over where they lie to the given faces, no toss (手里掷); resolves when they are flat */
  flip(backs: Backs, seed: number): Promise<void>
  /** Step the table aside for the result panel, or bring it back */
  showResult(on: boolean): void
  setLayout(layout: SceneLayout): void
  /** The coins back where they lay when the page opened, the table in the middle */
  reset(): void
  /** Stop drawing while the page is covered (the 解读 drawer over it); resume() draws again. Apart from
   *  the tab being hidden, which the scene watches itself */
  pause(): void
  resume(): void
  dispose(): void
}

// The prototype was made on three r128, which took colours as given (no colour management) and had
// lights fall off gently: keep its look by doing the same (three.js is used by this scene alone)
ColorManagement.enabled = false

/** Throws if WebGL cannot be had: the page then shows its HTML on a dark ground */
export function createTableScene(canvas: HTMLCanvasElement, options: TableSceneOptions): TableScene {
  const reduce = options.reducedMotion
  // 掉帧保护 (frameGuard): on a machine too slow for the table, the candle, the smoke and the breathing
  // camera stand still from that moment (calmAt, in seconds), and a frame is drawn only when something
  // moves, as with reduced motion; the toss and the camera's turns still play. The canvas is marked
  // (data-calm) for the page's checks.
  let calmAt = -1
  const guard = frameGuard()
  const coarse = typeof matchMedia === 'function' && (matchMedia('(max-width: 760px)').matches || matchMedia('(pointer: coarse)').matches)
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, coarse ? 1.5 : 1.75))
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.toneMappingExposure = 0.92
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFShadowMap

  const owned: { dispose(): void }[] = []
  const keep = <T extends { dispose(): void }>(x: T): T => (owned.push(x), x)
  const R = grain(7)
  /** Something changed that needs drawing (with reduced motion, only then is a frame drawn) */
  let dirty = true
  let disposed = false
  /** held by the page (covered), or the tab hidden: either stops the drawing */
  let held = false
  let hidden = typeof document !== 'undefined' && document.hidden
  const stopped = () => held || hidden
  let raf = 0

  const scene = new Scene()
  scene.background = new Color(0x070605)
  scene.fog = new FogExp2(0x070605, 0.034)
  const cam = new PerspectiveCamera(32, 1, 0.1, 120)

  const woodT = keep(texture(woodCanvas(R)))
  woodT.wrapS = woodT.wrapT = RepeatWrapping
  woodT.repeat.set(2, 1.4)
  const softT = keep(texture(softCanvas(), false))
  const smokeT = keep(texture(smokeCanvas(R), false))

  // a warm room for the metal to shine in
  const envScene = new Scene()
  envScene.background = new Color(0x0b0806)
  const blob = (colour: number, x: number, y: number, z: number, s: number) => {
    const m = new Mesh(keep(new SphereGeometry(s, 12, 8)), keep(new MeshBasicMaterial({ color: colour })))
    m.position.set(x, y, z)
    envScene.add(m)
  }
  blob(0xffa050, 6, 4, -4, 2.2)
  blob(0x2a3550, 6, 6, 4, 4)
  blob(0x3a2416, 0, -6, 0, 6)
  const pmrem = new PMREMGenerator(renderer)
  const env = keep(pmrem.fromScene(envScene, 0.04))
  pmrem.dispose()
  scene.environment = env.texture

  // the table and the felt
  const table = new Mesh(keep(new BoxGeometry(28, 0.7, 15)), keep(new MeshStandardMaterial({ map: woodT, roughness: 0.62, metalness: 0.05, envMapIntensity: 0.08 })))
  table.position.set(0, -0.35, -1.2)
  table.receiveShadow = true
  const mat = new Mesh(keep(new BoxGeometry(10.2, 0.04, 8)), keep(new MeshStandardMaterial({ map: keep(texture(feltCanvas(R))), roughness: 0.95, envMapIntensity: 0.03 })))
  mat.position.set(0, MAT_Y / 2, 0.2)
  mat.receiveShadow = true
  scene.add(table, mat)

  // the candle: back right on a wide screen, further back on a tall one
  const tall = canvas.clientWidth < canvas.clientHeight
  const brass = keep(new MeshStandardMaterial({ color: 0x5e4220, metalness: 0.8, roughness: 0.38, envMapIntensity: 0.35, side: DoubleSide }))
  const cx = tall ? 3.4 : 5.9
  const cz = tall ? -5.2 : -2.9
  const cyl = (rt: number, rb: number, h: number, seg: number, y: number, m: Material = brass) => {
    const c = new Mesh(keep(new CylinderGeometry(rt, rb, h, seg)), m)
    c.position.set(cx, y, cz)
    scene.add(c)
    return c
  }
  cyl(0.75, 0.9, 0.16, 32, 0.08)
  cyl(0.12, 0.2, 0.7, 16, 0.5)
  cyl(0.5, 0.25, 0.12, 24, 0.9)
  cyl(0.25, 0.27, 1.0, 24, 1.45, keep(new MeshStandardMaterial({ color: 0xb8a684, roughness: 0.75, emissive: 0x6a3a14, emissiveIntensity: 0.45, envMapIntensity: 0.1 })))
  const FY = 2.2
  const sprite = (colour: number, opacity: number, sx: number, sy: number, y: number, fog = false) => {
    const s = new Sprite(keep(new SpriteMaterial({ map: softT, color: colour, transparent: true, opacity, blending: AdditiveBlending, depthWrite: false, fog })))
    s.position.set(cx, y, cz)
    s.scale.set(sx, sy, 1)
    scene.add(s)
    return s
  }
  const flameCore = sprite(0xfff0c8, 1, 0.2, 0.48, FY)
  const flameGlow = sprite(0xff9a3a, 0.55, 1.6, 1.9, FY - 0.05)
  sprite(0xff8a30, 0.12, 7, 7, FY)
  // three r155+ lights are physical: a gentler fall-off (decay 0.75) and the power to match the
  // prototype's r128 candle (intensity 2.4 × π, falling off as (1 − d/26)²) over the felt
  const LAMP = 17.5
  const FILL = 9.5
  const DECAY = 0.75
  const lamp = new PointLight(0xffa458, LAMP, 26, DECAY)
  lamp.position.set(cx, FY + 0.3, cz)
  lamp.castShadow = true
  lamp.shadow.mapSize.set(coarse ? 512 : 1024, coarse ? 512 : 1024)
  lamp.shadow.radius = 4
  lamp.shadow.bias = -0.002
  lamp.shadow.camera.near = 0.2
  const lampFill = new PointLight(0xffa458, FILL, 26, DECAY)
  lampFill.position.copy(lamp.position)
  scene.add(lamp, lampFill, new HemisphereLight(0x3a4466, 0x120a06, 0.22))
  const moon = new DirectionalLight(0x6a78a8, 0.3)
  moon.position.set(-8, 10, 6)
  scene.add(moon)

  // the incense burner and its smoke
  const ix = tall ? -3.6 : 7.4
  const iz = tall ? -5.6 : -0.4
  const burner = new Mesh(
    keep(new LatheGeometry([[0, 0.08], [0.38, 0.1], [0.58, 0.26], [0.66, 0.46], [0.6, 0.58], [0.68, 0.64], [0.66, 0.68], [0.56, 0.62]].map(([x, y]) => new Vector2(x, y)), 40)),
    brass,
  )
  burner.position.set(ix, 0, iz)
  const legs = new Group()
  const legGeo = keep(new CylinderGeometry(0.06, 0.04, 0.14, 8))
  for (let k = 0; k < 3; k++) {
    const leg = new Mesh(legGeo, brass)
    leg.position.set(ix + Math.cos(k * 2.09) * 0.3, 0.07, iz + Math.sin(k * 2.09) * 0.3)
    legs.add(leg)
  }
  const ash = new Mesh(keep(new CircleGeometry(0.58, 24)), keep(new MeshStandardMaterial({ color: 0x3a3631, roughness: 1, envMapIntensity: 0 })))
  ash.rotation.x = -Math.PI / 2
  ash.position.set(ix, 0.6, iz)
  ash.scale.setScalar(1.02)
  const stick = new Mesh(keep(new CylinderGeometry(0.018, 0.018, 1.6, 6)), keep(new MeshStandardMaterial({ color: 0x5a2a18, roughness: 0.9 })))
  stick.position.set(ix, 1.38, iz)
  stick.rotation.z = 0.06
  const ember = new Sprite(keep(new SpriteMaterial({ map: softT, color: 0xff5a20, blending: AdditiveBlending, depthWrite: false })))
  ember.scale.set(0.14, 0.14, 1)
  ember.position.set(ix - 0.05, 2.15, iz)
  burner.castShadow = stick.castShadow = true
  scene.add(burner, legs, stick, ash, ember)
  const PUFFS = coarse ? 22 : 34
  const puffs: Sprite[] = []
  for (let i = 0; i < PUFFS; i++) {
    const s = new Sprite(keep(new SpriteMaterial({ map: smokeT, color: 0xcfc6b8, transparent: true, opacity: 0, depthWrite: false })))
    s.userData = { age: (i / PUFFS) * 7, life: 7, rot: R() * 6, spin: (R() - 0.5) * 0.3, ph: R() * 6 }
    scene.add(s)
    puffs.push(s)
  }
  // far mist and out-of-focus lights, for depth
  const mist: Mesh[] = []
  const mistGeo = keep(new PlaneGeometry(60, 14))
  for (let i = 0; i < 3; i++) {
    const mistMat = keep(new MeshBasicMaterial({ map: smokeT.clone(), color: 0x6a5a4a, transparent: true, opacity: 0.09 - i * 0.02, depthWrite: false }))
    keep(mistMat.map as Texture)
    const m = new Mesh(mistGeo, mistMat)
    m.position.set(0, 2 + i * 1.6, -10 - i * 5)
    scene.add(m)
    mist.push(m)
  }
  for (let i = 0; i < 9; i++) {
    const b = new Sprite(keep(new SpriteMaterial({ map: softT, color: i % 3 ? 0xffa050 : 0xffd08a, transparent: true, opacity: 0.05 + R() * 0.06, blending: AdditiveBlending, depthWrite: false, fog: false })))
    const sz = 2 + R() * 3.5
    b.scale.set(sz, sz, 1)
    b.position.set((R() - 0.5) * 46, 2 + R() * 9, -26 - R() * 14)
    scene.add(b)
  }

  // the three coins
  const coinGeo = keep(coinGeometry())
  let mats = coinMaterials(R)
  const coins = [0, 1, 2].map(() => {
    const m = new Mesh(coinGeo, mats)
    m.castShadow = m.receiveShadow = true
    scene.add(m)
    return m
  })
  let rests: [Rest, Rest, Rest] = startRest()
  const place = (rs: [Rest, Rest, Rest]) =>
    rs.forEach((r, i) => {
      coins[i].position.set(...r.p)
      coins[i].quaternion.set(...r.q)
    })
  place(rests)

  // the inscription waits for its font (two seconds at most)
  const fontLoad = typeof document !== 'undefined' && document.fonts ? document.fonts.load(COIN_FONT, COIN_WORDS).catch(() => undefined) : Promise.resolve()
  const ready = Promise.race([fontLoad, new Promise((r) => setTimeout(r, 2000))]).then(() => {
    if (disposed) return
    const old = mats
    mats = coinMaterials(grain(11))
    coins.forEach((c) => (c.material = mats))
    disposeMaterials(old)
    dirty = true
  })

  // a toss in play
  let playing: { plan: TossPlan; start: number; done: () => void; resolved: boolean } | null = null
  // a flip in play (手里掷)
  let flipping: { plan: FlipPlan; start: number; done: () => void } | null = null
  const now = () => performance.now() / 1000

  // the camera: breathing slowly, turned a little by a drag, stepped aside for the result
  const look = { x: 0, y: 0.2, z: 0.2 }
  let yaw = 0
  let pitch = 0
  let tyaw = 0
  let tpitch = 0
  let shift = 0
  let tshift = 0
  let layout: SceneLayout = { panel: 'side', size: 0.42 }
  let drag: { x: number; y: number; yaw: number; pitch: number } | null = null
  const onDown = (e: PointerEvent) => {
    drag = { x: e.clientX, y: e.clientY, yaw: tyaw, pitch: tpitch }
    canvas.setPointerCapture?.(e.pointerId)
  }
  const onMove = (e: PointerEvent) => {
    if (!drag) return
    tyaw = Math.max(-0.3, Math.min(0.3, drag.yaw - (e.clientX - drag.x) * 0.0035))
    tpitch = Math.max(-0.12, Math.min(0.16, drag.pitch + (e.clientY - drag.y) * 0.0025))
    dirty = true
  }
  const onUp = () => (drag = null)
  canvas.addEventListener('pointerdown', onDown)
  canvas.addEventListener('pointermove', onMove)
  canvas.addEventListener('pointerup', onUp)
  canvas.addEventListener('pointercancel', onUp)

  let W = 0
  let H = 0
  const size = () => {
    const w = canvas.clientWidth
    const h = canvas.clientHeight
    if (!w || !h || (w === W && h === H)) return
    W = w
    H = h
    renderer.setSize(W, H, false)
    cam.aspect = W / H
    cam.updateProjectionMatrix()
    dirty = true
  }
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(size) : null
  ro?.observe(canvas)
  size()

  const placeCamera = (t: number) => {
    const asp = W / H
    const ease = reduce ? 1 : 0.06
    yaw += (tyaw - yaw) * ease
    pitch += (tpitch - pitch) * ease
    shift += (tshift - shift) * (reduce ? 1 : 0.04)
    const side = layout.panel === 'side'
    const dist = 15.6 * (asp < 1 ? 1 + (1 - asp) * 1.4 : asp < 1.3 ? 1.12 : 1) * (1 + (side ? 0.16 : 0.08) * shift)
    const tb = calmAt >= 0 ? calmAt : t
    const breath = reduce ? 0 : Math.sin(tb * 0.42) * 0.16
    const sway = reduce ? 0 : Math.sin(tb * 0.23) * 0.018
    const el = 0.84 + pitch
    const az = yaw + sway
    const d = dist + breath
    cam.position.set(look.x + Math.sin(az) * Math.cos(el) * d, look.y + Math.sin(el) * d, look.z + Math.cos(az) * Math.cos(el) * d)
    cam.lookAt(look.x, look.y, look.z)
    // the table steps aside for the result panel, towards the middle of the room left (not all the
    // way: the six lines lie along the left)
    const sx = side ? shift * layout.size * 0.32 * W : 0
    const oy = (asp < 1 ? -0.06 * H : 0) + (side ? 0 : shift * layout.size * 0.5 * H)
    if (Math.abs(sx) + Math.abs(oy) > 0.01) cam.setViewOffset(W, H, sx, oy, W, H)
    else cam.clearViewOffset()
    return Math.abs(tshift - shift) > 0.001 || Math.abs(tyaw - yaw) > 0.0005 || Math.abs(tpitch - pitch) > 0.0005
  }

  let last = now()
  // with reduced motion the flame and the smoke are drawn once, still, at a moment that looks right
  const STILL = 3.2
  const frame = () => {
    raf = 0
    if (disposed || stopped()) return
    raf = requestAnimationFrame(frame)
    const t = now()
    if (!reduce && calmAt < 0 && guard(t - last)) {
      calmAt = t
      canvas.dataset.calm = ''
      dirty = true
    }
    const dt = Math.min(0.05, t - last)
    last = t
    const lively = !reduce && calmAt < 0
    let moving = lively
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
    const tf = reduce ? STILL : calmAt >= 0 ? calmAt : t
    const fl = 1 + Math.sin(tf * 7.3) * 0.04 + Math.sin(tf * 13.1 + 1) * 0.03 + Math.sin(tf * 2.1) * 0.05
    lamp.intensity = LAMP * fl
    lampFill.intensity = FILL * fl
    flameCore.scale.set(0.2 * (2 - fl), 0.5 * fl, 1)
    flameGlow.material.opacity = 0.5 * fl
    flameCore.position.x = cx + Math.sin(tf * 3.1) * 0.015
    if (lively || dirty) {
      for (const p of puffs) {
        const u = p.userData
        if (lively) {
          u.age += dt
          if (u.age > u.life) {
            u.age -= u.life
            u.ph = R() * 6
          }
        }
        const k = u.age / u.life
        p.position.set(ix - 0.06 + Math.sin(k * 4 + u.ph) * 0.25 * k + k * 0.9, 2.2 + k * 5.2, iz + Math.cos(k * 3 + u.ph) * 0.2 * k)
        const sz = 0.25 + k * 2.4
        p.scale.set(sz, sz * 1.3, 1)
        p.material.opacity = Math.min(1, k * 6) * (1 - k) * 0.42
        p.material.rotation = u.rot + k * u.spin * 6
      }
      mist.forEach((m, i) => {
        ;(m.material as MeshBasicMaterial).map!.offset.x = (tf * 0.004 * (i + 1)) % 1
        m.position.x = Math.sin(tf * 0.05 + i) * 2
      })
    }
    if (placeCamera(t)) moving = true
    if (moving || dirty) {
      renderer.render(scene, cam)
      dirty = false
    }
  }
  const start = () => {
    if (!raf && !disposed && !stopped()) {
      last = now()
      raf = requestAnimationFrame(frame)
    }
  }
  start()

  const onLost = (e: Event) => {
    e.preventDefault()
    options.onLost?.()
  }
  canvas.addEventListener('webglcontextlost', onLost)
  const onVisible = () => {
    hidden = document.hidden
    halt()
    if (!hidden) {
      dirty = true
      start()
    }
  }
  document.addEventListener('visibilitychange', onVisible)

  function disposeMaterials(ms: Material[]) {
    for (const m of ms) {
      const sm = m as MeshStandardMaterial
      sm.map?.dispose()
      sm.bumpMap?.dispose()
      m.dispose()
    }
  }

  /** Finish a toss or a flip still in play at once (a new one, a reset, the page covered) */
  const cut = () => {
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
  }
  const halt = () => {
    if (!stopped()) return
    // nothing is left half done while nothing is drawn: a toss waited on would never end
    cut()
    if (raf) cancelAnimationFrame(raf)
    raf = 0
  }

  const api: TableScene = {
    ready,
    toss(backs, seed) {
      cut()
      if (reduce || stopped()) {
        api.settle(backs, seed)
        return new Promise((r) => setTimeout(r, 300))
      }
      const plan = planToss(backs, seed, rests)
      rests = restsAfter(plan)
      return new Promise<void>((done) => {
        playing = { plan, start: now(), done, resolved: false }
        start()
      })
    },
    settle(backs, seed) {
      cut()
      rests = planSettle(backs, seed)
      place(rests)
      dirty = true
    },
    flip(backs, seed) {
      cut()
      const plan = planFlip(rests, backs, seed)
      rests = plan.to
      if (reduce || stopped() || plan.duration === 0) {
        place(rests)
        dirty = true
        return Promise.resolve()
      }
      return new Promise<void>((done) => {
        flipping = { plan, start: now(), done }
        start()
      })
    },
    showResult(on) {
      tshift = on ? 1 : 0
      dirty = true
    },
    setLayout(next) {
      layout = next
      dirty = true
    },
    reset() {
      cut()
      rests = startRest()
      place(rests)
      tshift = 0
      dirty = true
    },
    pause() {
      held = true
      halt()
    },
    resume() {
      held = false
      dirty = true
      start()
    },
    dispose() {
      if (disposed) return
      cut()
      disposed = true
      if (raf) cancelAnimationFrame(raf)
      ro?.disconnect()
      canvas.removeEventListener('pointerdown', onDown)
      canvas.removeEventListener('pointermove', onMove)
      canvas.removeEventListener('pointerup', onUp)
      canvas.removeEventListener('pointercancel', onUp)
      canvas.removeEventListener('webglcontextlost', onLost)
      document.removeEventListener('visibilitychange', onVisible)
      disposeMaterials(mats)
      for (const x of owned) x.dispose()
      scene.traverse((o: Object3D) => {
        const l = o as PointLight
        if (l.isPointLight) l.shadow.map?.dispose()
      })
      renderer.dispose()
    },
  }
  return api
}
