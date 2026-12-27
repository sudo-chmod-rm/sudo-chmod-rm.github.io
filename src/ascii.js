import shape from './gear-shape.json' with { type: 'json' }

const TAU = 2 * Math.PI, TIP = Math.max(...shape.tooth), ROOT = Math.min(...shape.tooth)
const HALF = 12 // half the drawn thickness in mm; the real gear is 33 thick, which would crowd out its face
const LEAN = -0.8, TILT = -0.2 // swung to the side so the teeth show, and tipped a little at the start
const LIGHT_X = -0.62, LIGHT_Y = -0.78
const VIEW = TIP * 1.12 // half the width of the drawing, in mm

/** Below zero inside the gear, above zero outside it. */
function edge(x, y, cos, sin) {
  const u = x * cos + y * sin, v = y * cos - x * sin, r = Math.sqrt(u * u + v * v)
  if (r > TIP) return r - TIP
  if (r > ROOT - 2) {
    const tooth = (Math.atan2(v, u) / TAU + 1) * shape.teeth % 1
    return r - shape.tooth[Math.floor(tooth * shape.tooth.length)]
  }
  let far = r - ROOT
  for (const [hx, hy, hole] of shape.holes) {
    const dx = u - hx, dy = v - hy, gap = hole - Math.sqrt(dx * dx + dy * dy)
    if (gap > far) far = gap
  }
  return far
}

/**
 * One picture of the gear as rows of text. `angle` turns it on its axle, `tumble` rolls its top away into the screen.
 * With `partly`, only the lower left is finished; the rest is a faint sketch.
 */
export function gearText(cols, rows, angle, tumble = 0, partly = false) {
  const cos = Math.cos(angle), sin = Math.sin(angle), lines = []
  const ct = Math.cos(TILT - tumble), st = Math.sin(TILT - tumble), cl = Math.cos(LEAN), sl = Math.sin(LEAN)
  // the line of sight, seen from the gear; the lean keeps it from ever running straight along the axle
  const dx = -ct * sl, dy = st, dz = ct * cl || 1e-9
  const flat = dx * dx + dy * dy, step = 1.3 / Math.sqrt(flat)
  for (let row = 0; row < rows; row++) {
    let line = ''
    const sy = ((row + 0.5) / rows * 2 - 1) * VIEW
    for (let col = 0; col < cols; col++) {
      const sx = ((col + 0.5) / cols * 2 - 1) * VIEW
      const px = cl * sx + st * sl * sy, py = ct * sy, pz = sl * sx - st * cl * sy
      // where the line of sight enters and leaves the round blank the gear is cut from
      const b = px * dx + py * dy, inside = b * b - flat * (px * px + py * py - TIP * TIP)
      if (inside <= 0) { line += ' '; continue }
      const root = Math.sqrt(inside), z1 = (-HALF - pz) / dz, z2 = (HALF - pz) / dz
      const face = Math.min(z1, z2), rim = (-b - root) / flat
      const end = Math.min(Math.max(z1, z2), (-b + root) / flat)
      const done = !partly || sx < sy
      let mark = ' '
      for (let t = Math.max(face, rim); t <= end; t += step) {
        const x = px + dx * t, y = py + dy * t, far = edge(x, y, cos, sin)
        if (far > 0) continue
        if (t === face) mark = done ? (far > -1.4 ? '@' : '#') : far > -1.4 ? '+' : ':'
        else if (!done) mark = '.'
        else if (x * x + y * y > (ROOT - 3) ** 2) mark = x * x + y * y > (TIP - 2.5) ** 2 ? '+' : ':' // pale, so the face stands out
        else {
          const gx = edge(x + 0.7, y, cos, sin) - far, gy = edge(x, y + 0.7, cos, sin) - far
          const lit = (gx * LIGHT_X + gy * LIGHT_Y) / (Math.sqrt(gx * gx + gy * gy) || 1)
          mark = '-:::.'[Math.min(4, Math.floor((lit + 1) * 2.5))]
        }
        break
      }
      line += mark
    }
    lines.push(line)
  }
  return lines
}
