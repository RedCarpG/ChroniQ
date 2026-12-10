// The Milky Way from a map of the real sky: NASA's Deep Star Maps 2020 (the Milky Way background,
// drawn from Gaia DR2 without the bright Hipparcos and Tycho stars; src/assets/sky/README.md),
// wrapped on the sky by WebGL 2 for the 天象 page's map and its 穹顶 view, and laid behind the 太阳系. Each pixel of the view is
// turned back into a direction among the stars (J2000) and looks up the map there, so the dust
// lanes and star clouds are the real ones, as fine as the map. Drawn into an offscreen canvas that
// the 2D drawing then lays over its sky (drawImage); without WebGL 2, or until the map has loaded,
// `milkyWayMap` gives null and the views keep their own drawn Milky Way.
import mapUrl from '../assets/sky/milkyway_2020_4k.jpg'
import { galacticToEquatorial } from '../lib/galaxy'

/** How a pixel of the view turns into a direction */
export type MapProjection =
  /** The map: azimuthal, the zenith (or with flip −1 the nadir) at centre, k px a degree, east left;
   *  `horizon` the turn from J2000 to the horizon frame (lib/sky.ts horizonMatrix) */
  | { kind: 'flat'; cx: number; cy: number; k: number; flip: 1 | -1; radius: number; horizon: number[][] }
  /** The 穹顶 view: stereographic about the camera's forward axis, its axes given in J2000 */
  | { kind: 'dome'; cx: number; cy: number; scale: number; r: number[]; u: number[]; f: number[] }
  /** The 太阳系's backdrop: galactic longitude and latitude laid flat (l growing to the left), `scale`
   *  px a degree, `centreL` at (cx, cy), turned by `tilt` radians */
  | { kind: 'galactic'; cx: number; cy: number; scale: number; centreL: number; tilt: number }

export interface MapLook {
  /** Overall strength (the Milky Way's light: moon, light pollution, twilight), 0–1 */
  strength: number
  /** The map's linear light taken as black, and as white */
  black: number
  white: number
  /** The curve above black (below 1 lifts the faint light) */
  gamma: number
  /** How much of the map's colour is kept (1 all of it) */
  saturation: number
  /** Holds the bright star clouds back (x / (1 + shoulder·x) above black), leaving the faint light as it is */
  shoulder: number
}

/** How the map is shown under the 穹顶: the sky between the stars dark, the band's colour softened,
 *  the bright star clouds of Sagittarius held back so they do not blaze */
export const MAP_LOOK: Omit<MapLook, 'strength'> = { black: 0.022, white: 0.75, gamma: 0.62, saturation: 0.5, shoulder: 1.2 }
/** On the flat chart and behind the 太阳系, where the stars, names and planets come first: greyer,
 *  and with `QUIET` times the light */
export const CHART_LOOK: Omit<MapLook, 'strength'> = { ...MAP_LOOK, saturation: 0.45 }
export const QUIET = 0.75

const VERTEX = `#version 300 es
in vec2 at;
void main() { gl_Position = vec4(at, 0.0, 1.0); }`

const FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D map;
uniform int kind;
uniform vec2 size;
uniform float dpr;
uniform vec2 centre;
uniform float k;
uniform float flip;
uniform float radius;
uniform mat3 toJ2000;
uniform float scale;
uniform float centreL;
uniform vec2 tilt;
uniform vec3 camR;
uniform vec3 camU;
uniform vec3 camF;
uniform float strength;
uniform float black;
uniform float white;
uniform float gamma;
uniform float saturation;
uniform float shoulder;
out vec4 colour;
const float PI = 3.14159265;
void main() {
  // The pixel in CSS pixels, y down, as the 2D drawing measures
  vec2 p = vec2(gl_FragCoord.x, size.y * dpr - gl_FragCoord.y) / dpr;
  vec3 v;
  if (kind == 0) {
    vec2 d = p - centre;
    float r = length(d);
    float up = 90.0 - r / k;
    if (r > radius || up < 0.0) { colour = vec4(0.0); return; }
    float alt = radians(flip * up);
    float az = atan(-d.x * flip, -d.y);
    v = toJ2000 * vec3(cos(alt) * sin(az), cos(alt) * cos(az), sin(alt));
  } else if (kind == 2) {
    vec2 d = p - centre;
    vec2 g = vec2(d.x * tilt.x + d.y * tilt.y, -d.x * tilt.y + d.y * tilt.x);
    float l = radians(centreL - g.x / scale);
    float b = radians(-g.y / scale);
    v = toJ2000 * vec3(cos(b) * cos(l), cos(b) * sin(l), sin(b));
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
  vec3 x = clamp((light - black) / (white - black), 0.0, 1.0);
  vec3 t = pow(x / (1.0 + shoulder * x), vec3(gamma));
  float grey = dot(t, vec3(0.2126, 0.7152, 0.0722));
  t = mix(vec3(grey), t, saturation) * strength;
  // Premultiplied: as opaque as it is bright, so it lays over the sky like light
  colour = vec4(t, max(t.r, max(t.g, t.b)));
}`

const RAD = Math.PI / 180
const GALACTIC_AXES = [[0, 0], [90, 0], [0, 90]].flatMap(([l, b]) => {
  const [ra, dec] = galacticToEquatorial(l, b)
  return [Math.cos(dec * RAD) * Math.cos(ra * RAD), Math.cos(dec * RAD) * Math.sin(ra * RAD), Math.sin(dec * RAD)]
})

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
  const names = ['map', 'kind', 'size', 'dpr', 'centre', 'k', 'flip', 'radius', 'toJ2000', 'scale', 'centreL', 'tilt', 'camR', 'camU', 'camF', 'strength', 'black', 'white', 'gamma', 'saturation', 'shoulder']
  const uniforms = Object.fromEntries(names.map((n) => [n, gl.getUniformLocation(program, n)]))
  return { canvas, gl, program, texture: null, uniforms }
}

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
  } else if (projection.kind === 'galactic') {
    gl.uniform1i(u.kind, 2)
    gl.uniform1f(u.scale, projection.scale)
    gl.uniform1f(u.centreL, projection.centreL)
    gl.uniform2f(u.tilt, Math.cos(projection.tilt), Math.sin(projection.tilt))
    // Its columns: the galactic axes (l 0°, l 90°, the north galactic pole) as J2000 directions
    gl.uniformMatrix3fv(u.toJ2000, false, GALACTIC_AXES)
  } else {
    gl.uniform1i(u.kind, 1)
    gl.uniform1f(u.scale, projection.scale)
    gl.uniform3fv(u.camR, projection.r)
    gl.uniform3fv(u.camU, projection.u)
    gl.uniform3fv(u.camF, projection.f)
  }
  gl.uniform1f(u.strength, look.strength)
  gl.uniform1f(u.black, look.black)
  gl.uniform1f(u.white, look.white)
  gl.uniform1f(u.gamma, look.gamma)
  gl.uniform1f(u.saturation, look.saturation)
  gl.uniform1f(u.shoulder, look.shoulder)
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
  return canvas
}
