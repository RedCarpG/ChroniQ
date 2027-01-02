// The Milky Way from a map of the real sky: NASA's Deep Star Maps 2020 (the Milky Way background,
// drawn from Gaia DR2 without the bright Hipparcos and Tycho stars; src/assets/sky/README.md),
// wrapped on the sky by WebGL 2 for the 天象 page's map and its 穹顶 view, and behind every night page
// (galaxyPaint). Each pixel of the view is
// turned back into a direction among the stars (J2000) and looks up the map there, so the dust
// lanes and star clouds are the real ones, as fine as the map. Drawn into an offscreen canvas that
// the 2D drawing then lays over its sky (drawImage); without WebGL 2, or until the map has loaded,
// `milkyWayMap` gives null and the views keep their own drawn Milky Way.
import mapUrl from '../assets/sky/milkyway_2020_4k.jpg'

/** How a pixel of the view turns into a direction */
export type MapProjection =
  /** The map: azimuthal, the zenith (or with flip −1 the nadir) at centre, k px a degree, east left;
   *  `horizon` the turn from J2000 to the horizon frame (lib/sky.ts horizonMatrix) */
  | { kind: 'flat'; cx: number; cy: number; k: number; flip: 1 | -1; radius: number; horizon: number[][] }
  /** The 穹顶 view and the pages' backdrops: stereographic about the camera's forward axis, its axes given in J2000 */
  | { kind: 'dome'; cx: number; cy: number; scale: number; r: number[]; u: number[]; f: number[] }

export interface MapLook {
  /** The Milky Way's light (moon, light pollution, twilight, how far it stands back), 0–1 and a little over */
  strength: number
}

/** On the flat chart, where the stars, names and planets come first: a little less light */
export const QUIET = 0.85

const VERTEX = `#version 300 es
in vec2 at;
void main() { gl_Position = vec4(at, 0.0, 1.0); }`

const FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D map;
uniform sampler2D soft;
uniform int kind;
uniform vec2 size;
uniform float dpr;
uniform vec2 centre;
uniform float k;
uniform float flip;
uniform float radius;
uniform mat3 toJ2000;
uniform float scale;
uniform vec3 camR;
uniform vec3 camU;
uniform vec3 camF;
uniform float strength;
out vec4 colour;
const float PI = 3.14159265;
// How bright the map's light shows: the faint sky between the stars black, the bright clouds held back
float lit(vec3 light) {
  float b = max(0.0, (dot(light, vec3(1.0 / 3.0)) - 0.012) / 0.5);
  return pow(b / (1.0 + 1.1 * b), 0.72);
}
void main() {
  // The pixel in CSS pixels, y down, as the 2D drawing measures
  vec2 p = vec2(gl_FragCoord.x, size.y * dpr - gl_FragCoord.y) / dpr;
  vec3 v;
  if (kind == 0) {
    vec2 d = p - centre;
    float r = length(d);
    float up = 90.0 - r / k;
    // Past the horizon the map goes on into what has set; the ground drawn over it holds it back
    if (r > radius * 1.85) { colour = vec4(0.0); return; }
    float alt = radians(flip * up);
    float az = atan(-d.x * flip, -d.y);
    v = toJ2000 * vec3(cos(alt) * sin(az), cos(alt) * cos(az), sin(alt));
  } else {
    vec2 q = (p - centre) / scale;
    q.y = -q.y;
    float s = dot(q, q) / 4.0;
    v = (q.x * camR + q.y * camU + (1.0 - s) * camF) / (1.0 + s);
  }
  float ra = atan(v.y, v.x);
  float dec = asin(clamp(v.z, -1.0, 1.0));
  // The map is centred on 0h, right ascension growing to the left, north up
  vec2 uv = vec2(fract(0.5 - ra / (2.0 * PI)), 0.5 - dec / PI);
  // Its seam (12h) would pick the smallest mipmap across one column: take the slope from a copy of
  // the coordinates whose seam is elsewhere, wherever it is the smaller
  vec2 other = vec2(fract(uv.x + 0.5), uv.y);
  vec2 dx = dFdx(uv), dy = dFdy(uv), ox = dFdx(other), oy = dFdy(other);
  if (abs(ox.x) < abs(dx.x)) dx = ox;
  if (abs(oy.x) < abs(dy.x)) dy = oy;
  vec3 c = textureGrad(map, uv, dx, dy).rgb;
  // Stored as the square root of light / 0.7 (so the faint light keeps its steps)
  vec3 light = c * c * 0.7;
  float band = lit(light);
  // The same sky seen out of focus: a soft light round the band (softLight)
  float glow = textureLod(soft, uv, 0.0).r;
  // One colouring for the whole app, as a long exposure is graded: blue-violet where the light is
  // faint, violet in the band, gold only in the brightest star clouds; the map's own hues kept in part
  float tone = clamp(band * 1.35, 0.0, 1.0);
  vec3 tint = mix(vec3(0.22, 0.25, 0.68), vec3(0.48, 0.42, 0.88), clamp(tone * 2.2, 0.0, 1.0));
  tint = mix(tint, vec3(1.10, 0.82, 0.50), clamp(tone * 1.9 - 0.51, 0.0, 1.0));
  vec3 hue = pow(light / (dot(light, vec3(1.0 / 3.0)) + 1e-4), vec3(1.25));
  vec3 sky = band * tint * (0.45 + 0.55 * hue) * 1.25 + glow * vec3(0.058, 0.052, 0.149);
  sky = pow(1.0 - exp(-1.35 * sky * strength), vec3(0.78));
  // Premultiplied: as opaque as it is bright, so it lays over the sky like light
  colour = vec4(sky, max(sky.r, max(sky.g, sky.b)));
}`

interface State {
  canvas: HTMLCanvasElement
  gl: WebGL2RenderingContext
  program: WebGLProgram
  texture: WebGLTexture | null
  uniforms: Record<string, WebGLUniformLocation | null>
}
let state: State | null | undefined
let loading = false
const waiting = new Set<() => void>()

function setUp(): State | null {
  const canvas = document.createElement('canvas')
  const gl = canvas.getContext('webgl2', { premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: true })
  // The map is 4096 wide; WebGL 2 only promises 2048
  if (!gl || gl.getParameter(gl.MAX_TEXTURE_SIZE) < 4096) return null
  // Phones drop a background page's GPU context: start again from scratch on the next draw
  canvas.addEventListener('webglcontextlost', () => {
    state = undefined
    loading = false
  })
  const shader = (type: number, source: string) => {
    const s = gl.createShader(type)!
    gl.shaderSource(s, source)
    gl.compileShader(s)
    return s
  }
  const program = gl.createProgram()!
  gl.attachShader(program, shader(gl.VERTEX_SHADER, VERTEX))
  gl.attachShader(program, shader(gl.FRAGMENT_SHADER, FRAGMENT))
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null
  gl.useProgram(program)
  const buffer = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
  const at = gl.getAttribLocation(program, 'at')
  gl.enableVertexAttribArray(at)
  gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0)
  const names = ['map', 'soft', 'kind', 'size', 'dpr', 'centre', 'k', 'flip', 'radius', 'toJ2000', 'scale', 'camR', 'camU', 'camF', 'strength']
  const uniforms = Object.fromEntries(names.map((n) => [n, gl.getUniformLocation(program, n)]))
  return { canvas, gl, program, texture: null, uniforms }
}

/** The map out of focus, worked out once when it loads rather than for every pixel of every frame (a phone
 *  turning under the dome draws it each time): its light as the shader's lit() has it, from a copy 128
 *  pixels wide, averaged over a ring round each point */
function softLight(image: HTMLImageElement): Uint8Array | null {
  const [w, h] = [128, 64]
  const small = document.createElement('canvas')
  small.width = w
  small.height = h
  const ctx = small.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(image, 0, 0, w, h)
  const data = ctx.getImageData(0, 0, w, h).data
  const light = new Float32Array(w * h)
  for (let i = 0; i < light.length; i++) {
    const [r, g, b] = [data[i * 4] / 255, data[i * 4 + 1] / 255, data[i * 4 + 2] / 255]
    const x = Math.max(0, (((r * r + g * g + b * b) * 0.7) / 3 - 0.012) / 0.5)
    light[i] = (x / (1 + 1.1 * x)) ** 0.72
  }
  const at = (x: number, y: number) => light[Math.min(h - 1, Math.max(0, y)) * w + ((x + w) % w)]
  const between = (x: number, y: number) => {
    const [x0, y0] = [Math.floor(x), Math.floor(y)]
    const [fx, fy] = [x - x0, y - y0]
    return (at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx) * (1 - fy) + (at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx) * fy
  }
  const out = new Uint8Array(SOFT_W * SOFT_H)
  for (let y = 0; y < SOFT_H; y++)
    for (let x = 0; x < SOFT_W; x++) {
      let sum = 0
      for (let i = 0; i < 8; i++) {
        const [a, far] = [(i * Math.PI) / 4, i % 2 ? 1.7 : 0.9]
        sum += between(((x + 0.5) * w) / SOFT_W - 0.5 + Math.cos(a) * far, ((y + 0.5) * h) / SOFT_H - 0.5 + Math.sin(a) * far)
      }
      out[y * SOFT_W + x] = Math.round((sum / 8) * 255)
    }
  return out
}
const SOFT_W = 256
const SOFT_H = 128

/** Starts loading the map (once); `ready` is called when it can be drawn */
function load(s: State, ready: () => void) {
  waiting.add(ready)
  if (loading) return
  loading = true
  const image = new Image()
  image.decoding = 'async'
  image.onload = () => {
    const { gl } = s
    const texture = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image)
    gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, SOFT_W, SOFT_H, 0, gl.RED, gl.UNSIGNED_BYTE, softLight(image))
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.activeTexture(gl.TEXTURE0)
    s.texture = texture
    for (const f of waiting) f()
    waiting.clear()
  }
  // Offline without it, the drawn Milky Way stays
  image.onerror = () => waiting.clear()
  image.src = mapUrl
}

/**
 * The Milky Way for a view `width` × `height` CSS pixels at `dpr`, as a canvas to draw over the sky,
 * or null (no WebGL 2, or the map still loading: `ready` is called once it can be drawn).
 */
export function milkyWayMap(width: number, height: number, dpr: number, projection: MapProjection, look: MapLook, ready: () => void): HTMLCanvasElement | null {
  if (state === undefined) state = typeof document === 'undefined' ? null : setUp()
  const s = state
  if (!s) return null
  if (!s.texture) {
    load(s, ready)
    return null
  }
  const { gl, canvas, uniforms: u } = s
  if (gl.isContextLost()) return null
  const [pw, ph] = [Math.max(1, Math.round(width * dpr)), Math.max(1, Math.round(height * dpr))]
  if (canvas.width !== pw || canvas.height !== ph) {
    canvas.width = pw
    canvas.height = ph
  }
  gl.viewport(0, 0, pw, ph)
  gl.clearColor(0, 0, 0, 0)
  gl.clear(gl.COLOR_BUFFER_BIT)
  gl.uniform1i(u.map, 0)
  gl.uniform1i(u.soft, 1)
  gl.uniform2f(u.size, width, height)
  gl.uniform1f(u.dpr, dpr)
  gl.uniform2f(u.centre, projection.cx, projection.cy)
  if (projection.kind === 'flat') {
    gl.uniform1i(u.kind, 0)
    gl.uniform1f(u.k, projection.k)
    gl.uniform1f(u.flip, projection.flip)
    gl.uniform1f(u.radius, projection.radius)
    // Uploaded row by row, read by GLSL column by column: its transpose, horizon → J2000
    gl.uniformMatrix3fv(u.toJ2000, false, projection.horizon.flat())
  } else {
    gl.uniform1i(u.kind, 1)
    gl.uniform1f(u.scale, projection.scale)
    gl.uniform3fv(u.camR, projection.r)
    gl.uniform3fv(u.camU, projection.u)
    gl.uniform3fv(u.camF, projection.f)
  }
  gl.uniform1f(u.strength, look.strength)
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
  return canvas
}
