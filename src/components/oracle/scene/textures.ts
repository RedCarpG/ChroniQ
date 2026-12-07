// The table's textures, all drawn here on canvases (docs/rfc/RFC-oracle-3d.md §6): wood, the felt
// with its gold edge, a soft round glow, a puff of smoke, and the coins' two faces. Nothing to
// license; the same every time (a fixed seed), so screenshots compare.
import { CanvasTexture, SRGBColorSpace } from 'three'

/** A fixed little random sequence for the grain and the rust */
export function grain(seed = 7): () => number {
  let s = seed
  return () => (s = (s * 16807) % 2147483647) / 2147483647
}

export function canvas(w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d')
  if (g) draw(g, w, h)
  return c
}

export function texture(c: HTMLCanvasElement, colour = true): CanvasTexture {
  const t = new CanvasTexture(c)
  if (colour) t.colorSpace = SRGBColorSpace
  t.anisotropy = 4
  return t
}

export function woodCanvas(R: () => number) {
  return canvas(1024, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h)
    gr.addColorStop(0, '#2a180e')
    gr.addColorStop(0.5, '#33200f')
    gr.addColorStop(1, '#25150c')
    g.fillStyle = gr
    g.fillRect(0, 0, w, h)
    for (let i = 0; i < 420; i++) {
      const y0 = R() * h
      const a = 0.05 + R() * 0.12
      const amp = 2 + R() * 9
      const fr = 0.002 + R() * 0.006
      const ph = R() * 6
      g.strokeStyle = R() < 0.5 ? `rgba(14,7,3,${a})` : `rgba(92,58,30,${a * 0.7})`
      g.lineWidth = 0.6 + R() * 2.2
      g.beginPath()
      for (let x = 0; x <= w; x += 8) g.lineTo(x, y0 + Math.sin(x * fr + ph) * amp + Math.sin(x * fr * 3.1 + ph) * amp * 0.3)
      g.stroke()
    }
    g.fillStyle = 'rgba(120,60,30,.06)'
    g.fillRect(0, 0, w, h)
  })
}

/** The felt, edged with two fine gold lines (天书's hairline gold) */
export function feltCanvas(R: () => number) {
  return canvas(1024, 800, (g, w, h) => {
    g.fillStyle = '#251b19'
    g.fillRect(0, 0, w, h)
    const id = g.getImageData(0, 0, w, h)
    const d = id.data
    for (let i = 0; i < d.length; i += 4) {
      const n = (R() - 0.5) * 14
      d[i] += n
      d[i + 1] += n * 0.8
      d[i + 2] += n * 0.8
    }
    g.putImageData(id, 0, 0)
    const gr = g.createRadialGradient(w / 2, h / 2, 60, w / 2, h / 2, w * 0.62)
    gr.addColorStop(0, 'rgba(60,30,24,.25)')
    gr.addColorStop(1, 'rgba(0,0,0,.35)')
    g.fillStyle = gr
    g.fillRect(0, 0, w, h)
    g.strokeStyle = 'rgba(200,160,96,.55)'
    g.lineWidth = 3
    g.strokeRect(34, 34, w - 68, h - 68)
    g.strokeStyle = 'rgba(200,160,96,.28)'
    g.lineWidth = 1.5
    g.strokeRect(48, 48, w - 96, h - 96)
  })
}

export function softCanvas() {
  return canvas(128, 128, (g, w) => {
    const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2)
    gr.addColorStop(0, 'rgba(255,255,255,1)')
    gr.addColorStop(0.4, 'rgba(255,255,255,.35)')
    gr.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = gr
    g.fillRect(0, 0, w, w)
  })
}

export function smokeCanvas(R: () => number) {
  return canvas(128, 128, (g, w) => {
    for (let i = 0; i < 26; i++) {
      const x = w / 2 + (R() - 0.5) * 46
      const y = w / 2 + (R() - 0.5) * 46
      const r = 14 + R() * 30
      const gr = g.createRadialGradient(x, y, 0, x, y, r)
      gr.addColorStop(0, 'rgba(255,255,255,.18)')
      gr.addColorStop(1, 'rgba(255,255,255,0)')
      g.fillStyle = gr
      g.fillRect(0, 0, w, w)
    }
  })
}

/** The coin's inscription: a real coin's words, so never translated nor changed with the script */
export const COIN_WORDS = '開元通寶'
export const COIN_FONT = '600 96px "Noto Serif SC", "Songti SC", serif'

/** One face of a coin: the inscribed one (開元通寶) or the plain back; `bump` draws its height map */
export function coinFaceCanvas(R: () => number, inscribed: boolean, bump: boolean) {
  return canvas(512, 512, (g, w) => {
    const c = w / 2
    g.fillStyle = bump ? '#6a6a6a' : '#5a4322'
    g.fillRect(0, 0, w, w)
    if (!bump) {
      // rust and wear
      for (let i = 0; i < 260; i++) {
        const x = R() * w
        const y = R() * w
        const r = 6 + R() * 26
        const gr = g.createRadialGradient(x, y, 0, x, y, r)
        const k = R()
        gr.addColorStop(0, k < 0.3 ? 'rgba(70,96,70,.35)' : k < 0.6 ? 'rgba(40,26,12,.4)' : 'rgba(150,110,60,.25)')
        gr.addColorStop(1, 'rgba(0,0,0,0)')
        g.fillStyle = gr
        g.fillRect(0, 0, w, w)
      }
    }
    const hi = bump ? '#f0f0f0' : '#b08a4e'
    g.strokeStyle = hi
    g.lineWidth = 22
    g.beginPath()
    g.arc(c, c, 238, 0, Math.PI * 2)
    g.stroke()
    g.lineWidth = 14
    g.strokeRect(c - 54, c - 54, 108, 108)
    if (inscribed) {
      g.fillStyle = hi
      g.font = COIN_FONT
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      const [top, bottom, right, left] = [...COIN_WORDS]
      // read top, bottom, right, left (開元通寶 is read across: 開 top, 元 bottom, 通 right, 寶 left)
      g.fillText(top, c, c - 146)
      g.fillText(bottom, c, c + 150)
      g.fillText(right, c + 148, c + 4)
      g.fillText(left, c - 148, c + 4)
    }
    if (bump && 'filter' in g) {
      g.filter = 'blur(2px)'
      g.drawImage(g.canvas, 0, 0)
      g.filter = 'none'
    }
  })
}
