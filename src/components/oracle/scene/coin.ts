// A 方孔 coin: a disk with a square hole, as thick as COIN_THICK (lib/oracle/tossPlan), its two faces
// and its rim. The inscribed face (開元通寶) is the coin's +y side, the plain back its −y side, which
// is what tossPlan turns to land 字 or 背 up.
import { ExtrudeGeometry, MeshStandardMaterial, Path, Shape, type Material } from 'three'
import { COIN_RADIUS, COIN_THICK } from '../../../lib/oracle/tossPlan'
import { coinFaceCanvas, texture } from './textures'

export function coinGeometry(): ExtrudeGeometry {
  const shape = new Shape()
  shape.absarc(0, 0, COIN_RADIUS, 0, Math.PI * 2, false)
  const q = 0.19
  const hole = new Path()
  hole.moveTo(-q, -q)
  hole.lineTo(-q, q)
  hole.lineTo(q, q)
  hole.lineTo(q, -q)
  hole.lineTo(-q, -q)
  shape.holes.push(hole)
  const g = new ExtrudeGeometry(shape, { depth: COIN_THICK, bevelEnabled: false, curveSegments: 56 })
  g.translate(0, 0, -COIN_THICK / 2)
  // lying flat: the extruded front (its top lid) faces +y
  g.rotateX(-Math.PI / 2)
  // ExtrudeGeometry draws the lids as one group, the bottom lid's faces first: split them, so the
  // back (material 0), the rim (1) and the inscribed face (2) each have their own
  const lids = g.groups[0]
  const half = lids.count / 2
  const side = lids.start + lids.count
  g.clearGroups()
  g.addGroup(lids.start, half, 0)
  g.addGroup(lids.start + half, half, 2)
  g.addGroup(side, g.attributes.position.count - side, 1)
  return g
}

function faceMaterial(R: () => number, inscribed: boolean): MeshStandardMaterial {
  const map = texture(coinFaceCanvas(R, inscribed, false))
  const bump = texture(coinFaceCanvas(R, inscribed, true), false)
  for (const t of [map, bump]) {
    // the lids' UVs are the shape's own x, y (−1…1)
    t.repeat.set(0.5, 0.5)
    t.offset.set(0.5, 0.5)
  }
  return new MeshStandardMaterial({ map, bumpMap: bump, bumpScale: 1, metalness: 0.6, roughness: 0.5, envMapIntensity: 0.45 })
}

/** [back, rim, inscribed face]; call again once the font for the inscription has loaded */
export function coinMaterials(R: () => number): Material[] {
  return [
    faceMaterial(R, false),
    new MeshStandardMaterial({ color: 0x6e5028, metalness: 0.75, roughness: 0.4, envMapIntensity: 0.45 }),
    faceMaterial(R, true),
  ]
}
