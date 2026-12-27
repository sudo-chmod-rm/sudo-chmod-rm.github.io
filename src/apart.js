// How the jigs come apart. CAD axes in mm: x across, y along the rocket, z up.
// Every piece leaves the way it really can: feet drop off, the top bar lifts out of its slot, holders slide off sideways.
// test/apart.test.mjs checks the shipped models for parts passing through each other.

/** Smooth 0 to 1 as p crosses the window from a to b, with no jolt at either end. */
export const ease = (p, a, b) => {
  const t = Math.min(Math.max((p - a) / (b - a), 0), 1)
  return t * t * t * (t * (t * 6 - 15) + 10)
}

// windows of the whole sequence, 0 together to 1 apart
const BOLTS_OUT = 0.42
const RAILS = [0.42, 0.64], TOP_BAR = [0.42, 0.62], FEET = [0.42, 0.62]
const HOLDERS = [0.52, 0.72], LOW_BARS = [0.54, 0.76], SHELVES = [0.6, 0.8], PANELS = [0.7, 1]
const PANEL = 105, FOOT = 80, RAIL = 112, SHELF = 77
const THREAD = 12 // how far a wing nut travels before it is off the screw

/** How far the feet have dropped, so the ground can stay under them. */
export const footDrop = (p, bolted) => FOOT * window(p, FEET, bolted)

// a jig without bolts spends the whole time on its parts
const window = (p, [from, to], bolted) => (bolted ? ease(p, from, to) : ease(BOLTS_OUT + p * (1 - BOLTS_OUT), from, to))

/** Works out a piece's moves from its name, its origin's height in the CAD file and its middle relative to the jig's. */
export function plan(name, height, middle) {
  const x = Math.sign(middle.x), y = Math.sign(middle.y)
  const outward = [0, y * PANEL, 0, PANELS]
  const kind = /Nut/.test(name) ? 'nut' : /Screw/.test(name) ? 'screw' : /Washer/.test(name) ? 'washer' : null
  if (kind) {
    const face = Math.abs(height - 187) < 2 // through a backplate and its slot; the others clamp the rails
    const nutSide = face ? Math.abs(middle.y) > 162 : height < 306
    const reach = {
      nut: face ? 60 : 35,
      screw: face ? -92 : -50,
      washer: nutSide ? (face ? 32 : 12) : (face ? -65 : -20),
    }[kind]
    return {
      bolt: { kind, reach, axis: face ? [0, y, 0] : [0, 0, -1] },
      slides: face,
      moves: [face ? outward : nutSide ? [0, 0, SHELF, SHELVES] : [0, 0, RAIL, RAILS]],
    }
  }
  if (/^adjustable/i.test(name)) return { slides: true, moves: [[0, y * (PANEL - 50), 0, PANELS]] }
  if (/^(Rocket Holder Face|base)/.test(name)) return { moves: [outward] }
  if (/^Triangle/.test(name)) return { moves: [[0, y * (PANEL + 25), 0, PANELS]] }
  if (/^L-bar holder/.test(name)) return { moves: [[0, 0, SHELF, SHELVES]] }
  if (/6061|Fin L-bar|L-bar fin/.test(name)) return { moves: [[0, 0, RAIL, RAILS]] }
  if (/^(Stand Foot|Body holder)/.test(name)) return { moves: [[0, 0, -FOOT, FEET], outward] }
  if (/^(Top Support Holder|Beam Support)/.test(name)) return { moves: [[x * 70, 0, 0, HOLDERS], outward] }
  if (/^(Support Bar|Guilding Rail)/.test(name)) return { moves: [middle.z > 0 ? [0, 0, 100, TOP_BAR] : [x * 70, 0, 0, LOW_BARS]] }
  throw new Error(`No way apart for "${name}"`)
}

// The multitool, in mm: z is the pivot's axis, and the arms sit outside the jaws at either end of y.
const ARMS = [0.42, 0.68], JAWS = [0.62, 1]

export function planTool(name, _height, middle) {
  const y = Math.sign(middle.y)
  if (name === 'Pivot bolt') return { bolt: { kind: 'screw', reach: -46, axis: [0, 0, -1] }, moves: [] }
  if (name === 'Pivot locknut') return { bolt: { kind: 'nut', reach: 20, axis: [0, 0, -1] }, moves: [] }
  if (/^Arm screw/.test(name)) return { bolt: { kind: 'screw', reach: -46, axis: [0, -y, 0] }, moves: [] }
  if (/^Arm/.test(name)) return { moves: [[0, y * 20, 0, ARMS]] }
  if (name === 'Jaw upper') return { moves: [[0, 0, 20, JAWS]] }
  if (name === 'Jaw lower') return { moves: [] }
  throw new Error(`No way apart for "${name}"`)
}

// The gearbox, in mm: x runs along the arm, y along the shafts, z up.
const INCH = 25.4, SHAFTS = [1.39, 4.08, 6.71, 9.71, 13.05].map((x) => (x - 11.11) * INCH) // from the middle of the model
const SIDE = 95

export function planGearbox(name, _height, middle) {
  const y = middle.y > -0.5 * INCH ? 1 : -1 // the crank sticks out, so the model's middle is off to one side
  const side = [0, y * SIDE, 0, [0.3, 0.58]]
  if (name === 'handle') return { moves: [[0, -75, 0, [0, 0.2]], side] }
  if (/^elbow/.test(name)) return { moves: [[0, y * 80, 0, [0, 0.25]], [130, 0, 0, [0.25, 0.6]]] }
  if (/^Arm Housing top/.test(name)) return { moves: [[0, 0, 120, [0.12, 0.38]]] }
  if (/^arm housing bottom/.test(name)) return { moves: [side] }
  if (/pins/.test(name)) return { moves: [side] }
  if (/Bearing/.test(name)) return { moves: [side, [0, -y * 28, 0, [0.6, 0.8]]] } // they sit in pockets on the inside
  const near = SHAFTS.map((x) => Math.abs(x - middle.x)), shaft = near.indexOf(Math.min(...near))
  if (/^(Shaft|Keyway|N\d)/.test(name)) return { moves: [[(shaft - 2) * 48, 0, 0, [0.56, 1]]] }
  throw new Error(`No way apart for "${name}"`)
}

/**
 * Where a planned piece is at moment p: [x, y, z] from its seat, and radians turned about its bolt's axis.
 * Right-hand threads: a nut coming off turns positive as it travels positive; a screw backing out is negative in both.
 */
export function pose({ moves, bolt }, p, bolted) {
  const offset = [0, 0, 0]
  for (const [x, y, z, when] of moves) {
    const t = window(p, when, bolted)
    offset[0] += x * t
    offset[1] += y * t
    offset[2] += z * t
  }
  if (!bolt) return { offset, angle: 0 }
  const { kind, reach, axis } = bolt
  let travel, angle = 0
  if (kind === 'nut') {
    const off = ease(p, 0, 0.28)
    travel = THREAD * off + (reach - THREAD) * ease(p, 0.23, 0.41)
    angle = 8 * Math.PI * off
  } else if (kind === 'screw') {
    const out = ease(p, 0.2, 0.42)
    travel = reach * out
    angle = -6 * Math.PI * out
  } else travel = reach * ease(p, 0.25, 0.42)
  axis.forEach((a, i) => (offset[i] += a * travel))
  return { offset, angle }
}
