import { readFileSync, readdirSync } from 'node:fs'
import { STLLoader } from 'three/addons/loaders/STLLoader.js'
import { TEETH } from '../src/train.js'

const DIR = new URL('../assets/gears/', import.meta.url)

/** Reads one STL, centers it, turns its axis from Y to Z, and measures what the train math needs. */
export function loadGear(name) {
  const file = readdirSync(DIR).find((f) => f.startsWith(name + '-'))
  const buf = readFileSync(new URL(file, DIR))
  const geometry = new STLLoader().parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length))
  geometry.rotateX(Math.PI / 2).center()
  const p = geometry.attributes.position
  const r = Array.from({ length: p.count }, (_, i) => Math.hypot(p.getX(i), p.getY(i)))
  const radius = r.reduce((a, b) => Math.max(a, b))
  const bore = r.reduce((a, b) => Math.min(a, b))
  // average direction of the tooth tips, folded onto one tooth pitch
  let sin = 0, cos = 0
  r.forEach((ri, i) => {
    if (ri < radius - 0.25) return
    const a = Math.atan2(p.getY(i), p.getX(i)) * TEETH[name]
    sin += Math.sin(a)
    cos += Math.cos(a)
  })
  geometry.computeBoundingBox()
  return { geometry, radius, bore, width: geometry.boundingBox.max.z * 2, phase: Math.atan2(sin, cos) / TEETH[name] }
}
