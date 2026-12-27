import * as THREE from 'three'
import { ease, planGearbox, pose } from './apart.js'
import { loadModel, pullApart, showModel } from './viewer.js'

const plastic = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.55 })

/** The finished elbow gearbox. Each stage's gears are the color they were printed in. */
export async function startGearbox(root) {
  const canvas = root.querySelector('canvas')
  const state = { goal: 0 }
  const looks = [
    [/^N[23]/, plastic('#1f7a4d')],
    [/^N[45]/, plastic('#f0bd3a')],
    [/^N[67]/, plastic('#ee6c2b')],
    [/^N[89]/, plastic('#c4242f')],
    [/Bearing/, new THREE.MeshStandardMaterial({ color: '#c3c8d0', roughness: 0.3, metalness: 1 })],
    [/^(Shaft|Keyway|handle)|pins/, plastic('#eef0f4')],
    [/./, plastic('#aab4c8')],
  ]
  const view = await showModel(canvas, await loadModel('gearbox'), state, {
    look: (name) => looks.find(([look]) => look.test(name))[1],
    plan: planGearbox,
    pose: (moves, p) => pose(moves, p, true),
    drop: () => 0,
    radius: (p, fit) => 245 * (1.12 / fit) ** 2 * (1 + 0.45 * ease(p, 0, 0.6)),
    from: [-0.55, 0.88, 1],
    shade: 0.13,
  })
  pullApart(root.querySelector('button'), state, ['Take it apart', 'Put it together'], view.wake)
  return view.lost
}
