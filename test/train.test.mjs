import { test } from 'node:test'
import assert from 'node:assert/strict'
import { RPM, STAGES, angles, layout } from '../src/train.js'
import { loadGear } from '../scripts/load-gear.mjs'

test('train reduces 4000 rpm by 79.3:1', () => {
  assert.equal((RPM[0] / RPM[4]).toFixed(1), '79.3')
  assert.deepEqual(RPM.map(Math.round), [4000, 1123, 399, 142, 50])
})

test('meshing teeth do not collide', () => {
  const gears = Object.fromEntries(STAGES.flatMap((s) => [s.driver, s.driven]).map((n) => [n, loadGear(n)]))
  const shafts = layout(gears)
  const face = ({ geometry: { attributes: { position: p } }, width }) => {
    const tris = []
    for (let i = 0; i < p.count; i += 3)
      if ([0, 1, 2].every((k) => p.getZ(i + k) > width / 2 - 0.01)) tris.push([0, 1, 2].map((k) => [p.getX(i + k), p.getY(i + k)]))
    return tris
  }
  const inside = (tris, x, y) => tris.some(([a, b, c]) => {
    const side = (p, q) => (q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0])
    const s = [side(a, b), side(b, c), side(c, a)]
    return s.every((v) => v >= 0) || s.every((v) => v <= 0)
  })
  const local = (shaft, angle, x, y) => {
    const dx = x - shaft.x, dy = y - shaft.y, c = Math.cos(angle), s = Math.sin(angle)
    return [dx * c + dy * s, dy * c - dx * s]
  }
  STAGES.forEach((stage, i) => {
    const A = face(gears[stage.driver]), B = face(gears[stage.driven])
    const c = Math.cos(stage.dir), s = Math.sin(stage.dir), step = 0.2
    const pitch = gears[stage.driver].radius - 2
    for (let k = 0; k < 4; k++) {
      const a = angles((k / 4) * (Math.PI / 8) * (RPM[0] / RPM[i]), gears)
      let hits = 0
      for (let u = -5; u < 5; u += step) for (let v = -9; v < 9; v += step) {
        const x = shafts[i].x + c * (pitch + u) - s * v, y = shafts[i].y + s * (pitch + u) + c * v
        if (inside(A, ...local(shafts[i], a[i], x, y)) && inside(B, ...local(shafts[i + 1], a[i + 1], x, y))) hits++
      }
      assert.ok(hits * step * step < 1, `stage ${i + 1} overlaps ${(hits * step * step).toFixed(2)} mm2`)
    }
  })
})
