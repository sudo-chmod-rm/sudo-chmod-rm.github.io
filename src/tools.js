import * as THREE from 'three'
import { ease, planTool, pose } from './apart.js'
import { loadModel, plain, pullApart, showModel } from './viewer.js'

const SCALE = 6 // brings the hand tools up to the size the viewer's light and shadows are set for

/** Fine cutter marks: thin light and dark lines running along u. */
function marks() {
  const canvas = Object.assign(document.createElement('canvas'), { width: 8, height: 512 })
  const c = canvas.getContext('2d')
  let seed = 11
  for (let y = 0; y < 512; y++) {
    seed = (seed * 16807) % 2147483647
    const v = 205 + (seed % 51)
    c.fillStyle = `rgb(${v}, ${v}, ${v})`
    c.fillRect(0, y, 8, 1)
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.anisotropy = 8
  return texture
}

/** Lays the marks along the length of flat stock, or around a turned part. */
const machined = (along) => (mesh) => {
  const g = plain(mesh), { position, normal } = g.attributes
  const uv = new Float32Array(position.count * 2)
  for (let i = 0; i < position.count; i++) {
    const side = Math.abs(normal.getZ(i)) > 0.7 ? 1 : 2
    uv[i * 2 + 1] = position.getComponent(i, along ? side : 2) / 26
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  return g
}

/** The multitool, which comes apart, and the plumb bob, which is one piece. */
export async function startTools(root) {
  const button = root.querySelector('button')
  const canvases = [...root.querySelectorAll('canvas')]
  const [multitool, bob] = await Promise.all(canvases.map((c) => loadModel(c.dataset.model)))
  const state = { goal: 0 }
  const aluminum = new THREE.MeshStandardMaterial({ color: '#dfe3e9', roughness: 0.42, metalness: 1, map: marks(), roughnessMap: marks() })
  const zinc = new THREE.MeshStandardMaterial({ color: '#aeb6c2', roughness: 0.25, metalness: 1 })
  const steel = new THREE.MeshStandardMaterial({ color: '#c3c8d0', roughness: 0.36, metalness: 1, map: marks(), roughnessMap: marks() })
  const nut = planTool('Pivot locknut', 0, { y: 0 })
  const tool = await showModel(canvases[0], multitool, state, {
    look: (name) => (/bolt|nut|screw/.test(name) ? zinc : aluminum),
    shape: machined(true),
    plan: planTool,
    pose: (moves, p) => pose(moves, p, true),
    drop: (p) => -pose(nut, p, true).offset[2] * SCALE, // the ground stays under the nut
    radius: (p, fit) => 370 * (1.12 / fit) ** 2 * (1 + 0.2 * ease(p, 0.15, 0.8)),
    scale: SCALE,
    from: [-0.45, 0.95, 1],
    shade: 0.13,
  })
  const weight = await showModel(canvases[1], bob, { goal: 0 }, {
    look: () => steel,
    shape: machined(false),
    plan: () => ({}),
    pose: () => ({ offset: [0, 0, 0], angle: 0 }),
    drop: () => 50, // it hangs just off the ground
    radius: (_, fit) => 400 * fit,
    scale: SCALE,
    from: [-0.6, 0.35, 1],
    shade: 0.13,
  })
  pullApart(button, state, ['Take it apart', 'Put it together'], tool.wake)
  return Promise.race([tool.lost, weight.lost])
}
