// Fills the shipped models with 1 mm cubes and plays the pull-apart, looking for solid passing through solid.
import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { MeshoptDecoder } from 'meshoptimizer'
import { Matrix4, Quaternion, Vector3 } from 'three'
import { plan, planGearbox, planTool, pose } from '../src/apart.js'

const HARDWARE = /Washer|Screw|Nut|bolt|locknut|screw/

async function load(name, plan, grow = 1) {
  await MeshoptDecoder.ready
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
  const doc = await io.read(fileURLToPath(new URL(`../public/${name}.glb`, import.meta.url)))
  const parts = doc.getRoot().listScenes()[0].listChildren().map((outer) => {
    const inner = outer.listChildren()[0], prim = inner.getMesh().listPrimitives()[0]
    const position = prim.getAttribute('POSITION'), index = prim.getIndices(), world = new Matrix4().fromArray(inner.getWorldMatrix())
    const points = [], lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]
    for (let i = 0; i < index.getCount(); i++) {
      const v = new Vector3().fromArray(position.getElement(index.getScalar(i), [])).applyMatrix4(world).multiplyScalar(grow).toArray()
      v.forEach((n, c) => { lo[c] = Math.min(lo[c], n); hi[c] = Math.max(hi[c], n) })
      points.push(v)
    }
    return { name: outer.getName(), origin: outer.getTranslation().map((n) => n * grow), lo, hi, ...fill(points, lo, hi) }
  })
  const min = [0, 1, 2].map((c) => Math.min(...parts.map((q) => q.lo[c]))), max = [0, 1, 2].map((c) => Math.max(...parts.map((q) => q.hi[c])))
  for (const q of parts) {
    const [x, y, z] = [0, 1, 2].map((c) => (q.lo[c] + q.hi[c] - min[c] - max[c]) / 2)
    q.plan = plan(q.name, q.origin[2] / grow, { x: x / grow, y: y / grow, z: z / grow }) // plans work in real millimetres
  }
  return parts
}

/** Cubes inside the surface, minus the outermost layer so that parts resting on each other don't count. */
function fill(v, lo, hi) {
  const o = lo.map((n) => n - 1), [X, Y, Z] = lo.map((n, c) => Math.ceil(hi[c] - n) + 2)
  const hits = Array.from({ length: X * Y }, () => [])
  for (let i = 0; i < v.length; i += 3) {
    const [a, b, c] = [v[i], v[i + 1], v[i + 2]].map((q) => q.map((n, k) => n - o[k]))
    const d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
    if (Math.abs(d) < 1e-9) continue
    for (let x = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]) - 1)); x <= Math.min(X - 1, Math.max(a[0], b[0], c[0])); x++) {
      for (let y = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]) - 1)); y <= Math.min(Y - 1, Math.max(a[1], b[1], c[1])); y++) {
        const px = x + 0.500137, py = y + 0.500233 // off the grid, so rays miss shared edges
        const s = ((px - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (py - a[1])) / d
        const t = ((b[0] - a[0]) * (py - a[1]) - (px - a[0]) * (b[1] - a[1])) / d
        if (s >= 0 && t >= 0 && s + t <= 1) hits[x * Y + y].push(a[2] + s * (b[2] - a[2]) + t * (c[2] - a[2]))
      }
    }
  }
  const full = new Uint8Array(X * Y * Z), core = new Uint8Array(X * Y * Z), cubes = []
  hits.forEach((h, i) => {
    h.sort((p, q) => p - q)
    for (let k = 0; k + 1 < h.length; k += 2) for (let z = Math.ceil(h[k] - 0.5); z + 0.5 < h[k + 1]; z++) full[i * Z + z] = 1
  })
  for (let x = 1; x < X - 1; x++) for (let y = 1; y < Y - 1; y++) for (let z = 1; z < Z - 1; z++) {
    const i = (x * Y + y) * Z + z
    if (![0, 1, -1, Z, -Z, Y * Z, -Y * Z].every((step) => full[i + step])) continue
    core[i] = 1
    cubes.push([x + 0.5 + o[0], y + 0.5 + o[1], z + 0.5 + o[2]])
  }
  return { o, dims: [X, Y, Z], core, cubes }
}

function shared(a, b, poseA, poseB) {
  if (a.cubes.length > b.cubes.length) [a, b, poseA, poseB] = [b, a, poseB, poseA]
  const pad = (q) => (q.plan.bolt ? 12 : 0) // turning wings reach outside the resting box
  for (let c = 0; c < 3; c++) {
    if (a.lo[c] + poseA.offset[c] - pad(a) >= b.hi[c] + poseB.offset[c] + pad(b)) return 0
    if (a.hi[c] + poseA.offset[c] + pad(a) <= b.lo[c] + poseB.offset[c] - pad(b)) return 0
  }
  const turn = (q, angle, sign) => new Quaternion().setFromAxisAngle(new Vector3(...(q.plan.bolt?.axis ?? [0, 0, 1])), angle * sign)
  const spinA = turn(a, poseA.angle, 1), spinB = turn(b, poseB.angle, -1), v = new Vector3(), [X, Y, Z] = b.dims
  let count = 0
  for (const cube of a.cubes) {
    v.set(...cube)
    if (poseA.angle) v.sub(new Vector3(...a.origin)).applyQuaternion(spinA).add(new Vector3(...a.origin))
    v.set(v.x + poseA.offset[0] - poseB.offset[0], v.y + poseA.offset[1] - poseB.offset[1], v.z + poseA.offset[2] - poseB.offset[2])
    if (poseB.angle) v.sub(new Vector3(...b.origin)).applyQuaternion(spinB).add(new Vector3(...b.origin))
    const x = Math.floor(v.x - b.o[0]), y = Math.floor(v.y - b.o[1]), z = Math.floor(v.z - b.o[2])
    if (x >= 0 && y >= 0 && z >= 0 && x < X && y < Y && z < Z && b.core[(x * Y + y) * Z + z]) count++
  }
  return count
}

for (const [name, raise] of [['guillotine-v1', 13], ['guillotine-v2', 0]]) {
  test(`${name}: nothing passes through anything while it comes apart`, async () => {
    const parts = await load(name, plan), bolted = parts.some((q) => q.plan.bolt), clashes = {}
    for (const drop of [0, 64, 128]) { // backplates at the top, middle and bottom of their slots
      const rest = new Map()
      for (let step = 0; step <= 60; step++) {
        const poses = parts.map((q) => {
          const now = pose(q.plan, step / 60, bolted)
          if (q.plan.slides) now.offset[2] += raise - drop
          return now
        })
        for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) {
          if (HARDWARE.test(parts[i].name) && HARDWARE.test(parts[j].name)) continue // threads mesh by design
          const count = shared(parts[i], parts[j], poses[i], poses[j]), pair = `${i} ${j}`
          if (step === 0) rest.set(pair, count) // the CAD file itself has a few tight fits
          if (count > rest.get(pair) + 10) {
            const key = `${parts[i].name} / ${parts[j].name}, drop ${drop}`
            const seen = (clashes[key] ??= { from: step / 60, to: 0, worst: 0 })
            seen.to = step / 60
            seen.worst = Math.max(seen.worst, count - rest.get(pair))
          }
        }
      }
    }
    assert.deepEqual(clashes, {})
  })
}

test('fasteners turn the way right-hand threads do', () => {
  const nut = plan('Stainless Steel Wing Nut', 187, { x: 1, y: 176, z: 0 }), screw = plan('Screws', 187, { x: 1, y: 165, z: 0 })
  assert.ok(pose(nut, 0.2, true).offset[1] > 0 && pose(nut, 0.2, true).angle > 0)
  assert.ok(pose(screw, 0.4, true).offset[1] < 0 && pose(screw, 0.4, true).angle < 0)
})

// GROW sets the cube size: 4 is quarter-millimetre cubes for the small tool, 0.7 is coarser ones for the long arm
for (const [name, plan, GROW, fits] of [['multitool', planTool, 4, true], ['gearbox', planGearbox, 0.7, false]]) {
  test(`${name}: nothing passes through anything while it comes apart`, async () => {
    const parts = await load(name, plan, GROW), rest = new Map(), clashes = {}
    for (let step = 0; step <= 60; step++) {
      const poses = parts.map((q) => {
        const { offset, angle } = pose(q.plan, step / 60, true)
        return { offset: offset.map((n) => n * GROW), angle }
      })
      for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) {
        if (HARDWARE.test(parts[i].name) && HARDWARE.test(parts[j].name)) continue
        const count = shared(parts[i], parts[j], poses[i], poses[j]), pair = `${i} ${j}`
        if (step === 0) rest.set(pair, fits ? 0 : count) // the gearbox CAD has press fits
        if (count > rest.get(pair) + 10) {
          const seen = (clashes[`${parts[i].name} / ${parts[j].name}`] ??= { from: step / 60, to: 0, worst: 0 })
          seen.to = step / 60
          seen.worst = Math.max(seen.worst, count - rest.get(pair))
        }
      }
    }
    assert.deepEqual(clashes, {})
  })
}
