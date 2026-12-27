import * as THREE from 'three'
import { ease, footDrop, plan, pose } from './apart.js'
import { startSplit } from './split.js'
import { calm, loadModel, plain, pullApart, showModel } from './viewer.js'

/** Maple grain drawn once: long, slightly wavy streaks running along u. */
function grain() {
  const canvas = Object.assign(document.createElement('canvas'), { width: 1024, height: 512 })
  const c = canvas.getContext('2d')
  let seed = 7
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  c.fillStyle = '#fff'
  c.fillRect(0, 0, 1024, 512)
  for (let i = 0; i < 420; i++) {
    const y = random() * 512, wave = 2 + random() * 7, phase = random() * 6.28
    c.strokeStyle = `rgba(${random() < 0.3 ? '120, 72, 30' : '176, 122, 66'}, ${0.03 + random() * 0.1})`
    c.lineWidth = 0.6 + random() * 2.6
    c.beginPath()
    // whole waves only, so the texture repeats without a seam
    for (let x = 0; x <= 1024; x += 32) c.lineTo(x, y + wave * Math.sin((x / 1024) * 6.283 * 2 + phase))
    c.stroke()
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  return texture
}

const FACE = new THREE.Color('#ecd9ba')
const BURNT = new THREE.Color('#5b3420') // plywood edges are scorched by the laser

/** Sheets of wood get grain direction and dark edges. */
function prepare(mesh, wood) {
  const g = plain(mesh)
  if (!wood) return g
  g.computeBoundingBox()
  const size = g.boundingBox.getSize(new THREE.Vector3()).toArray()
  const [thin, across, along] = [0, 1, 2].sort((a, b) => size[a] - size[b])
  const { position, normal } = g.attributes
  const color = new Float32Array(position.count * 3), uv = new Float32Array(position.count * 2)
  // V1's end plates carry a shelf on top, whose upper and lower sides are faces too
  const shelf = size[thin] > 20 ? g.boundingBox.max.z - 7 : Infinity
  for (let i = 0; i < position.count; i++) {
    const face = Math.abs(normal.getComponent(i, thin)) > 0.7 || (position.getZ(i) > shelf && Math.abs(normal.getZ(i)) > 0.7)
    ;(face ? FACE : BURNT).toArray(color, i * 3)
    uv.set([position.getComponent(i, along) / 420, position.getComponent(i, across) / 210], i * 2)
  }
  g.setAttribute('color', new THREE.BufferAttribute(color, 3))
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  return g
}

const REACH = 470 // mm, half the diagonal of V1, the larger jig: both are framed by it, so they share one scale

/** V1 and V2 side by side. They share the slider, the button and the viewing angle. */
export async function startGuillotine(root) {
  const slide = root.querySelector('#slide')
  const apart = root.querySelector('#apart')
  const state = { drop: 0, goal: 0 }
  const canvases = [...root.querySelectorAll('canvas')]
  const models = await Promise.all(canvases.map((c) => loadModel(c.dataset.model)))
  const views = []
  const follow = (from) => {
    for (const view of views) if (view.camera !== from) view.follow(from)
  }
  for (const [i, canvas] of canvases.entries()) views.push(await showJig(canvas, models[i], state, follow))
  const wake = () => views.forEach((view) => view.wake())

  slide.addEventListener('input', () => {
    state.drop = slide.max - slide.value
    wake()
  })
  pullApart(apart, state, ['Take them apart', 'Put them together'], wake)
  startSplit(root.querySelector('.versions'))
  return Promise.race(views.map((view) => view.lost))
}

function showJig(canvas, gltf, state, turned) {
  const raise = Number(canvas.dataset.raise) // mm from the plates' place in the CAD file to the top of their slots
  const wood = new THREE.MeshStandardMaterial({ map: grain(), vertexColors: true, roughness: 0.72 })
  const looks = [
    [/^(Top Support Holder|Beam Support)/, new THREE.MeshStandardMaterial({ color: '#1238b8', roughness: 0.42 })], // the part Gage modeled
    [/^(Stand Foot|Triangle|Body holder)/, new THREE.MeshStandardMaterial({ color: '#273860', roughness: 0.5 })],
    [/6061|Fin L-bar|L-bar fin/, new THREE.MeshStandardMaterial({ color: '#dfe2e8', roughness: 0.42, metalness: 0.55 })],
    [/Washer|Screw|Nut/, new THREE.MeshStandardMaterial({ color: '#d9dce2', roughness: 0.24, metalness: 1 })],
    [/./, wood],
  ]
  const bolted = gltf.scene.children.some((node) => /Nut/.test(node.name))
  return showModel(canvas, gltf, state, {
    look: (name) => looks.find(([look]) => look.test(name))[1],
    shape: (mesh, material) => prepare(mesh, material === wood),
    plan,
    pose: (moves, p) => {
      const now = pose(moves, p, bolted)
      if (moves.slides) now.offset[2] += raise - state.drop
      return now
    },
    drop: (p) => footDrop(p, bolted),
    radius: (p, fit) => {
      // pressing the button asks for the sequence, so it always plays; reduced motion only drops the camera move
      // lean in while the bolts come undone, then back off to fit the separated parts
      const lean = bolted && !calm.matches ? 0.16 * (ease(p, 0, 0.2) - ease(p, 0.4, 0.75)) / Math.max(fit, 1) ** 3 : 0
      return REACH * (0.86 - lean + (bolted ? ease(p, 0.4, 1) : ease(p, 0, 0.7)) * 0.42)
    },
    from: [-0.78, 0.5, 1],
    shade: 0.13,
    turned,
  })
}
