// assets/tools/ -> public/multitool.glb and public/plumb-bob.glb. Usage: node scripts/build-tools.mjs
// The course CAD is loose parts, so the multitool is put together here: two of the same jaw cross at the pivot,
// and an arm is screwed to the outside of each. The fasteners are not in the CAD; these are stand-ins sized to the holes.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { BufferGeometry, CylinderGeometry, ExtrudeGeometry, LatheGeometry, Matrix4, Path, Shape, Vector2 } from 'three'
import { STLLoader } from 'three/addons/loaders/STLLoader.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const IN = 25.4
const cad = JSON.parse(readFileSync('assets/tools/multitool-parts.json', 'utf8'))
const parts = {}, instances = []

/** points in mm; at: where the part's origin sits, in inches from the pivot; z is the pivot's axis */
function add(name, points, at = [0, 0, 0]) {
  parts[name] = Array.from(points)
  instances.push({ part: name, m: [1, 0, 0, 0, 1, 0, 0, 0, 1, ...at.map((v) => (v * IN) / 1000)] })
}
function apply(points, matrix) {
  const out = [], e = matrix.elements
  for (let i = 0; i < points.length; i += 3) {
    const [x, y, z] = points.slice(i, i + 3)
    for (const r of [0, 1, 2]) out.push(e[r] * x + e[r + 4] * y + e[r + 8] * z + e[r + 12])
  }
  return out
}
const inches = (geometry, matrix) => apply(Array.from(geometry.attributes.position.array), new Matrix4().makeScale(IN, IN, IN).multiply(matrix))

const upright = new Matrix4().makeRotationX(Math.PI / 2) // CAD holes for the arms run along z, the pivot along y
const flip = new Matrix4().makeRotationX(Math.PI)
const toPivot = new Matrix4().makeTranslation(1.5 * IN, 0, 0.375 * IN)
const jaw = apply(cad.Jaw, upright.clone().multiply(toPivot))
add('Jaw upper', jaw)
add('Jaw lower', apply(jaw, flip))
const LUG = 1.3125 // from the pivot to the hole at the end of a jaw
add('Arm driver', apply(cad.Arm_Slotted, upright), [LUG, -0.375, 0])
add('Arm opener', apply(apply(cad.Arm_CanOpener, upright), flip), [LUG, 0.5625, 0])

const hexagon = (flats) => new Shape(Array.from({ length: 6 }, (_, i) => new Vector2(Math.cos((i * Math.PI) / 3), Math.sin((i * Math.PI) / 3)).multiplyScalar(flats / Math.sqrt(3))))
const prism = (shape, from, to) => new ExtrudeGeometry(shape, { depth: to - from, bevelEnabled: false, curveSegments: 20 }).translate(0, 0, from)
/** A closed turned shape from [radius, z] pairs, bottom to top. */
const turned = (profile) => new LatheGeometry(profile.map(([r, z]) => new Vector2(r, z)), 28).rotateX(Math.PI / 2)
/** Shank pointing down from z = 0, with grooves near the tip that read as thread. */
function shank(radius, length, threaded, pitch) {
  const profile = [[0, -length], [radius * 0.8, -length]]
  for (let z = -length + pitch; z < -length + threaded; z += pitch) profile.push([radius, z - pitch / 2], [radius * 0.86, z])
  return turned([...profile, [radius, -length + threaded], [radius, 0], [0, 0]])
}
const joined = (...list) => mergeGeometries(list.map((g) => {
  const flat = g.index ? g.toNonIndexed() : g
  return new BufferGeometry().setAttribute('position', flat.attributes.position)
}))

const still = new Matrix4()
add('Pivot bolt', inches(joined(prism(hexagon(0.42), 0, 0.15), shank(0.12, 0.56, 0.26, 0.045)), still), [0, 0, 0.168])
const nut = hexagon(0.42)
nut.holes.push(new Path().absarc(0, 0, 0.126, 0, Math.PI * 2))
add('Pivot locknut', inches(prism(nut, -0.17, 0), still), [0, 0, -0.168])
const screw = joined(new CylinderGeometry(0.17, 0.17, 0.03, 28).rotateX(Math.PI / 2).translate(0, 0, 0.015), prism(hexagon(0.25), 0.03, 0.13), shank(0.074, 0.69, 0.32, 0.035))
add('Arm screw driver side', inches(screw, new Matrix4().makeRotationX(Math.PI / 2)), [LUG, -0.75, 0])
add('Arm screw opener side', inches(screw, new Matrix4().makeRotationX(-Math.PI / 2)), [LUG, 0.75, 0])

const folder = mkdtempSync(join(tmpdir(), 'tools-'))
function build(name, model) {
  const file = join(folder, `${name}.json`)
  writeFileSync(file, JSON.stringify(model))
  execFileSync(process.execPath, ['scripts/build-guillotine.mjs', file, name], { stdio: 'inherit' })
}
build('multitool', { parts, instances })
const bob = new STLLoader().parse(new Uint8Array(readFileSync('assets/tools/plumb_bob.stl')).buffer)
build('plumb-bob', { parts: { 'Plumb bob': Array.from(bob.attributes.position.array) }, instances: [{ part: 'Plumb bob', m: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0] }] })
