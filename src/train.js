// Gear train math, shared by the page, the GLB build and the tests. Lengths in mm, angles in radians.
export const TEETH = { N2: 16, N3: 57, N4: 16, N5: 45, N6: 16, N7: 45, N8: 16, N9: 45 }

// Shared shafts (N3+N4, N5+N6, N7+N8) are inferred from the part numbers; `dir` is a display choice.
const STAGES = [
  { driver: 'N2', driven: 'N3', distance: 68, dir: -38 },
  { driver: 'N4', driven: 'N5', distance: 67, dir: 28 },
  { driver: 'N6', driven: 'N7', distance: 76, dir: -32 },
  { driver: 'N8', driven: 'N9', distance: 81, dir: 18 },
].map((s) => ({ ...s, dir: (s.dir * Math.PI) / 180 }))

export const RPM = STAGES.reduce((r, s) => [...r, (r.at(-1) * TEETH[s.driver]) / TEETH[s.driven]], [4000])

/** Shaft centers and gear placements. `gears` is gears.json: { N2: { width, bore, phase, radius }, … } */
export function layout(gears) {
  const shafts = [{ x: 0, y: 0, gears: [] }]
  let z = 0
  STAGES.forEach((s, i) => {
    const w = gears[s.driver].width
    const from = shafts[i]
    from.gears.push({ name: s.driver, z: z + w / 2 })
    shafts.push({
      x: from.x + s.distance * Math.cos(s.dir),
      y: from.y + s.distance * Math.sin(s.dir),
      gears: [{ name: s.driven, z: z + w / 2 }],
    })
    z += w + 4
  })
  return shafts
}

/** Angle of every shaft when the input shaft is at `input`. A driver tooth always meets a gap on the line of centers. */
export function angles(input, gears) {
  const out = [input]
  STAGES.forEach((s, i) => {
    const past = TEETH[s.driver] * (s.dir - gears[s.driver].phase - out[i])
    out.push(s.dir + Math.PI - gears[s.driven].phase - (Math.PI - past) / TEETH[s.driven])
  })
  return out
}

export { STAGES }
