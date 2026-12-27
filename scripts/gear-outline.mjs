// Cuts assets/gears/N9-gear-45t.stl through the middle and writes its real shape to src/gear-shape.json, in mm around the shaft.
import fs from 'node:fs'
const b = fs.readFileSync('assets/gears/N9-gear-45t.stl'), n = b.readUInt32LE(80), tris = []
if (b.length !== 84 + n * 50) throw new Error('not a binary STL')
for (let i = 0; i < n; i++) tris.push([0, 1, 2].map((v) => [0, 1, 2].map((c) => b.readFloatLE(84 + i * 50 + 12 + v * 12 + c * 4))))
const lo = [0, 1, 2].map((c) => tris.flat().reduce((m, v) => Math.min(m, v[c]), 1e9)), hi = [0, 1, 2].map((c) => tris.flat().reduce((m, v) => Math.max(m, v[c]), -1e9))
const size = hi.map((h, c) => h - lo[c]), axis = size.indexOf(Math.min(...size)), [U, V] = [0, 1, 2].filter((c) => c !== axis)
const cut = lo[axis] + size[axis] * 0.5013, mid = [(lo[U] + hi[U]) / 2, (lo[V] + hi[V]) / 2], key = (p) => p.map((q) => q.toFixed(2)).join(' ')
const next = new Map(), at = new Map()
for (const t of tris) {
  const ends = []
  for (let k = 0; k < 3; k++) {
    const p = t[k], q = t[(k + 1) % 3]
    if (p[axis] < cut === q[axis] < cut) continue
    const s = (cut - p[axis]) / (q[axis] - p[axis])
    ends.push([p[U] + s * (q[U] - p[U]) - mid[0], p[V] + s * (q[V] - p[V]) - mid[1]])
  }
  if (ends.length < 2 || key(ends[0]) === key(ends[1])) continue
  for (const [p, q] of [ends, [...ends].reverse()]) { at.set(key(p), p); next.set(key(p), [...(next.get(key(p)) ?? []), key(q)]) }
}
const loops = []
while (next.size) {
  const loop = []
  let k = next.keys().next().value
  while (k) { loop.push(at.get(k)); const to = next.get(k); next.delete(k); k = to.find((q) => next.has(q)) }
  if (loop.length > 5) loops.push(loop)
}
const reach = (l) => l.map((p) => Math.hypot(...p))
loops.sort((p, q) => Math.max(...reach(q)) - Math.max(...reach(p)))
console.error(loops.length, 'loops, outer', Math.max(...reach(loops[0])).toFixed(2), Math.min(...reach(loops[0])).toFixed(2))
const others = loops.slice(1).map((l) => { const c = [0, 1].map((i) => (Math.min(...l.map((p) => p[i])) + Math.max(...l.map((p) => p[i]))) / 2); return { c: c.map((v) => +v.toFixed(2)), r: +Math.max(...l.map((p) => Math.hypot(p[0] - c[0], p[1] - c[1]))).toFixed(2) } })
const TEETH = 45, STEPS = 32
const [bore, ...holes] = others.sort((a, b) => Math.hypot(...a.c) - Math.hypot(...b.c))
// the keyway makes the bore lopsided, so the bolt circle marks the middle
const hub = [0, 1].map((i) => holes.reduce((sum, h) => sum + h.c[i], 0) / holes.length)
const rim = loops[0].map(([x, y]) => [x - hub[0], y - hub[1]])
const radius = (angle) => { // how far the rim is from the shaft in one direction
  const [c, s] = [Math.cos(angle), Math.sin(angle)]
  let far = 0
  rim.forEach((p, i) => {
    const q = rim[(i + 1) % rim.length], a = p[1] * c - p[0] * s, b = q[1] * c - q[0] * s
    if (a > 0 === b > 0) return
    const t = a / (a - b)
    far = Math.max(far, (p[0] + t * (q[0] - p[0])) * c + (p[1] + t * (q[1] - p[1])) * s)
  })
  return +far.toFixed(2)
}
const shape = {
  teeth: TEETH,
  tooth: Array.from({ length: STEPS }, (_, i) => radius((i / STEPS) * 2 * Math.PI / TEETH)),
  holes: [{ c: hub, r: bore.r }, ...holes].map(({ c, r }) => [c[0] - hub[0], c[1] - hub[1], r].map((n) => +n.toFixed(2))),
}
fs.writeFileSync('src/gear-shape.json', JSON.stringify(shape) + '\n')
console.log(shape)
